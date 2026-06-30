# /// script
# requires-python = ">=3.11"
# dependencies = [
#     "fpdf2",
# ]
# ///
import sys
from fpdf import FPDF

class PDF(FPDF):
    def header(self):
        self.set_font("helvetica", "B", 14)
        self.cell(0, 10, "Eightfold Engineering Intern - Technical Design", border=False, align="C", new_x="LMARGIN", new_y="NEXT")
        self.set_font("helvetica", "I", 10)
        self.cell(0, 10, "Multi-Source Candidate Data Transformer", border=False, align="C", new_x="LMARGIN", new_y="NEXT")
        self.ln(5)

pdf = PDF()
pdf.add_page()
pdf.set_font("helvetica", size=10)

content = """
1. Pipeline & Step Breakdown
- Ingest & Parse: Extract raw data from CSV, ATS JSON, GitHub API, and Notes text.
- Normalize: Standardize specific types (Phones to E.164, Dates to YYYY-MM, Countries to ISO-3166-1 alpha-2, Skills canonicalized via mapping).
- Entity Resolution: Match records belonging to the same candidate using exact email, normalized phone, or exact name match.
- Conflict Resolution & Confidence: Assign base confidence scores (LinkedIn: 0.95, GitHub: 0.90, ATS: 0.85, CSV: 0.80, Notes: 0.60). Select the single value with the highest confidence. Compute combined confidence when sources agree.
- Project & Validate: Dynamically reshape canonical profiles to requested JSON structure using runtime config paths.

2. Canonical Schema & Normalized Formats
- Phones: E.164 (+15550199234).
- Locations: Extracted and mapped to ISO-3166 (e.g., 'United States' -> 'US').
- Skills: Grouped and canonicalized (e.g., 'js' -> 'JavaScript').
- Provenance: Every field includes a list of {field, source, method, confidence} detailing its origin.

3. Merge / Conflict-Resolution Policy
- Match Keys: Array intersection for emails and phones.
- Conflict Resolution: For single-valued fields (e.g., name, location), the value from the highest-confidence source wins. For arrays (skills, links), we union them, combining confidences where they overlap.
- Missing Values: Gracefully defaults to null; invalid sources do not crash the pipeline.

4. Runtime Custom-Output Config
- Users provide a JSON config dictating the output shape.
- Projection: The `from` key extracts values using JSON path traversal (e.g., `emails[0]`).
- Rules: The config handles missing values (`null`, `omit`, `error`) and applies per-field normalization functions dynamically.

5. Edge Cases & Scope
- Edge Case 1: Partial names or slight misspellings (e.g., "John Doe" vs "Jonathan Doe"). Handled via robust email/phone fallback entity resolution.
- Edge Case 2: Incomplete Dates ("June 2021" vs "2021/05"). Handled via Regex & Date parsing fallback standardizing to YYYY-MM.
- Edge Case 3: Missing required projection fields. Config `on_missing` behavior handles failing gracefully or throwing explicit errors.
- Descoped: Complex NLP entity extraction from free-text notes. A simplistic regex-based fallback is used in the prototype due to time pressure.
"""

pdf.multi_cell(0, 6, txt=content)

output_name = "TeeshaDhiman_teesha14115@gmail.com_Eightfold.pdf"
pdf.output(output_name)
print(f"Generated {output_name} successfully.")
