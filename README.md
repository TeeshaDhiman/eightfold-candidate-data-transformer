# Multi-Source Candidate Data Transformer
> Eightfold Engineering Intern Assignment — A deterministic pipeline that ingests messy candidate data from multiple sources, resolves conflicts, and emits a schema-valid canonical JSON profile.

---

## Project Structure
```
eightfold-candidate-transformer/
├── pipeline.js              # Core engine: Ingestion → Normalization → Merging → Projection
├── cli.js                   # Node.js CLI interface
├── index.html               # Interactive web dashboard (no server needed)
├── config.json              # Default output schema / projection config
├── test.js                  # Test suite (3 tests, covering edge cases)
├── sample_output.json       # Pre-generated output from all sample inputs
├── generate_pdf.py          # Generates the 1-page PDF design document
└── samples/
    ├── recruiter_export.csv     # Structured source 1
    ├── ats_export.json          # Structured source 2
    ├── github_mock.json         # Unstructured source 1
    └── recruiter_notes.txt      # Unstructured source 2 (free text)
```

---

## How to Run

### Option 1 — Web UI (No Setup)
Open `index.html` directly in any browser. Mock data is pre-loaded.
Click **"Run Pipeline ➔"** to see the live output. Edit the config box to test a custom schema.

### Option 2 — CLI (Requires Node.js v16+)
```bash
node cli.js config.json samples/recruiter_export.csv samples/ats_export.json samples/github_mock.json samples/recruiter_notes.txt
```

### Option 3 — Run Tests
```bash
node test.js
# ✅ All tests passed successfully!
```

### Option 4 — Generate PDF Design Doc (Requires Python 3)
```bash
pip install fpdf2 && python generate_pdf.py
```

---

## Key Features
- **4 Source Types**: CSV, ATS JSON, GitHub API mock, and free-text Recruiter Notes
- **Normalization**: Phones → E.164, Dates → YYYY-MM, Skills → canonical names
- **Entity Resolution**: Cascading match by Email → Phone → Name
- **Conflict Resolution**: Source confidence hierarchy with full provenance tracking
- **Dynamic Projection**: Runtime schema reshaping via `config.json`
- **Graceful Degradation**: Malformed sources are skipped silently

---

## Assumptions
- Mock candidates were created since no sample inputs were provided in the prompt.
- Free-text note parsing uses regex/keyword scanning (production would use an LLM/NLP service).
- LinkedIn confidence weight is pre-configured but not demonstrated (API access required).
