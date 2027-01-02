# Synthetic lab-report fixtures

Every file here is synthetic. No real patient, lab, hospital or doctor appears: names are
"Test Patient A", "Example Diagnostics Lab", "Sample Path Labs", "Fictional Health Centre",
"Dr. Example Referrer". Every page carries the footer "SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT".
Values are invented and are not medical advice. Total size is about 3.5 MB.

These files are generated. Do not edit them by hand; change `fixtures/generator/` and regenerate.

## Regenerate, validate, check determinism

```
cd fixtures/generator
npm ci                       # pdf-lib 1.17.1, jpeg-js 0.4.4, pngjs 7.0.0 (exact versions)
npm run generate             # rewrites fixtures/reports/fx*/
npm run validate             # checks every expected.json against the schema below
npm run check:determinism    # two fresh runs + the committed files must hash identically
node readme.mjs              # rebuilds the catalogue in this README
```

Output is deterministic: fixed PRNG seeds per fixture, fixed PDF dates, no clock or network use.
The same Node major version should give byte-identical PNG output (zlib output can differ across
major zlib versions); PDFs and expected.json do not depend on it.

## Layout of one fixture

`fixtures/reports/<fixture-id>/report.pdf | report.png | report.jpg` and `expected.json`.
Fixture ids are stable; tests refer to them. Scanned fixtures (and fx27, fx34) are rendered with an upper-case-only
bitmap font, so their expected strings (`raw_name`, `unit`, ...) are upper case too, and the micro
sign is printed as "u" (umol/L becomes UMOL/L). `document` fields are upper-cased the same way.

## expected.json schema

```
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
```

Rules the validator enforces:

- `must_keep: false` pages hold no values; pages holding values are `must_keep: true` and of kind
  `values`, `summary_with_values` or `graph` (a graph page with a value table under it).
- `expected_removed_pages` is a subset of the `must_keep: false` pages. A `must_keep: false` page that
  is not listed (the disclaimer page in fx03) may be removed but does not have to be.
- Colour and appearance in fx12 are results in words: they are intentionally absent from `values`, and a
  parser may leave them out. Specific gravity, ketones and epithelial cells are expected since STORY-123.
- "*" markers are resolved to H or L from the value and range. `flag` is null when nothing is printed
  and the value is inside its range.
- The summary pages that hold values (fx14 p2, fx15, fx16) list values that appear nowhere else in
  the same document, so each value is expected exactly once.
- Kind `other` is used for the prescription (fx27) and the non-lab documents (fx28-fx33); it was added to the kind list in the brief.
- `synthetic` must be `true` in every file.
- Non-lab fixtures (fx28-fx33) have `values: []`; their pages are kind `other`.
- Scanned fixtures fx19, fx20, fx21 and fx34 also have `degraded/low-dpi`, `heavy-noise` and `dim-photo` files (JPEG or PDF). The same expected.json applies to all of them.
- A digital_pdf has a real text layer (checked by inflating the content streams and looking for text
  operators); a scanned_pdf has none.

## Coverage

| Requirement | Tag(s) | Fixtures |
|---|---|---|
| Single-column table | single-column-table | fx01, fx04-fx13, fx16, fx19-fx26 |
| Two-column layout | two-column | fx02 |
| Multi-page, repeated header and footer | header-footer-repeat | fx03 (also fx14, fx17, fx18, fx21, fx22) |
| Mixed units (mmol/L, umol/L, pmol/L, nmol/L, ng/mL, pg/mL) | mixed-units | fx04 (mmol/L, umol/L), fx05 (nmol/L, pmol/L thyroid), fx06 (ng/mL, pg/mL), fx07 (nmol/L, pmol/L), fx26 vs fx25 (mmol/L vs mg/dL) |
| Misspellings and abbreviations | misspellings, abbreviations | fx08 (SGPT, SGOT), fx09 (Triglycides, Cholestrol), fx10 (S.Creatinine, BUN), fx23 (TGL) |
| Look-alikes on one page | look-alikes | fx01 (HDL/LDL/VLDL/total/non-HDL), fx05 and fx24 (free vs total T3, T4), fx07 (D2/D3/total), fx11 (fasting/PP/random, urine vs serum glucose), fx10 (urea vs BUN) |
| Flags H, L, "*" | flags-HL, flag-star | fx13 (all three); H and L on most others |
| Inequality values (<0.1, <3.0, >2000) | inequality-values | fx13; the fixtures also use inequalities in reference ranges (< 200, > 40) |
| Ordinal urine values (Nil, Trace, 1+, 2-4) | ordinal-values | fx11, fx12 |
| Graph-only page (remove) | graph-only | fx17 page 2 |
| Pure cover and pure summary pages (remove) | cover-page, summary-no-values | fx18 pages 1 and 4 |
| Blank page (remove) | blank-page | fx18 page 3 |
| Look like summaries but hold values (keep) | summary-with-values, dashboard-boxes, graph-with-values | fx14 page 2, fx15 page 1, fx16 page 1 |
| Scanned and skewed image | scanned, skewed, noisy, blurred | fx19 (PNG, 3.2 degrees), fx21 (scanned PDF, 0.8 degrees) |
| Phone-photo JPEG | phone-photo | fx20 (-2.6 degrees, uneven light, table visible), fx27 |
| Several tests on one day | same-day-pair | fx23 and fx24 (2026-03-14) |
| Trend across years, same person | trend-pair | fx25 (2014, mg/dL) and fx26 (2026, mmol/L) |
| Handwritten-style prescription (no values) | handwritten, prescription | fx27 |
| REQ-005 document types without values | vaccination, bill, insurance, consultation, discharge-summary, imaging | fx28-fx33 |
| Scanned thyroid report from 2016 (STORY-021) | thyroid-search, old-report | fx34 |
| Lakh numbers, wrapped names, comparator | lakh-numbers, wrapped-names | fx35 |
| Document type other (a plain letter) | other-type, letter | fx37 |
| Three different dates (collection, reporting, printed) | three-dates | fx38 (document.dates) |
| Duplicate pair | duplicate-of-fx01 | fx36 duplicates fx01 |
| Degradation profiles | - | degraded/ folder in fx19, fx20, fx21, fx34 |
| Digital PDF text layer vs scanned PDF without one | digital-text-layer, no-text-layer | fx22 (text layer) and fx21 (image only); same content |

All 40 core marker codes in the brief appear at least once (`npm run validate` prints the count),
plus VITD2_25OH, VITD3_25OH, NON_HDL_C, GLU_RANDOM and BUN.

## Catalogue

| Fixture | Source | Pages | Values | Removed pages | Tags |
|---|---|---|---|---|---|
| fx01-lipid-single-column-digital | digital_pdf | 1 | 6 | - | single-column-table, look-alikes, flags-HL, digital-text-layer |
| fx02-two-column-kidney-electrolytes-digital | digital_pdf | 1 | 12 | - | two-column, digital-text-layer, flags-HL |
| fx03-cbc-multipage-header-footer-digital | digital_pdf | 3 | 12 | - | multi-page, header-footer-repeat, continued-table, disclaimer-page, digital-text-layer |
| fx04-mixed-units-mmol-umol-digital | digital_pdf | 1 | 7 | - | mixed-units, single-column-table, digital-text-layer, look-alikes |
| fx05-thyroid-free-vs-total-pmol-digital | digital_pdf | 1 | 5 | - | look-alikes, mixed-units, single-column-table, digital-text-layer |
| fx06-vitamin-d-b12-ng-pg-digital | digital_pdf | 1 | 2 | - | mixed-units, single-column-table, digital-text-layer, flags-HL |
| fx07-vitamin-d-d2-d3-nmol-pmol-digital | digital_pdf | 1 | 4 | - | look-alikes, mixed-units, single-column-table, digital-text-layer |
| fx08-liver-abbreviations-sgpt-sgot-digital | digital_pdf | 1 | 7 | - | abbreviations, single-column-table, digital-text-layer, flags-HL |
| fx09-lipid-misspellings-tgl-digital | digital_pdf | 1 | 5 | - | misspellings, single-column-table, look-alikes, digital-text-layer |
| fx10-kidney-screatinine-bun-digital | digital_pdf | 1 | 7 | - | abbreviations, look-alikes, single-column-table, digital-text-layer |
| fx11-glucose-lookalikes-urine-glucose-digital | digital_pdf | 1 | 6 | - | look-alikes, single-column-table, ordinal-values, digital-text-layer, flags-HL |
| fx12-urine-ordinal-values-digital | digital_pdf | 1 | 7 | - | ordinal-values, single-column-table, digital-text-layer, non-dictionary-rows |
| fx13-flags-and-inequalities-digital | digital_pdf | 1 | 8 | - | flags-HL, flag-star, inequality-values, single-column-table, digital-text-layer |
| fx14-summary-of-abnormal-with-values-digital | digital_pdf | 2 | 8 | - | summary-with-values, multi-page, digital-text-layer, flags-HL |
| fx15-dashboard-boxes-digital | digital_pdf | 1 | 9 | - | summary-with-values, dashboard-boxes, digital-text-layer, flags-HL |
| fx16-graph-with-value-table-digital | digital_pdf | 1 | 4 | - | graph-with-values, digital-text-layer, single-column-table |
| fx17-graph-only-page-removed-digital | digital_pdf | 2 | 2 | 2 | graph-only, multi-page, digital-text-layer |
| fx18-cover-summary-blank-removed-digital | digital_pdf | 4 | 6 | 1,3,4 | cover-page, summary-no-values, blank-page, multi-page, digital-text-layer |
| fx19-scanned-skewed-image-png | image | 1 | 8 | - | scanned, skewed, noisy, blurred, single-column-table, image-png |
| fx20-phone-photo-jpeg | image | 1 | 7 | - | phone-photo, skewed, uneven-lighting, background-visible, single-column-table, image-jpeg |
| fx21-scanned-pdf-no-text-layer | scanned_pdf | 2 | 13 | - | scanned, no-text-layer, multi-page, skewed, single-column-table, pair-with-fx22 |
| fx22-digital-pdf-text-layer | digital_pdf | 2 | 13 | - | digital-text-layer, multi-page, single-column-table, pair-with-fx21 |
| fx23-same-day-lipid-digital | digital_pdf | 1 | 5 | - | same-day-pair, abbreviations, single-column-table, digital-text-layer |
| fx24-same-day-thyroid-digital | digital_pdf | 1 | 5 | - | same-day-pair, single-column-table, digital-text-layer, look-alikes |
| fx25-trend-2014-lipid-digital | digital_pdf | 1 | 5 | - | trend-pair, old-layout, single-column-table, digital-text-layer, look-alikes |
| fx26-trend-2026-lipid-mmol-digital | digital_pdf | 1 | 4 | - | trend-pair, mixed-units, single-column-table, digital-text-layer, look-alikes |
| fx27-prescription-handwritten-jpeg | image | 1 | 0 | - | handwritten, prescription, no-values, phone-photo, image-jpeg |
| fx28-vaccination-record-digital | digital_pdf | 1 | 0 | - | no-values, text-document, digital-text-layer, vaccination |
| fx29-bill-digital | digital_pdf | 1 | 0 | - | no-values, text-document, digital-text-layer, bill |
| fx30-insurance-policy-digital | digital_pdf | 1 | 0 | - | no-values, text-document, digital-text-layer, insurance |
| fx31-consultation-note-digital | digital_pdf | 1 | 0 | - | no-values, text-document, digital-text-layer, consultation |
| fx32-discharge-summary-digital | digital_pdf | 2 | 0 | - | no-values, text-document, digital-text-layer, discharge-summary, multi-page |
| fx33-imaging-report-digital | digital_pdf | 1 | 0 | - | no-values, text-document, digital-text-layer, imaging |
| fx34-scanned-thyroid-2016-pdf | scanned_pdf | 1 | 3 | - | scanned, no-text-layer, skewed, old-report, single-column-table, thyroid-search |
| fx35-lakh-comparator-wrapped-names-digital | digital_pdf | 1 | 5 | - | lakh-numbers, wrapped-names, inequality-values, single-column-table, digital-text-layer |
| fx36-duplicate-of-fx01-digital | digital_pdf | 1 | 6 | - | single-column-table, look-alikes, flags-HL, digital-text-layer, duplicate-of-fx01 |
| fx37-plain-letter-other-digital | digital_pdf | 1 | 0 | - | no-values, text-document, digital-text-layer, other-type, letter |
| fx38-three-dates-lipid-digital | digital_pdf | 1 | 3 | - | three-dates, single-column-table, digital-text-layer |
