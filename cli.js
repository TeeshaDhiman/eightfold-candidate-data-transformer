const fs = require('fs');
const path = require('path');
const engine = require('./pipeline');

function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.log("Usage: node cli.js <config.json> <input1> <input2> ...");
    process.exit(1);
  }

  const configPath = args[0];
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  
  let allRecords = [];

  for (let i = 1; i < args.length; i++) {
    const file = args[i];
    const content = fs.readFileSync(file, 'utf8');
    const ext = path.extname(file).toLowerCase();
    const basename = path.basename(file).toLowerCase();
    
    if (ext === '.csv') {
      allRecords.push(...engine.parseCSV(content, 'csv'));
    } else if (ext === '.json') {
      if (basename.includes('github')) {
        allRecords.push(...engine.parseGithub(content, 'github'));
      } else {
        allRecords.push(...engine.parseATS(content, 'ats'));
      }
    } else if (ext === '.txt') {
      allRecords.push(...engine.parseNotes(content, 'notes'));
    }
  }

  // Merge & Project
  const merged = engine.mergeCandidates(allRecords);
  const projected = engine.projectOutput(merged, config);

  console.log(JSON.stringify(projected, null, 2));
}

main();
