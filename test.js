const assert = require('assert');
const engine = require('./pipeline');

// Test Config
const config = {
  fields: [
    { path: "name", from: "full_name", type: "string", required: true },
    { path: "first_email", from: "emails[0]", type: "string", required: true },
    { path: "phone", from: "phones[0]", normalize: "E164" },
    { path: "skills", from: "skills[].name", normalize: "canonical" },
    { path: "years_experience", from: "years_experience", type: "number" }
  ],
  include_confidence: true,
  on_missing: "null"
};

// ---------------------------------------------------------
// Test 1: Basic Merging and Normalization
// ---------------------------------------------------------
const csvMock = `name,email,phone,current_company,title
John Doe,test@example.com,555-123-4567,TestCorp,Tester`;

const atsMock = [{
  firstName: "Jonathan",
  lastName: "Doe",
  primaryEmail: "test@example.com",
  cellPhone: "001-555-123-4567",
  yearsExperience: 5
}];

const githubMock = [{
  name: "Jon Doe",
  email: "test@example.com",
  languages: ["js", "React.js"]
}];

console.log("Running Test 1: Basic Merging & Normalization...");
let parsedCSV = engine.parseCSV(csvMock, 'csv');
let parsedATS = engine.parseATS(atsMock, 'ats');
let parsedGH = engine.parseGithub(githubMock, 'github');

let merged = engine.mergeCandidates([...parsedCSV, ...parsedATS, ...parsedGH]);
assert.strictEqual(merged.length, 1, "Entity resolution failed to merge records by email.");

let projected = engine.projectOutput(merged, config);

// Conflict Resolution Check: GitHub name "Jon Doe" has higher confidence (0.90) than ATS (0.85) and CSV (0.80)
assert.strictEqual(projected[0].name, "Jon Doe", "Conflict resolution failed to pick highest confidence name.");

// Normalization Checks
assert.strictEqual(projected[0].phone, "+15551234567", "Phone normalization failed.");
assert.deepStrictEqual(projected[0].skills, ["JavaScript", "React"], "Skill normalization failed.");
assert.ok(projected[0].name_confidence > 0.85, "Confidence aggregation failed.");


// ---------------------------------------------------------
// Test 2: Missing Field Handling ('omit' vs 'null' vs 'error')
// ---------------------------------------------------------
console.log("Running Test 2: Missing Field Handling...");
const missingConfigOmit = {
  fields: [
    { path: "name", from: "full_name", type: "string" },
    { path: "missing_field", from: "headline", type: "string" }
  ],
  on_missing: "omit"
};

const missingConfigNull = {
    fields: [
      { path: "name", from: "full_name", type: "string" },
      { path: "missing_field", from: "headline", type: "string" }
    ],
    on_missing: "null"
};

const missingConfigError = {
    fields: [
      { path: "name", from: "full_name", type: "string", required: true },
      { path: "missing_field", from: "headline", type: "string", required: true }
    ],
    on_missing: "error"
};

// Test omit
let omitProjected = engine.projectOutput(merged, missingConfigOmit);
assert.strictEqual(omitProjected[0].hasOwnProperty('missing_field'), false, "on_missing='omit' failed to remove key.");

// Test null
let nullProjected = engine.projectOutput(merged, missingConfigNull);
assert.strictEqual(nullProjected[0].missing_field, null, "on_missing='null' failed to set null.");

// Test error
let errorProjected = engine.projectOutput(merged, missingConfigError);
assert.strictEqual(errorProjected[0].error, "Validation failed for candidate", "on_missing='error' failed to catch missing required field.");


// ---------------------------------------------------------
// Test 3: Disjoint Profiles & Malformed Data Graceful Degradation
// ---------------------------------------------------------
console.log("Running Test 3: Disjoint Profiles & Graceful Degradation...");
const disjointCSV = `name,email,phone,current_company,title
Alice,alice@example.com,,A Corp,CEO
Bob,bob@example.com,9999999999,B Corp,CTO`;

parsedCSV = engine.parseCSV(disjointCSV, 'csv');
let mergedDisjoint = engine.mergeCandidates(parsedCSV);
assert.strictEqual(mergedDisjoint.length, 2, "Failed to keep disjoint profiles separate.");

// Test malformed phone degradation (doesn't crash)
assert.strictEqual(mergedDisjoint[0].phones.length, 0, "Graceful degradation on empty phone failed.");
assert.strictEqual(mergedDisjoint[1].phones[0], "+19999999999", "Graceful degradation on weird phone failed.");

console.log("-----------------------");
console.log("✅ All tests passed successfully!");
