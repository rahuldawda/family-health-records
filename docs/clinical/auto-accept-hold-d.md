# Auto-accept hold d, narrowed (clinical classification)

Author: clinical-data-specialist. Date: 22 Dec 2026. Input: the `unverified` array of the 21 dictionary entries that have one besides `display_decimals` (`packages/core/src/markers/dictionary-v0.json`, gate in `packages/core/src/extraction/auto-accept-gate.ts`, commit 65f650f).

## Principle
Hold a value only when an unverified fact can change the STORED number, its unit, or WHICH marker it is stored under, and only for the rows that use that fact. A frequency claim ("seen on many reports"), a LOINC code or a display detail does not change what is stored. No source disagreement was found. This is a data-quality rule from the dictionary's own notes, not a medical one.

## Kinds
| Kind | Holds? | One reason |
|---|---|---|
| `display_decimals` gap | no (already excluded) | draws a number, does not change it |
| Frequency or usage claim for a label or unit that IS in the dictionary with a cited identity factor | no | the stored number and marker are fixed by the cited synonym or `UNIT_IDENTITY` factor; "how often" does not change them |
| LOINC or description note | no | not stored in the value |
| OCR-confusion guesses | no for digital text | digital PDFs have no OCR error; the guesses only matter for scans, which this floor does not auto-accept |
| An unverified synonym or label the row actually matched | **yes, that row only** | the marker may be the wrong one |
| An unverified or unsourced unit conversion factor the row actually used | **yes, that row only** | the stored number is our arithmetic |
| An unverified mapping assumption that applies to every row of the entry | **yes, the entry** | the marker may be the wrong one for every row |

## Classification, entry by entry
H = holds. N = does not hold. "row" = only a row whose printed label or unit is the named one; the gate then needs the printed label and unit text (it has `unit_recognised` and `value_text` today).

| Entry | Unverified item (short) | Result | Reason |
|---|---|---|---|
| TG | "TGL" abbreviation frequency | H row: label "TGL" | an unverified synonym; other labels are fine |
| HDL_C | "Good Cholesterol" as a label | H row: that label | unverified synonym |
| LDL_C | "Bad Cholesterol" as a label | H row: that label | unverified synonym |
| CHOL_HDL_RATIO | "Cardiac Risk Ratio" | already held (lookalike) | no change |
| HGB | "gm%" and "g%" frequency | N | both units are in `accepted_units` with factor 1 (`UNIT_IDENTITY`); frequency only |
| WBC | "TLC" standard usage | H row: label "TLC" | unverified synonym |
| PLT | "lakhs/cumm" frequency | N | factor 100000 is a unit identity (1 lakh = 100,000), already cited; frequency only |
| NEUT_PCT | "Polymorphs", "DLC-N" labels | H row: those labels | unverified synonyms |
| AST | "S.G.O.T." punctuated form | N | punctuation variant of the cited SGOT alias |
| CREAT | mmol/L creatinine is rare | N | the factor is sourced (LABCORP, PMC_SI); rarity only |
| UREA | assumption that reports print Urea and BUN as separate rows | H entry | urea and BUN differ by about 2.14, and the dictionary itself says "confirm with real reports" |
| URIC_ACID | factor 16.81 / 59.48 not sourced; Labcorp value used | H row: unit mmol/L or umol/L (any converted unit); N for mg/dL | the converted number is ours, up to 0.8% off (dictionary notes item 4) |
| TSH | "mIU/mL" magnitude/frequency, "flag to review always" | H row: unit mIU/mL | factor 1000 against uIU/mL; a TSH printed in mIU/mL is far more likely a mistaken unit, and the entry itself says always review; other TSH units N |
| T3_TOTAL | unit-based hint ranges that separate FT3 from TT3 | H entry | they decide which marker the row is; "confirm with real data" |
| FT3 | factor from Mayo/other table via search snippets only | H row: unit pmol/L (and any other converted unit except the identities); N for pg/mL | conversion is ours and unverified |
| GLU_PP | LOINC 1521-4 means 2 hours post meal | N for the value; H row only if the printed label states a timing other than 2 hours | the LOINC code is not stored; a "1 hr" row labelled PP would be a different test |
| HBA1C | OCR confusions in "A1c" | N | digital only; scans are never auto-accepted |
| VITD_25OH | "Vitamin D3" meaning total | already held (ambiguous label) | no change |
| VITB12 | the B1 negative pattern is untested on other punctuation | N | the row must match a B12 synonym exactly; a fuzzy match is never auto-accepted (assumed from the dictionary's matching order; doc-proc to confirm in code) |
| URINE_PROTEIN | "Albumin" printed for the dipstick row | H entry | marker mapping; not a number, so it is not charted anyway |
| URINE_PUS_CELLS | "Pus Cells" vs "WBC" frequency | N | label is in the dictionary; text value is not charted anyway |
| Other 35 entries | display_decimals only | N | |

The lookalike entries (CHOL_HDL_RATIO, NEUT_ABS and the rest) stay held by hold a.

## How to implement (for doc-proc)
- Replace "any unverified fact holds the entry" by a small table keyed by marker code: `entryHold` (UREA, T3_TOTAL, URINE_PROTEIN), `labelHold` (TG: TGL; HDL_C: Good Cholesterol; LDL_C: Bad Cholesterol; WBC: TLC; NEUT_PCT: Polymorphs, DLC-N; compare after lower-casing and removing punctuation and spaces) and `unitHold` (URIC_ACID: every unit with a factor other than 1; FT3: pmol/L; TSH: mIU/mL; GLU_PP: label timing other than 2 hours). Plain data next to the gate, no medical thresholds.
- If the matched label is not available to the gate, hold the whole entry for TG, HDL_C, LDL_C, WBC and NEUT_PCT (safe, costs recall); the better route passes the printed label into `holdReason`.
- Long-term: add structured fields to the dictionary entries (`unverified_labels`, `unverified_units`) so the table comes from the data. I can do that if you want; I have not changed the dictionary.

## Expected count
Of the 81 values held by hold d on the golden set, the entry-level holds that remain are UREA (4), T3_TOTAL (3), URINE_PROTEIN and URINE_PUS_CELLS (2); unit holds touch about 2 more (TSH mIU/L-type and FT3 pmol/L, counted from the expected units: 1 and 1). That releases about 70 of the 81, so about 120 to 126 of 157 auto-accept. This is an estimate from `expected.json` counts by marker and unit; it ignores label-text holds (the expected files do not store the printed label) and values that fail another gate (inequality, weak evidence). The real number comes from running the golden test; the requirement is still 0 wrong.

## Not verified
All reasons come from the dictionary's own notes and the identity factors it cites; no external source was needed. The rarity and frequency claims remain unverified and are not made more true by this classification.
