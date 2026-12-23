# S5-A12: data that keeps a value waiting for a person (STORY-108)

Author: clinical-data-specialist, 23 Dec 2026. For security findings H-A, H-B and M-D. Nothing here accepts, changes or rejects a value.

## 1. Specimen words and panel headings (H-A, H-B)
Data: `packages/core/src/extraction/specimen-words.json`. Shape:

```
{ "match": string,                                  // the rule, in words
  "specimens": [{ "specimen": string, "words": string[] }],
  "ignore": string[],                               // phrases deleted before the words are tested
  "panelHeadings": string[] }                       // whole-line headings (compare nameKey of the whole line)
```

**Rule (H-A).** `nameKey` both sides, whole words. Test only the report title, section and panel headings, and a "Sample Type" / "Specimen" / "Sample" line. Delete `ignore` phrases, then look for `words`.
Hold when any named `specimen` is not in the marker's dictionary `specimen` list: also when the row's own name is plain. The dictionary lists only serum, plasma, whole blood and urine, so every other fluid holds every marker.

**Choices.**
- "24 hour", "spot" and "timed" are read as urine: a blood marker under them waits.
- Serum, plasma, whole blood, blood and EDTA are not words: they never hold. A blood marker printed under the wrong blood tube is not this finding.
- A wrongly held value costs one tap; a wrongly accepted one is a wrong chart. So "fluid", "drain" and "tissue" are broad on purpose.

**Must not trigger** (`ignore`, or no word matches): letterhead "24 Hours Service", "Open 24 Hours", "24 Hour Home Collection"; "Spot Registration"; "Tissue Transglutaminase" (a serum antibody); "G-CSF"; "Fluoride" plasma; "Balance" (so "BAL" alone is not a word); "Urea", "Uric Acid".

**For the wiring.** `readPage` keeps an all-capitals title until the next one, so a urine title can hold blood rows printed after it under a mixed-case heading. That is safe. If recall suffers, let a later known blood panel heading end it; do not let a row name end it.

**Headings (H-B).** A single line next to a row holds it unless the whole line is one of `panelHeadings` and there is a clear gap. "Blood Sugar" is left out because it is also a printed test name. A name not listed only costs a tap. No part of a test name ("HDL", "Cholesterol", "Creatinine", "Urine") may ever be added.

The words and headings are authored from ordinary report wording. How often Indian labs print each one is **not verified**.
