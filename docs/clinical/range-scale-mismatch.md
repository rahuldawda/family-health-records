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
| lipids, glucose, EAG | mg/dL against mmol/L |
| creatinine, uric acid, bilirubin | mg/dL against umol/L or mmol/L |
| haemoglobin, proteins, MCHC | g/dL against g/L |
| urea, BUN, vitamins D and B12, thyroid hormones, enzymes, TSH | the unit pairs listed per entry |

How often Indian reports do this is not known: no source was found. The dictionary lists the lakh spellings.

## Rule
Applies to an entry with `range_scale` when the printed range gives at least one bound. Units are compared folded (case, spaces, micro sign).

0. The entry says `range_scale.hold`: a mismatch whenever the range has no unit of its own (size cannot decide).
1. The range prints its own unit: a unit of the marker with another factor than the value's unit is a mismatch.
2. Otherwise, the value's unit is missing or not listed: the scale cannot be checked, treat as a mismatch.
3. Size cannot decide for this value unit: another factor of the marker is closer to the value unit's factor than the window is wide
   (`ratio of the two factors < below / min`): a mismatch. This holds total T3 printed in ng/mL or nmol/L, not in ng/dL. Skip for formula
   units (HbA1c) and for markers with one factor.
4. Otherwise take the upper bound (the lower one when there is no upper), convert it with the VALUE's unit, and compare with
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

## Windows without new numbers (SI against conventional)
`below` is the marker's OHDSI possible-range high (`possible-ranges.json`; wider limits from mimic-code do not move it); `min` is `below` divided by the smallest step from the
canonical unit to another of the marker's units, rounded up. The window is then no wider than that step, so one bound cannot
fit both. NON_HDL_C borrows total cholesterol's high and EAG fasting glucose's. Markers: CHOL_TOTAL, TG, HDL_C, LDL_C, VLDL_C,
NON_HDL_C, HGB, BILI_DIRECT, AST, ALT, ALP, PROTEIN_TOTAL, ALBUMIN, GLOBULIN, MCHC, GGT, CREAT, UREA, URIC_ACID, TSH, T3_TOTAL,
GLU_FASTING, GLU_PP, GLU_RANDOM, EAG.

A correct range outside a window is held, which is safe but shows no status: for example AST `0 - 31` (window from 33.34 U/L),
urea `< 30` (from 33.34), an after-meal glucose `< 200` (the window ends below 200).

## Windows from a cited upper limit
BILI_TOTAL, BUN, T4_TOTAL, FT4, VITD_25OH: `limit / sqrt(step)` to `limit x sqrt(step)`; with two limits, the part both allow.
Source: OpenStax nursing textbooks (CC BY-NC-SA 4.0), read from an unofficial text copy on GitHub (openstax.org is outside this
session's network). A person should check the numbers on openstax.org before release.

| Marker | Quoted | Book |
|---|---|---|
| BILI_TOTAL | 0.1 to 1.2 mg/dL; 0.3 to 1.0 mg/dL (they disagree) | Clinical Nursing Skills App. A; Pharmacology Table B2 |
| BUN | 6 to 24 mg/dL; 8 to 20 mg/dL (they disagree) | the same two |
| T4_TOTAL | 5 to 12 mcg/dL | Nutrition for Nurses Table 7.2 |
| FT4 | 0.9 to 2.4 ng/dL | the same |
| VITD_25OH | 30 to 60 ng/mL | Pharmacology, thyroid and parathyroid tests |

Still held by size even so: values in units too close to another (T4 nmol/L, FT4 pmol/L). BUN and vitamin D have small steps,
so a range far from the cited one (vitamin D `30 - 100`, or only `> 30`) is held.

## Hold list: size cannot decide
No High or Low from a range with no unit of its own, even when the range is the right one.

| Marker | Why |
|---|---|
| BILI_INDIRECT | no adult upper limit found in a source opened |
| FT3, VITB12 | units about 1.5 and 1.4 apart |
| VITD2_25OH, VITD3_25OH | units about 2.5 apart; the cited limit is for total vitamin D |
| URINE_GLUCOSE | no possible range |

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
- A range taken from a neighbouring row or column that happens to be in the same scale.
- A unit corrected by a person after extraction: bounds judged "ok" against the misread unit stay. Running the same check where
  status is read would close this.

## Tests
`fixtures/range-scale/` (generator `fixtures/generator/range-scale.mjs`), `packages/core/test/golden/STORY-108.range-scale.test.ts`
(red until the parser applies the rule), `packages/core/test/STORY-108.range-scale-data.test.ts`.
