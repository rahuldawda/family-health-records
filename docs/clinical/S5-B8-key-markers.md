# S5-B8 key markers for the Home health summary (A-Q14)

Author: clinical-data-specialist. Date: 22 Dec 2026. Answers question 1 of `docs/design/contracts/S5-B8.md` section 9 and STORY-028 AC-1.

## Answer in short
1. The working default (every numeric `core` entry, 37 codes) is **not** right for "Latest results". It would put RBC, MCV, neutrophil %, lymphocyte %, haematocrit, direct bilirubin, urine pH and similar rows beside HbA1c on a screen made for an older person to read at arm's length. The cap of 6 plus "Show all" would then hide the rows a family most often asks about, in dictionary order, not by use.
2. **Do not use one list for both sections.** The key list must filter only "Latest results". "Out of range" must use every numeric `core` entry (37), as the default says. Otherwise a High potassium or a Low platelet count on a report would be missing from the screen whose first section is meant to show out-of-range values (STORY-028 AC-4). This changes the contract: `summary.keyMarkers` applies to `summary-latest` only. Needs the team lead's decision (it touches the contract wording "key values" in section 1, `summary-out`).
3. Recommended `summary.keyMarkers` (ordered; ids are dictionary `code` values; 15 entries):

| # | code | Reason it is on the list (a selection by what Indian reports print as headline lines and what families look up, not a clinical grading) |
|---|---|---|
| 1 | `HBA1C` | The single headline line of a diabetes screen; one number for roughly three months. |
| 2 | `GLU_FASTING` | Printed on every sugar panel; the first sugar number families quote. |
| 3 | `GLU_PP` | The second line of the same sugar pair on Indian reports. |
| 4 | `CHOL_TOTAL` | Headline line of every lipid profile. |
| 5 | `LDL_C` | Headline line of every lipid profile. |
| 6 | `HDL_C` | Headline line of every lipid profile. |
| 7 | `TG` | Headline line of every lipid profile. |
| 8 | `CREAT` | The kidney line on every kidney or renal panel; common in older adults. |
| 9 | `HGB` | The headline line of a CBC; the one CBC value families quote. |
| 10 | `TSH` | The headline line of a thyroid profile; free T3 and free T4 are secondary. |
| 11 | `VITD_25OH` | Very commonly ordered on Indian reports; the total entry, not D2 or D3. |
| 12 | `VITB12` | Very commonly ordered on Indian reports. |
| 13 | `URIC_ACID` | Printed on most kidney and "full body" packages, and families track it. |
| 14 | `ALT` | The liver line most reports lead with (SGPT). |
| 15 | `AST` | Printed with ALT (SGOT); same reason. |

Excluded from the list on purpose: all `lookalike` entries (guard entries, not for the summary), the three non-numeric urine entries (ordinal or text, no number to show), VLDL, RBC, WBC, PLT, HCT, MCV, differential percentages, bilirubin, ALP, protein, albumin, urea, T3, T4, FT3, FT4, sodium, potassium, chloride, urine pH. They still appear in "Out of range" (all 37 numeric core entries) and in Trends (S5-B7). Sodium and potassium were considered for the list: they are left out only because they print as a three-line panel that is usually unremarkable; this is a judgement the owner or a clinician may overrule (add `NA`, `K`).
4. Order: use this order for cards in "Latest results" (contract question 2 option B) so places are stable for an older reader. "Out of range" keeps newest first.
5. Not clinical advice: the list says which numbers are shown, never what they mean. No thresholds are used; ranges still come from the report.

## What is and is not verified
- Verified (in the repo): every code above exists in `packages/core/src/markers/dictionary-v0.json`, has `tier: core` and `value_type: numeric`. Count of numeric core entries today is 37 (40 core minus `URINE_PROTEIN`, `URINE_GLUCOSE` ordinal and `URINE_PUS_CELLS` text). The contract says 37, which agrees.
- **Not verified externally.** The reason column is a selection by what is printed first on common Indian panels and what families look up. It is the specialist's judgement from the dictionary's panel data (`panels` field), not a published ranking, and I found no published "key marker" list to cite. I tried to cite WHO and National Kidney Foundation pages for diabetes and kidney monitoring; the session network blocked both hosts (`www.who.int`, `www.kidney.org` did not resolve), so nothing is cited from them. Nothing here depends on a clinical claim. Anyone wanting a source-backed list should have a clinician review these 15 codes before release.
- No source disagreements found. No dictionary file was changed.

## Config
`summary.keyMarkers = ["HBA1C","GLU_FASTING","GLU_PP","CHOL_TOTAL","LDL_C","HDL_C","TG","CREAT","HGB","TSH","VITD_25OH","VITB12","URIC_ACID","ALT","AST"]`
Out of range source: all dictionary entries with `tier == "core"` and `value_type == "numeric"` (a derived set, not a second list). A code not in the dictionary must be ignored with a unit test, not crash.
Effect on caps: 15 candidates, 6 shown, "Show all 15" reachable.
