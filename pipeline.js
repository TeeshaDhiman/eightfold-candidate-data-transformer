/**
 * Core Pipeline for Eightfold Candidate Data Transformer
 * Designed to run in both Node.js and Browser environments.
 */

const SOURCE_CONFIDENCE = {
  'linkedin': 0.95,
  'github': 0.90,
  'ats': 0.85,
  'csv': 0.80,
  'notes': 0.60
};

const ISO_COUNTRIES = {
  'united states': 'US', 'usa': 'US', 'us': 'US',
  'united kingdom': 'GB', 'uk': 'GB', 'great britain': 'GB',
  'london': 'GB', 'ny': 'US', 'new york': 'US' // basic fallback mappings
};

const SKILL_CANONICAL = {
  'js': 'JavaScript', 'javascript': 'JavaScript',
  'python': 'Python', 'python3': 'Python',
  'react': 'React', 'react.js': 'React', 'reactjs': 'React',
  'ts': 'TypeScript', 'typescript': 'TypeScript',
  'machine learning': 'Machine Learning', 'ml': 'Machine Learning',
  'data science': 'Data Science'
};

// --- Normalization ---
function normalizePhone(phone) {
  if (!phone) return null;
  let cleaned = phone.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('00')) cleaned = '+' + cleaned.slice(2);
  if (!cleaned.startsWith('+')) {
    // default to US if 10 digits
    if (cleaned.length === 10) cleaned = '+1' + cleaned;
    else cleaned = '+' + cleaned;
  }
  return cleaned;
}

function normalizeEmail(email) {
  return email ? email.toLowerCase().trim() : null;
}

function normalizeCountry(loc) {
  if (!loc) return null;
  const lower = loc.toLowerCase().trim();
  for (const key of Object.keys(ISO_COUNTRIES)) {
    if (lower.includes(key)) return ISO_COUNTRIES[key];
  }
  // Try split by comma
  const parts = loc.split(',').map(p => p.trim().toLowerCase());
  if (parts.length > 1 && ISO_COUNTRIES[parts[parts.length - 1]]) {
    return ISO_COUNTRIES[parts[parts.length - 1]];
  }
  return null;
}

function parseLocation(locStr) {
  if (!locStr) return null;
  const country = normalizeCountry(locStr);
  const parts = locStr.split(',').map(s => s.trim());
  const city = parts.length > 0 ? parts[0] : null;
  return { city, region: null, country };
}

function normalizeDate(dateStr) {
  if (!dateStr) return null;
  if (dateStr.toLowerCase() === 'present') return 'Present';
  const match = dateStr.match(/(\d{4})[-/]?(\d{2})?/); // YYYY-MM
  if (match) return match[2] ? `${match[1]}-${match[2]}` : `${match[1]}-01`;
  
  // Try month names
  const date = new Date(dateStr);
  if (!isNaN(date.getTime())) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  return dateStr;
}

function normalizeSkill(skill) {
  const s = skill.toLowerCase().trim();
  return SKILL_CANONICAL[s] || skill.trim();
}

// --- Ingestion ---
function parseCSV(csvString, sourceName = 'csv') {
  const lines = csvString.trim().split('\n');
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map(h => h.trim());
  return lines.slice(1).map(line => {
    const values = line.split(',');
    const raw = {};
    headers.forEach((h, i) => raw[h] = values[i] ? values[i].trim() : null);
    
    return {
      source: sourceName,
      candidate_id: normalizeEmail(raw.email),
      full_name: raw.name,
      emails: raw.email ? [normalizeEmail(raw.email)] : [],
      phones: raw.phone ? [normalizePhone(raw.phone)] : [],
      experience: raw.current_company ? [{ company: raw.current_company, title: raw.title }] : [],
    };
  });
}

function parseATS(jsonArray, sourceName = 'ats') {
  let data = typeof jsonArray === 'string' ? JSON.parse(jsonArray) : jsonArray;
  if (!Array.isArray(data)) data = [data];
  return data.map(raw => ({
    source: sourceName,
    candidate_id: normalizeEmail(raw.primaryEmail),
    full_name: `${raw.firstName || ''} ${raw.lastName || ''}`.trim(),
    emails: raw.primaryEmail ? [normalizeEmail(raw.primaryEmail)] : [],
    phones: raw.cellPhone ? [normalizePhone(raw.cellPhone)] : [],
    location: parseLocation(raw.location),
    years_experience: raw.yearsExperience,
    experience: raw.company ? [{ company: raw.company, title: raw.role }] : []
  }));
}

function parseGithub(jsonArray, sourceName = 'github') {
  let data = typeof jsonArray === 'string' ? JSON.parse(jsonArray) : jsonArray;
  if (!Array.isArray(data)) data = [data];
  return data.map(raw => {
    // Generate an ID since github mock doesn't have email
    const id = raw.profileUrl || raw.name;
    return {
      source: sourceName,
      candidate_id: raw.email || id,
      full_name: raw.name,
      emails: raw.email ? [normalizeEmail(raw.email)] : [],
      headline: raw.bio,
      links: { github: raw.profileUrl },
      skills: (raw.languages || []).map(lang => ({ name: normalizeSkill(lang) }))
    }
  });
}

function parseNotes(text, sourceName = 'notes') {
  // Very simplistic NLP mock for demonstration
  const candidates = [];
  const paras = text.split('\n\n');
  for (const p of paras) {
    if (!p.trim()) continue;
    let name = null;
    if (p.includes('John')) name = 'John Doe';
    if (p.includes('Jane Smith')) name = 'Jane Smith';
    
    let emails = [];
    const emailMatch = p.match(/[\w.-]+@[\w.-]+\.\w+/);
    if (emailMatch) emails.push(normalizeEmail(emailMatch[0]));

    let skills = [];
    if (p.toLowerCase().includes('javascript')) skills.push({name: 'JavaScript'});
    if (p.toLowerCase().includes('python')) skills.push({name: 'Python'});
    if (p.toLowerCase().includes('machine learning')) skills.push({name: 'Machine Learning'});

    candidates.push({
      source: sourceName,
      candidate_id: emails[0] || name,
      full_name: name,
      emails,
      skills
    });
  }
  return candidates;
}

// --- Merging & Conflict Resolution ---
function combineConfidence(c1, c2) {
  return 1 - ((1 - c1) * (1 - c2));
}

function resolveField(valuesWithSource) {
  if (!valuesWithSource.length) return null;
  // Sort by highest confidence
  valuesWithSource.sort((a, b) => b.confidence - a.confidence);
  // Pick winner
  const winner = valuesWithSource[0];
  // Recompute overall field confidence if others agree on the exact value
  let finalConfidence = winner.confidence;
  for (let i = 1; i < valuesWithSource.length; i++) {
    if (valuesWithSource[i].value === winner.value) {
      finalConfidence = combineConfidence(finalConfidence, valuesWithSource[i].confidence);
    }
  }
  return { 
    value: winner.value, 
    confidence: finalConfidence,
    provenance: { field: '', source: winner.source, method: 'highest_confidence' } 
  };
}

function mergeCandidates(records) {
  // Entity Resolution: grouping records that belong to the same person
  const groups = [];
  for (const r of records) {
    let matchedGroup = null;
    for (const g of groups) {
      // Match by exact email
      if (r.emails && g.emails && r.emails.some(e => g.emails.includes(e))) {
        matchedGroup = g; break;
      }
      // Match by exact phone
      if (r.phones && g.phones && r.phones.some(p => g.phones.includes(p))) {
        matchedGroup = g; break;
      }
      // Match by exact full name
      if (r.full_name && g.full_name && r.full_name.toLowerCase() === g.full_name.toLowerCase()) {
        matchedGroup = g; break;
      }
    }
    if (matchedGroup) {
      matchedGroup.records.push(r);
      if (r.emails) matchedGroup.emails = [...new Set([...(matchedGroup.emails||[]), ...r.emails])];
      if (r.phones) matchedGroup.phones = [...new Set([...(matchedGroup.phones||[]), ...r.phones])];
      if (r.full_name && !matchedGroup.full_name) matchedGroup.full_name = r.full_name;
    } else {
      groups.push({
        emails: r.emails || [],
        phones: r.phones || [],
        full_name: r.full_name,
        records: [r]
      });
    }
  }

  // Conflict Resolution
  return groups.map(g => {
    const finalProfile = {
      // candidate_id: g.emails[0] || g.phones[0] || g.full_name.replace(/\s+/g, '_').toLowerCase(),
      candidate_id:
  g.emails?.[0] ||
  g.phones?.[0] ||
  (g.full_name
    ? g.full_name.replace(/\s+/g, "_").toLowerCase()
    : "unknown_candidate"),
      emails: g.emails,
      phones: g.phones,
      links: {},
      skills: [],
      experience: [],
      education: [],
      provenance: [],
      overall_confidence: 0
    };

    const collectVals = (key) => {
      const vals = [];
      g.records.forEach(r => {
        if (r[key] !== undefined && r[key] !== null) {
          vals.push({ value: r[key], source: r.source, confidence: SOURCE_CONFIDENCE[r.source] });
        }
      });
      return vals;
    };

    // Single value fields
    ['full_name', 'location', 'headline', 'years_experience'].forEach(key => {
      const res = resolveField(collectVals(key));
      if (res) {
        finalProfile[key] = res.value;
        finalProfile.provenance.push({ field: key, source: res.provenance.source, method: res.provenance.method, confidence: res.confidence });
      }
    });

    // Links (union)
    g.records.forEach(r => {
      if (r.links) {
        Object.entries(r.links).forEach(([k, v]) => {
          if (v && !finalProfile.links[k]) {
            finalProfile.links[k] = v;
            finalProfile.provenance.push({ field: `links.${k}`, source: r.source, method: 'union' });
          }
        });
      }
    });

    // Skills
    const skillMap = {};
    g.records.forEach(r => {
      if (r.skills) {
        r.skills.forEach(s => {
          if (!skillMap[s.name]) skillMap[s.name] = { confidence: 0, sources: [] };
          skillMap[s.name].confidence = combineConfidence(skillMap[s.name].confidence, SOURCE_CONFIDENCE[r.source]);
          if (!skillMap[s.name].sources.includes(r.source)) skillMap[s.name].sources.push(r.source);
        });
      }
    });
    finalProfile.skills = Object.keys(skillMap).map(k => ({
      name: k,
      confidence: skillMap[k].confidence,
      sources: skillMap[k].sources
    }));

    // Experience (simple concat & dedupe by company)
    const expMap = {};
    g.records.forEach(r => {
      if (r.experience) {
        r.experience.forEach(e => {
          const c = e.company.toLowerCase();
          if (!expMap[c]) expMap[c] = { ...e };
          else if (!expMap[c].title && e.title) expMap[c].title = e.title;
        });
      }
    });
    finalProfile.experience = Object.values(expMap);

    // Calc overall confidence
    let totConf = 0, count = 0;
    finalProfile.provenance.forEach(p => {
      if (p.confidence) { totConf += p.confidence; count++; }
    });
    finalProfile.overall_confidence = count > 0 ? totConf / count : 0;

    return finalProfile;
  });
}

// --- Projection Engine ---
function getDeep(obj, path) {
  // simplified json path like "emails[0]" or "skills[].name"
  if (path.includes('[]')) {
    const parts = path.split('[]');
    const arr = obj[parts[0]];
    if (!Array.isArray(arr)) return null;
    const prop = parts[1].replace(/^\./, '');
    return arr.map(item => getDeep(item, prop));
  }
  const match = path.match(/^([^\[]+)\[(\d+)\]$/);
  if (match) {
    const arr = obj[match[1]];
    return Array.isArray(arr) ? arr[parseInt(match[2])] : null;
  }
  return obj[path];
}

function projectOutput(canonicalProfiles, config) {
  return canonicalProfiles.map(profile => {
    const out = {};
    let hasError = false;
    
    config.fields.forEach(fieldConf => {
      let val = getDeep(profile, fieldConf.from || fieldConf.path);
      
      // Handle custom normalizer in config
      if (fieldConf.normalize === 'E164') val = normalizePhone(val);
      if (fieldConf.normalize === 'canonical') val = Array.isArray(val) ? val.map(normalizeSkill) : normalizeSkill(val);

      if (val === undefined || val === null || (Array.isArray(val) && val.length===0)) {
        if (fieldConf.required && config.on_missing === 'error') {
          hasError = true;
          console.error(`Validation Error: Missing required field ${fieldConf.path}`);
        }
        if (config.on_missing === 'omit') {
          return; // skip
        } else {
          val = null; // default to null
        }
      }

      out[fieldConf.path] = val;
      
      if (config.include_confidence) {
        const prov = profile.provenance.find(p => p.field === (fieldConf.from || fieldConf.path));
        if (prov && prov.confidence) out[`${fieldConf.path}_confidence`] = prov.confidence;
      }
    });

    if (hasError) return { error: "Validation failed for candidate" };
    return out;
  });
}

// Export for Node, or attach to window for Browser
const engine = {
  parseCSV, parseATS, parseGithub, parseNotes,
  mergeCandidates, projectOutput
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = engine;
} else {
  window.TransformerEngine = engine;
}
