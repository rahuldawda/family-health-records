# S5-A12: data that keeps a value waiting for a person (STORY-108)

Author: clinical-data-specialist, 23 Dec 2026. For security findings H-A, H-B and M-D. Nothing here accepts, changes or rejects a value.

## 1. Specimen words and panel headings (H-A, H-B)
Data: `packages/core/src/extraction/specimen-words.json`. Shape:

```
{ "match": string,                                  // the rule, in words
  "specimens": [{ "specimen": string, "words": string[] }],
  "aloneWords": string[],                           // STORY-117: count only when a line is nothing but specimen words
  "ignore": string[],                               // phrases deleted before the words are tested
  "panelHeadings": string[] }                       // whole-line headings (compare nameKey of the whole line)
```

**Rule (H-A).** `nameKey` both sides, whole words. Test only the report title, section and panel headings, and a "Sample Type" / "Specimen" / "Sample" line. Delete `ignore` phrases, then look for `words`.
Hold when any named `specimen` is not in the marker's dictionary `specimen` list: also when the row's own name is plain. The dictionary lists only serum, plasma, whole blood and urine, so every other fluid holds every marker.

**Choices.**
- "24 hour", "spot" and "timed" are read as urine: a blood marker under them waits.
- Serum, plasma, whole blood, blood and EDTA are not words: they never hold. A blood marker printed under the wrong blood tube is not this finding.
- A wrongly held value costs one tap; a wrongly accepted one is a wrong chart. So "fluid", "drain" and "tissue" are broad on purpose.

**Materials added for STORY-117 (25 Dec 2026).** Bile, gastric juice and vitreous were missing. A word that is also in ordinary
comments on a blood report, or is a short form, is in `aloneWords` (bile, gastric juice, MSU, BAL, motion, sweat, bone marrow and
so on): it holds the file only when a line is that word and no more. A comment wrapped so that its last word stands alone
("... lost in / sweat.") also holds; that costs a tap.
Left out: smear (peripheral smear is blood), discharge, secretion, aspiration, marrow and washing as single words, biliary,
gastric, vomiting, sweating (comment words); stone, hair, nail (names and package headings); plural and ascetic (English words,
though they are misspellings of pleural and ascitic); U, Ur, EPS, PD, ET (units or other things); cord blood (blood; a label
that says it already holds). None of these spellings or short forms is verified as printed by Indian laboratories (UNVERIFIED).

**Must not trigger** (`ignore`, or no word matches): letterhead "24 Hours Service", "Open 24 Hours", "24 Hour Home Collection"; "Spot Registration"; "Tissue Transglutaminase" (a serum antibody); "G-CSF"; "Fluoride" plasma; "Balance" (so "BAL" alone is not a word); "Urea", "Uric Acid".

**For the wiring.** `readPage` keeps an all-capitals title until the next one, so a urine title can hold blood rows printed after it under a mixed-case heading. That is safe. If recall suffers, let a later known blood panel heading end it; do not let a row name end it.

**Headings (H-B).** A single line next to a row holds it unless the whole line is one of `panelHeadings` and there is a clear gap. "Blood Sugar" is left out because it is also a printed test name. A name not listed only costs a tap. No part of a test name ("HDL", "Cholesterol", "Creatinine", "Urine") may ever be added.

The words and headings are authored from ordinary report wording. How often Indian labs print each one is **not verified**.

## 2. Possible ranges (M-D)
Data: `packages/core/src/extraction/possible-ranges.json`, generated from the source (no number typed by hand). Shape:

```
{ "sources": {...},
  "ranges": { "<CODE>": { "unit", "low", "high", "from", "basis": [{file, loinc, conceptId, unit, low, high}] } },
  "excludedRows": [...], "needsDoctor": { "<CODE>": reason } }
```

**Rule.** When `unit_normalised` equals `unit`, a `value_normalised` below `low` or above `high` (bounds themselves are inside) waits for a person. Never change or reject it.
The ratio ranges apply once the unitless fix (PR 144) gives ratios a stored unit.

**Source.** OHDSI Data Quality Dashboard v1.4.1, concept-level plausible values (commit in the file; accessed 23 Dec 2026). Rows are matched to our LOINC codes by their long name.
Where its rows differ (its study-a-thon file, its LOINC codes of one analyte, or equivalent units), the range is the widest and every row is kept in `basis`.
Two rows are excluded, with reasons, in `excludedRows`. HBA1C lists LOINC 41995-2 (a mass per volume) beside the percent codes; that dictionary entry should be checked separately.

**What these numbers are not.** OHDSI's are data-quality thresholds, not the limits of what a body can do; OHDSI removed most of them in v2.0.0 because many flagged plausible values.
Where one was a normal upper limit and a source gives a "not believable above" limit, that limit replaces it (`highFrom: MIMIC_CODE`, quoted line in `basis`):
WBC, HCT, CREAT, the three glucose entries, BUN, NA, K. These are intensive-care sanity limits; they catch far fewer lost decimal points than before.
**Bounds still at or near a normal limit** (a plausible result waits; no source found to widen them):
highs T4 10, uric acid 10, globulin 4, GGT 90, B12 1200, ALP 731, RBC 6, MCV 120, MCHC 40;
lows TG 40, total cholesterol 50, VLDL 6, cholesterol/HDL 2, total protein 6, globulin 2, ALP 20, AST and ALT 5, BUN 5, fasting glucose 50, B12 278, total T3 60, free T3 1, K 3, MCV 70, MCHC 27.
**Not a doctor's review.** The owner's open question about a doctor's check applies to every row.

**Correction (23 Dec).** MCV, MCHC, ESR and total 25-OH vitamin D were listed as having no published range. The source has rows for their LOINC codes under other long names; they are now used.

**Needs a doctor (no range):** NON_HDL_C, EAG, VITD2_25OH, VITD3_25OH and the urine markers.
NEUT_PCT and LYMPH_PCT have only the arithmetic 0 to 100.

## 3. Fixtures
`fixtures/holds/<id>/report.pdf` and `expected.json` (`outcome`: `wait` or `ok`), built by `node fixtures/generator/holds.mjs`; separate from `fixtures/reports/`, so the golden counts do not move.
On `feat/s5-a12-save-values` at edd70b2e every `wait` case is auto-accepted by the current parser, which reproduces H-A, H-B and M-D. PDF text was read with PDF.js, not through the apps.
M-D cases print an H or L flag: without it the value is already held, by the flag disagreement in the confidence score.
Every H-A and H-B value is inside its possible range, so those cases wait only for their own finding. A test holds this.
