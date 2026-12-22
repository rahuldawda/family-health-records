# S5-B7 converted range: "under 101" or "under 100" (design finding M3)

Author: clinical-data-specialist. Date: 22 Dec 2026. Case: LDL point printed "< 2.6 mmol/L", chart unit mg/dL, dictionary factor 38.67 (`LDL_C` accepted unit mmol/L, `dictionary-v0.json`; the notes record 38.61 vs 38.67, a 0.4% source difference).

## Decision
Choose (c) as the rule, with (b) for the optional converted figure. The printed text is the report's range; a converted bound is our number and must never stand in for it.

1. Whenever a point was converted, show the range as printed, with its unit, in the sentence, tooltip, table and band label: "report range under 2.6 mmol/L as printed". This is the only text that is the report's own range.
2. A converted figure may follow, marked as ours: "about 100 mg/dL". It keeps the printed number's significant figures (2.6 has 2, so the figure has 2: 100), never more. "101" claims a precision (3 digits) the lab never printed: 2.6 stands for anything from 2.55 to 2.65, which is 98.6 to 102.5 mg/dL, so 100 and 101 are both inside it and 101 is a false-precision artefact of the factor.
3. Do not use rule (a) for range bounds. "at least 3 significant figures" is right for a value (it keeps the number comparable on a chart) but wrong for a printed bound, because it invents digits the lab did not print.
4. Safety condition on status (S5-B6): High, Low and In range for a converted point must be decided from the printed value against the printed range in the printed unit, never from the rounded or displayed converted figures. Then "about 100" cannot change a status by rounding, and the 38.61 vs 38.67 disagreement cannot either.

## Why this is safest for an older reader
- It shows what the paper in her hand says, so she can match the screen to the report and the doctor sees a range a lab printed.
- "about 100" matches the cut-off people already know and does not look like a second, different range ("101") next to unconverted neighbours.
- Option (b) alone still hides that the lab printed mmol/L; option (a) shows a range no lab printed.

## Not verified
The 2.6 mmol/L and "under 100 mg/dL" correspondence is arithmetic from the dictionary factor, not a cited clinical statement; I give no cut-off and none is needed. Whether the sentence is too long for a screen reader is a design call. The same rule applies to every converted bound (lower and upper) and to marker types other than cholesterol; a bound printed to 3 digits keeps 3.
