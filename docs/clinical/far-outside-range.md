# A value far outside its printed range, without a mark

Clinical-data-specialist, 2 Jan 2027, for the reader (STORY-124). Answers finding L1 of the security review of 1 January.

**The rule.** A value that the reader would accept by itself waits for a person when it is **more than 5 times the printed high limit, or less than one fifth of the printed low limit**, and the report prints no High or Low mark beside it.

- Compare the printed numbers, as the limits and the value stand in the row (one unit). Exactly 5 times, or exactly one fifth, is accepted.
- One limit: only that side is checked. The value can't be outside on the other side.
- Low limit 0, negative or not printed: no check on the low side. High limit 0 or negative: every unmarked value above it waits.
- A mark that agrees with the numbers ("H" beside a high value): accepted as today. The laboratory confirms it.
- All other rules stay, and come first. The sourced possible limits (`possible-ranges.json`) still hold what they held.
- **The same for every test, without exceptions.** CRP, ferritin, TSH, liver enzymes and triglycerides are often far outside when somebody is ill. But a list of exceptions needs a source for each test, and the price of no exception is one tick by a person. The value is not lost and is not called wrong.
- Reason code: `far_outside_range`. Group: doubtful, with the words "Check every part of this row." It is not one of the "read clearly" reasons, also not under an unknown heading. No text may say that the result is dangerous or unlikely.

| Row, no mark | Result |
|---|---|
| Creatinine 9, 0.5 - 1.1 | waits (limit 5.5) |
| Creatinine 5.5, 0.5 - 1.1 | accepted |
| TSH 23.1, 0.27 - 4.2 | waits (limit 21) |
| TSH 0.05, 0.27 - 4.2 | waits (limit 0.054) |
| TSH 0.06, 0.27 - 4.2 | accepted |
| SGPT 180, < 35 | waits (limit 175) |
| SGPT 180 H, < 35 | accepted |
| Triglycerides 760, < 150 | waits (limit 750) |
| CRP 26, 0 - 5 | waits (limit 25) |
| HDL cholesterol 7, > 40 | waits (limit 8) |

**Where the 5 comes from.** It is a check for a number in the wrong place or with a lost point, not a medical limit, and no source gives it. I tried it with 31 common tests: each value of its range, 10 times too high and 10 times too low, with printed ranges from our made-up reports.

| Wait when outside by more than | 10 times too high still passes | 10 times too low still passes |
|---|---|---|
| no check (today) | 38% | 50% |
| 5 times | 7% | 14% |
| 4 times | 3% | 10% |
| 3 times | 2% | 8% |

5 removes most of it. With 3, an SGPT of 106 (under 35) or triglycerides of 451 (under 150) would already wait, for little more.

**What it can't catch.** An error that stays near the range: TSH 0.23 for 2.3, or a number twice too high. The security review found no way to misread a number in digital text, so this is a second net. How many rows wait in reports of very ill people is not measured.
