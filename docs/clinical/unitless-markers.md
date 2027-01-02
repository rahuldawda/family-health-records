# Markers without a unit (ratios, pH)

Author: clinical-data-specialist, 23 Dec 2026. STORY-026, STORY-108.

## Problem
`normaliseValue` answered `no_canonical_unit` for three markers: `canonical_unit` ("ratio (unitless)", "pH (unitless)") matched no accepted unit. So `value_normalised` stayed null and Trends never drew them, even after a person confirmed.
All 56 dictionary entries were checked: only these three are affected. A test now converts every accepted unit of every entry.

| Marker | Stored unit | Shown beside the number | Read as "no unit" |
|---|---|---|---|
| `URINE_PH` | `pH` | nothing (the name says pH) | empty, `pH`, `-`, en dash, em dash |
| `CHOL_HDL_RATIO` | `ratio` | nothing (the name says ratio) | empty, `ratio`, `:1`, `-`, en dash, em dash |
| `AG_RATIO` | `ratio` | nothing | empty, `ratio`, `:1`, `-`, en dash, em dash |

STORY-123 (1 Jan 2027) added 47 more entries without a unit: ratios, indices, INR, specific gravity, and tests whose result is words (stored word `text result`). The same rules hold: they always wait, and the stored word should not be shown.
`URINE_PUS_CELLS` keeps `/HPF`: a count per field has a unit; "2-4" stays as printed text. `URINE_PROTEIN` and `URINE_GLUCOSE` keep graded text as printed.

## Stored word and shown word
The stored word keeps one marker on one axis. It should NOT be shown: "6.0", not "6.0 pH"; "4.2", not "4.2 ratio".
**Not done here:** the chart, table, list row and point sentence still print the stored unit. The app screens and `point-text.ts` should drop it for entries with `unitless: true`, while still grouping charts by the stored word.

## Auto-accept: these three are never accepted without a person
On `feat/auto-accept-floors` and `feat/s5-a12-save-values`, a born-digital urine pH (with or without "pH" printed) is marked `auto_accepted` by the client with a null value,
and the server trigger (`20261222080000`, "no_value") downgrades it to `pending`. So it is held today only because of this fault. The data fix alone would have released it (reproduced on the a12 code).
`routeValue` now returns `pending` for every `unitless` entry. A missing unit stays held. The two ratios were already held as `lookalike`.
Releasing urine pH later is a team lead decision: pH has no unit by definition (below), but then nothing on the row except its label shows it was read from the right line.

## Sources
- pH is a dimensionless quantity: IUPAC recommendations 1985, https://joomla.iupac.org/publications/pac/1985/pdf/5703x0531.pdf. **Seen only as a search-result summary on 23 Dec 2026; the document was not opened.**
- LOINC 5803-2, 9830-1, 1759-0 are the codes already in the dictionary (registry `LOINC_TX`). loinc.org, ucum.org and goldbook.iupac.org could not be reached from this session, so their example units were not checked.
- A ratio of two amounts in the same unit has no unit: arithmetic (dictionary source `UNIT_IDENTITY`).
- `:1` and dashes as stand-ins for "no unit": authored. **Not verified** on real Indian reports.
No safety claim rests on these sources, because the values are held.

## Values already stored
- Released code writes no `lab_values` rows: `main`, including the last production deployment (`cc86b356`), has no client insert. The writers are on `feat/s5-a12-save-values` (save) and `feat/s5-a11-values-to-check` (confirm or change).
- No older code could store "ratio (unitless)" or "pH (unitless)": it returned null instead. So the new words cannot clash with old ones.
- **Not checked:** the hosted database itself (no access). A row inserted by hand or through the API is possible.
- Confirming a value does not recompute it. A row saved with a null value before this merges stays undrawn, so merge this before the save path ships. No backfill is included.

## Known gap, not fixed (parser)
A `:1` or dash printed in the unit column is read into the range text (":1 1.0 - 2.0"): the value is stored correctly, but the range has no bounds. "1.5:1" printed as the value gives no row.
