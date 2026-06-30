// Setup sample data
const MOCK_CSV = `name,email,phone,current_company,title
John Doe,john.doe@example.com,555-019-9234,Tech Corp,Software Engineer
Jane Smith,janesmith88@gmail.com,+44 20 7123 1234,DataWorks,Data Scientist`;

const MOCK_ATS = `[
  {
    "firstName": "Jonathan",
    "lastName": "Doe",
    "primaryEmail": "john.doe@example.com",
    "cellPhone": "001-555-019-9234",
    "company": "Tech Corp Inc.",
    "role": "Senior SWE",
    "location": "New York, USA",
    "yearsExperience": 6
  }
]`;

const MOCK_GITHUB = `[
  {
    "name": "Jonathan Doe",
    "bio": "SWE at TechCorp. Love Python and JS.",
    "repos": [{"name": "react-clone"}, {"name": "python-scraper"}],
    "languages": ["JavaScript", "Python", "TypeScript"],
    "profileUrl": "https://github.com/johndoe",
    "email": "john.doe@example.com"
  }
]`;

const MOCK_NOTES = `Talked to John today. Really strong javascript and python skills. Started at Tech Corp in May 2020. Based in NY, USA. Link to portfolio: https://johndoe.dev

Also spoke with Jane Smith. She's based in London (GB). Great background in machine learning and data science. Currently at DataWorks. Contact her at janesmith88@gmail.com.`;

const DEFAULT_CONFIG = `{
  "fields": [
    { "path": "candidate_id", "type": "string", "required": true },
    { "path": "full_name", "type": "string", "required": true },
    { "path": "primary_email", "from": "emails[0]", "type": "string" },
    { "path": "phone", "from": "phones[0]", "type": "string", "normalize": "E164" },
    { "path": "location", "type": "object" },
    { "path": "skills", "from": "skills[].name", "type": "string[]", "normalize": "canonical" }
  ],
  "include_confidence": true,
  "on_missing": "null"
}`;

document.getElementById('input-csv').value = MOCK_CSV;
document.getElementById('input-ats').value = MOCK_ATS;
document.getElementById('input-github').value = MOCK_GITHUB;
document.getElementById('input-notes').value = MOCK_NOTES;
document.getElementById('input-config').value = DEFAULT_CONFIG;

// Tab logic
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(btn.dataset.target).classList.add('active');
    });
});

// Logs helper
const logsEl = document.getElementById('pipeline-logs');
function logMsg(msg) {
    logsEl.innerHTML += `<div>> ${msg}</div>`;
    logsEl.scrollTop = logsEl.scrollHeight;
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// Run pipeline
document.getElementById('run-btn').addEventListener('click', async () => {
    logsEl.innerHTML = '';
    document.getElementById('output-json').textContent = '';
    
    const steps = ['ingest', 'normalize', 'merge', 'project'];
    steps.forEach(s => document.getElementById(`step-${s}`).classList.remove('active'));

    try {
        const engine = window.TransformerEngine;
        
        // 1. Ingest
        document.getElementById('step-ingest').classList.add('active');
        logMsg('Parsing Recruiter CSV...');
        const csvData = engine.parseCSV(document.getElementById('input-csv').value, 'csv');
        logMsg('Parsing ATS JSON...');
        const atsData = engine.parseATS(document.getElementById('input-ats').value, 'ats');
        logMsg('Parsing Github Mock...');
        const ghData = engine.parseGithub(document.getElementById('input-github').value, 'github');
        logMsg('Extracting from Notes...');
        const notesData = engine.parseNotes(document.getElementById('input-notes').value, 'notes');
        
        let allRecords = [...csvData, ...atsData, ...ghData, ...notesData];
        await sleep(400);

        // 2. Normalize (Internal to merge usually, but visual step)
        document.getElementById('step-normalize').classList.add('active');
        logMsg(`Standardizing ${allRecords.length} raw records...`);
        await sleep(500);

        // 3. Merge
        document.getElementById('step-merge').classList.add('active');
        logMsg('Running entity resolution and conflict resolution...');
        const merged = engine.mergeCandidates(allRecords);
        logMsg(`Resolved into ${merged.length} canonical candidate profiles.`);
        await sleep(600);

        // 4. Project
        document.getElementById('step-project').classList.add('active');
        logMsg('Applying projection config...');
        const config = JSON.parse(document.getElementById('input-config').value);
        const projected = engine.projectOutput(merged, config);
        
        document.getElementById('output-json').textContent = JSON.stringify(projected, null, 2);
        logMsg('<span style="color: #60a5fa">Success! Output generated.</span>');
        
    } catch (err) {
        logMsg(`<span style="color: #ef4444">Error: ${err.message}</span>`);
    }
});
