# A value and a printed range in different scales (STORY-108)

`Platelet Count 2.5 lakhs/cumm` against `150000 - 410000` would read "Low". The range is in /cumm and the value in lakhs.
The rule below stops any High or Low from such a range. It looks only at the range, never at the person's result, so a very low
or very high result is judged exactly like a normal one. No window is shown to anyone and none interprets a result.

## Which markers can meet it
Only markers whose accepted units in `dictionary-v0.json` differ in scale, or whose range is commonly written in another scale.

| Marker | Scales that can be mixed |
|---|---|
| PLT | /cumm (x1), thousands (x1000), lakhs (x100000) |
| WBC, NEUT_ABS, LYMPH_ABS | /cumm (x1), thousands (x1000) |
| RBC | million/cumm against a range in /cumm (the latter is not an accepted RBC unit) |
| HBA1C | % against mmol/mol |
| HCT | % against L/L or a fraction |

How often Indian reports do this is not known: no source was found. The dictionary lists the lakh spellings.

## Rule
Applies to an entry with `range_scale` when the printed range gives at least one bound.
1. The range prints its own unit: a unit of the marker with another factor than the value's unit is a mismatch.
2. Otherwise, the value's unit is missing or not listed: the scale cannot be checked, treat as a mismatch.
3. Otherwise take the upper bound (the lower one when there is no upper), convert it with the VALUE's unit, and compare with
   `range_scale` in the canonical unit: mismatch when `bound < min` or `bound >= below`.

| Marker | min | below | Built from |
|---|---|---|---|
| PLT | 45000 /uL | 4500000 /uL | usual adult upper limit 450000, /10 and x10 |
| WBC | 1100 /uL | 110000 /uL | 11000 |
| NEUT_ABS | 750 /uL | 75000 /uL | 7500 |
| LYMPH_ABS | 330 /uL | 33000 /uL | 3300 (one laboratory) |
| RBC | 0.61 million/uL | 61 | 6.1 |
| HBA1C | 3.5 % | 20 % | arithmetic on the NGSP/IFCC formula and the possible-range high |
| HCT | 5 % | 101 % | arithmetic: a fraction is at most 1, a percentage at most 100 |

The count limits were seen in web-search summaries on 23 Dec 2026; the pages were not opened (hosts outside the session
network). They only pick a scale, and a factor of 10 each way leaves room for age and laboratory differences. URLs are in the
dictionary entries. A person should open them once before release.

## What happens on a mismatch
- `ref_low` and `ref_high` are null. `ref_range_text` stays as printed.
- A `*` gives no H or L (it would come from this range). A printed letter flag (H, L) is the laboratory's own and is kept.
- The value is `pending`: it goes to "Values to check", whatever its confidence.
- Status is "No range on report" (existing words), before and after "Yes, it matches"; Trends draws no band. The range line
  uses the existing "Report range {{text}}", so the person still sees what was printed.

## Controls that must stay
Severe results in the same scale keep their range: platelets 0.05 lakhs against `1.5 - 4.1` reads Low and waits (no printed
flag); 5000 /cumm with a printed L against `150000 - 410000` reads Low; WBC 100000 /cumm reads High.

## Not covered
- mg/dL against mmol/L, mg/dL against umol/L, g/dL against g/L and the like, without a unit in the range: no size rule here.
- A range taken from a neighbouring row or column that happens to be in the same scale.
- A unit corrected by a person after extraction: bounds judged "ok" against the misread unit stay. Running the same check where
  status is read would close this.

## Tests
`fixtures/range-scale/` (generator `fixtures/generator/range-scale.mjs`), `packages/core/test/golden/STORY-108.range-scale.test.ts`
(red until the parser applies the rule), `packages/core/test/STORY-108.range-scale-data.test.ts`.
