// Writes ../reports/README.md (static text + catalogue built from every expected.json).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', 'reports');
const ids = fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory()).sort();
const ex = ids.map((id) => JSON.parse(fs.readFileSync(path.join(root, id, 'expected.json'), 'utf8')));
const fileOf = (id) => fs.readdirSync(path.join(root, id)).find((f) => f.startsWith('report.'));
const kb = (id) => `${Math.round(fs.statSync(path.join(root, id, fileOf(id))).size / 1024)} KB`;

const catalogue = ex.map((e) => {
  const rm = e.expected_removed_pages.length ? e.expected_removed_pages.join(',') : '-';
  return `| ${e.fixture_id} | ${e.source_type} | ${e.pages.length} | ${e.values.length} | ${rm} | ${e.layout_tags.join(', ')} |`;
}).join('\n');

const COVER = [
  ['Single-column table', 'single-column-table', 'fx01, fx04-fx13, fx16, fx19-fx26'],
  ['Two-column layout', 'two-column', 'fx02'],
  ['Multi-page, repeated header and footer', 'header-footer-repeat', 'fx03 (also fx14, fx17, fx18, fx21, fx22)'],
  ['Mixed units (mmol/L, umol/L, pmol/L, nmol/L, ng/mL, pg/mL)', 'mixed-units', 'fx04 (mmol/L, umol/L), fx05 (nmol/L, pmol/L thyroid), fx06 (ng/mL, pg/mL), fx07 (nmol/L, pmol/L), fx26 vs fx25 (mmol/L vs mg/dL)'],
  ['Misspellings and abbreviations', 'misspellings, abbreviations', 'fx08 (SGPT, SGOT), fx09 (Triglycides, Cholestrol), fx10 (S.Creatinine, BUN), fx23 (TGL)'],
  ['Look-alikes on one page', 'look-alikes', 'fx01 (HDL/LDL/VLDL/total/non-HDL), fx05 and fx24 (free vs total T3, T4), fx07 (D2/D3/total), fx11 (fasting/PP/random, urine vs serum glucose), fx10 (urea vs BUN)'],
  ['Flags H, L, "*"', 'flags-HL, flag-star', 'fx13 (all three); H and L on most others'],
  ['Inequality values (<0.1, <3.0, >2000)', 'inequality-values', 'fx13; the fixtures also use inequalities in reference ranges (< 200, > 40)'],
  ['Ordinal urine values (Nil, Trace, 1+, 2-4)', 'ordinal-values', 'fx11, fx12'],
  ['Graph-only page (remove)', 'graph-only', 'fx17 page 2'],
  ['Pure cover and pure summary pages (remove)', 'cover-page, summary-no-values', 'fx18 pages 1 and 4'],
  ['Blank page (remove)', 'blank-page', 'fx18 page 3'],
  ['Look like summaries but hold values (keep)', 'summary-with-values, dashboard-boxes, graph-with-values', 'fx14 page 2, fx15 page 1, fx16 page 1'],
  ['Scanned and skewed image', 'scanned, skewed, noisy, blurred', 'fx19 (PNG, 3.2 degrees), fx21 (scanned PDF, 0.8 degrees)'],
  ['Phone-photo JPEG', 'phone-photo', 'fx20 (-2.6 degrees, uneven light, table visible), fx27'],
  ['Several tests on one day', 'same-day-pair', 'fx23 and fx24 (2026-03-14)'],
  ['Trend across years, same person', 'trend-pair', 'fx25 (2014, mg/dL) and fx26 (2026, mmol/L)'],
  ['Handwritten-style prescription (no values)', 'handwritten, prescription', 'fx27'],
  ['REQ-005 document types without values', 'vaccination, bill, insurance, consultation, discharge-summary, imaging', 'fx28-fx33'],
  ['Scanned thyroid report from 2016 (STORY-021)', 'thyroid-search, old-report', 'fx34'],
  ['Lakh numbers, wrapped names, comparator', 'lakh-numbers, wrapped-names', 'fx35'],
  ['Document type other (a plain letter)', 'other-type, letter', 'fx37'],
  ['Three different dates (collection, reporting, printed)', 'three-dates', 'fx38 (document.dates)'],
  ['Duplicate pair', 'duplicate-of-fx01', 'fx36 duplicates fx01'],
  ['Degradation profiles', '-', 'degraded/ folder in fx19, fx20, fx21, fx34'],
  ['Digital PDF text layer vs scanned PDF without one', 'digital-text-layer, no-text-layer', 'fx22 (text layer) and fx21 (image only); same content'],
];

const md = `# Synthetic lab-report fixtures

Every file here is synthetic. No real patient, lab, hospital or doctor appears: names are
"Test Patient A", "Example Diagnostics Lab", "Sample Path Labs", "Fictional Health Centre",
"Dr. Example Referrer". Every page carries the footer "SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT".
Values are invented and are not medical advice. Total size is about ${(ids.reduce((a, id) => a + fs.statSync(path.join(root, id, fileOf(id))).size, 0) / 1048576).toFixed(1)} MB.

These files are generated. Do not edit them by hand; change \`fixtures/generator/\` and regenerate.

## Regenerate, validate, check determinism

\`\`\`
cd fixtures/generator
npm ci                       # pdf-lib 1.17.1, jpeg-js 0.4.4, pngjs 7.0.0 (exact versions)
npm run generate             # rewrites fixtures/reports/fx*/
npm run validate             # checks every expected.json against the schema below
npm run check:determinism    # two fresh runs + the committed files must hash identically
node readme.mjs              # rebuilds the catalogue in this README
\`\`\`

Output is deterministic: fixed PRNG seeds per fixture, fixed PDF dates, no clock or network use.
The same Node major version should give byte-identical PNG output (zlib output can differ across
major zlib versions); PDFs and expected.json do not depend on it.

## Layout of one fixture

\`fixtures/reports/<fixture-id>/report.pdf | report.png | report.jpg\` and \`expected.json\`.
Fixture ids are stable; tests refer to them. Scanned fixtures (and fx27, fx34) are rendered with an upper-case-only
bitmap font, so their expected strings (\`raw_name\`, \`unit\`, ...) are upper case too, and the micro
sign is printed as "u" (umol/L becomes UMOL/L). \`document\` fields are upper-cased the same way.

## expected.json schema

\`\`\`
{
  "fixture_id": string,                 // equals the directory name
  "synthetic": true,                    // required, always true; CI fails without it
  "description": string,
  "layout_tags": string[],              // see the coverage table
  "source_type": "digital_pdf" | "scanned_pdf" | "image",
  "document": {
    "type": "lab_report" | "prescription" | "imaging_report" | "discharge_summary"
            | "consultation_note" | "vaccination" | "bill" | "insurance_policy" | "other",   // the nine REQ-005 types
    "date": "YYYY-MM-DD",               // sample and report date printed on the document (the collection date when three dates are printed)
    "dates": { "collection": "YYYY-MM-DD", "reporting": "YYYY-MM-DD", "printed": "YYYY-MM-DD" },   // optional, only fx38: three different dates, as printed
    "lab_name": string, "doctor": string, "patient_name": string,
    "handwritten": boolean
  },
  "pages": [ { "page": 1, "kind": "values" | "summary_with_values" | "summary" | "graph"
                                  | "blank" | "cover" | "disclaimer" | "other",
               "must_keep": boolean } ],
  "expected_removed_pages": number[],   // pages that automatic removal MUST remove
  "values": [ {
    "marker_code": string,              // dictionary-v0 code, e.g. "HDL_C"
    "raw_name": string,                 // exactly as printed
    "value_text": string,               // exactly as printed, e.g. "<0.1", "Trace", "2-4"
    "value": number | null,             // numeric part (sign stripped for "<" and ">"); null if ordinal or a range
    "unit": string,                     // as printed, "" if none
    "ref_range_text": string,           // as printed, "" if none
    "ref_low": number | null, "ref_high": number | null,   // parsed from ref_range_text; "< 200" gives ref_high 200
    "flag": "H" | "L" | null,           // printed H, L, or "*" resolved against the range
    "page": number,                     // 1-based page the value is printed on
    "panel": string                     // section heading it is printed under
  } ],
  "must_not_merge": string[][]          // optional: marker codes in each group must stay separate rows
}
\`\`\`

Rules the validator enforces:

- \`must_keep: false\` pages hold no values; pages holding values are \`must_keep: true\` and of kind
  \`values\`, \`summary_with_values\` or \`graph\` (a graph page with a value table under it).
- \`expected_removed_pages\` is a subset of the \`must_keep: false\` pages. A \`must_keep: false\` page that
  is not listed (the disclaimer page in fx03) may be removed but does not have to be.
- Colour and appearance in fx12 are results in words: they are intentionally absent from \`values\`, and a
  parser may leave them out. Specific gravity, ketones and epithelial cells are expected since STORY-123.
- "*" markers are resolved to H or L from the value and range. \`flag\` is null when nothing is printed
  and the value is inside its range.
- The summary pages that hold values (fx14 p2, fx15, fx16) list values that appear nowhere else in
  the same document, so each value is expected exactly once.
- Kind \`other\` is used for the prescription (fx27) and the non-lab documents (fx28-fx33); it was added to the kind list in the brief.
- \`synthetic\` must be \`true\` in every file.
- Non-lab fixtures (fx28-fx33) have \`values: []\`; their pages are kind \`other\`.
- Scanned fixtures fx19, fx20, fx21 and fx34 also have \`degraded/low-dpi\`, \`heavy-noise\` and \`dim-photo\` files (JPEG or PDF). The same expected.json applies to all of them.
- A digital_pdf has a real text layer (checked by inflating the content streams and looking for text
  operators); a scanned_pdf has none.

## Coverage

| Requirement | Tag(s) | Fixtures |
|---|---|---|
${COVER.map(([a, b, c]) => `| ${a} | ${b} | ${c} |`).join('\n')}

All 40 core marker codes in the brief appear at least once (\`npm run validate\` prints the count),
plus VITD2_25OH, VITD3_25OH, NON_HDL_C, GLU_RANDOM and BUN.

## Catalogue

| Fixture | Source | Pages | Values | Removed pages | Tags |
|---|---|---|---|---|---|
${catalogue}
`;
fs.writeFileSync(path.join(root, 'README.md'), md);
console.log(`wrote README.md (${ids.length} fixtures)`);
