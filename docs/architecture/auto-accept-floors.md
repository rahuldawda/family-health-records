# Auto-accept floors (owner decision O1, 22 Dec 2026)

Owner decision O1: "Auto-accept is fine if the app is confident of what it has read. If there is doubt (accuracy floor), manual confirmation remains." This note sets the floors from the golden
run (DOCUMENT_PIPELINE 9.4 and 9.5), says how, and says what the evidence cannot show. Author: document-processing-engineer. Reviewers asked: security, clinical-data-specialist.

## 1. Result

| Source | Floor in `thresholds.json` | Why |
|---|---|---|
| `digital` (born-digital PDF text layer) | **0.99** | Admits a value only when every piece of evidence is at its best setting (section 4). 56 of 157 expected values on the golden set are auto-accepted (floor plus the dictionary holds of section 4a), none wrong. |
| `embedded-ocr` | null (nothing is auto-accepted) | No golden evidence; OD-006 and STORY-013 AC-3 also forbid it in code. |
| `ocr` (scans and photos) | null (nothing is auto-accepted) | Same. The v1 app reads digital PDFs only. |
| `autoAcceptMaxErrorRate` | 0.005 | A regression gate, not a measured claim: STORY-012 AC-6 fails if any value at or over the floor is wrong on the golden set (one wrong value among 56 would be 1.8 percent, over 0.005). |

Stated bound: on the golden set, 56 of 56 auto-accepted values are right in every field. The 95 percent Wilson lower bound for value-level precision is **0.9358** (93.6 percent). That is
below the 99.5 percent that DOCUMENT_PIPELINE 9.5 gives as an illustration (the section says it is "an illustration, not a measurement"). With zero errors the lower bound is n / (n + 3.84), so
99.5 percent needs about 764 error-free auto-accepted values; the golden set has 56. By the letter of 9.4 step 4 ("if no threshold reaches the floor, auto-accept stays off") this would stay off.
I did not apply that, because the owner decided (O1) that confident digital values are auto-accepted and that "the accuracy floor" is the doubt line, and because an auto-accepted value is drawn as
unverified and can be confirmed or rejected at any time. **That reading is a decision for the team lead and the owner** (see the report). The floor can only be raised from here; the same gate
(zero wrong on the golden set) applies to every later change.

## 2. Method (reproducible)

Script: `node packages/core/scripts/auto-accept-evidence.ts` (prints every number below as JSON). It reads only `fixtures/reports` (synthetic; the gitignored private folder is never read).

1. Run every digital fixture (`source_type = digital_pdf` with a PDF: 31 fixtures, 157 expected values) through the real parser, `extractValues`, with the text layer from PDF.js (the golden
   harness, `packages/core/test/golden/harness.ts`).
2. Match predicted to expected values with the harness's one matching rule (`matchValues`). A predicted value is **correct** only if every field is right: marker code, printed name, printed value,
   unit, printed range and flag. An extracted row with no expected counterpart is wrong. Page is compared separately.
3. Run once with the digital threshold set to 0, so that every gate in `route.ts` and `extract.ts` decides alone (marker found, unit recognised, plausible number, no qualifier such as
   "<0.5", no review reason). What comes back `auto_accepted` is the only population a floor could ever admit: **59 values** (with the dictionary holds of section 4a in force; 153 without them). The other 99 extracted rows are held or gated out whatever the floor.
4. Sweep: for each distinct confidence `t` in that population, count the values at or over `t`, how many are wrong, precision, and the Wilson 95 percent lower bound
   (`wilsonLower` in the harness, z = 1.96), and the share of the 157 expected values that would reach the charts.
5. Per field precision and recall over all pairs. Precision counts the extra row as wrong; recall is over the expected values.
6. Split by fixture (even and odd position in the sorted fixture list, never by page) and report the Wilson bound per half at the chosen floor.

## 3. Evidence

Per field, all 31 digital fixtures (158 rows extracted, 157 expected, 0 expected values missed, 1 extra row):

| Field | Right | Precision | Recall |
|---|---|---|---|
| marker_code | 157 | 99.4 % (157/158) | 100 % |
| raw_name | 157 | 99.4 % | 100 % |
| value_text | 157 | 99.4 % | 100 % |
| unit | 157 | 99.4 % | 100 % |
| ref_range_text | 157 | 99.4 % | 100 % |
| flag | 157 | 99.4 % | 100 % |
| page | 157 | 99.4 % | 100 % |

The one extra row is in `fx12-urine-ordinal-values-digital`: no marker found, confidence 0.2947. It is gated out (no marker) and never reaches a chart.

Sweep over the 59 values that pass every gate and every dictionary hold (a floor between two levels behaves as the next level up):

| Floor `t` | Auto-accepted | Wrong | Precision | Wilson 95 % lower | Share of 157 expected charted without review |
|---|---|---|---|---|---|
| up to 0.7977 | 59 | 0 | 100 % | 0.9389 | 37.6 % |
| above 0.7977, up to 0.8466 | 58 | 0 | 100 % | 0.9379 | 36.9 % |
| above 0.8466 (nothing exists between 0.9489 and 1.0 in the data; chosen 0.99) | **56** | **0** | **100 %** | **0.9358** | **35.7 %** |

By source type: the digital rows are the table above. For scans and photos (`fx19`, `fx20`, `fx21`, `fx27`, `fx34`) the golden harness has no text layer to read (OCR is slice 6), so there is
no precision figure and none is claimed; they stay at null.

Per half (floor 0.99): even fixtures 29 of 29 right, Wilson lower bound 0.8830; odd fixtures 27 of 27, 0.8754. Both halves were used while the parser was written, so this shows spread, not
held-out accuracy (limit 1 below).

Review workload at 0.99: 101 of 157 expected values (64.3 percent, 3.3 per document) go to review. By reason: 81 the entry lists unverified facts (hold d), 8 lookalike tier, 6 ambiguous label, 3 an
inequality sign, 3 right but with evidence weaker than the floor. The hold on unverified facts is by far the largest: it covers 21 of the 56 dictionary entries, among them triglycerides,
HDL and LDL, haemoglobin, WBC, platelets, creatinine, urea, TSH and HbA1c. Without the holds the figure was 143 of 157 (0.9738); the holds cost 87 values and, on this set, prevented no error.

## 4a. Values the dictionary holds back (clinical rule, accepted 22 Dec 2026)

A value is never auto-accepted, whatever its confidence, if any of these holds. The code reads the dictionary's own flags (`auto-accept-gate.ts`; no marker list in code), and routing refuses the value (`hold` on `routeValue`); the confidence is not changed.

| Hold | Rule | Golden values held |
|---|---|---|
| a. lookalike, review context, ambiguous label | entry `tier: lookalike`, or target of a top-level context rule with `review`, or an entry with an `ambiguous_label` rule (vitamin D, D2 or D3) | 8 and 6 |
| b. unit | unit missing or not in `accepted_units` (the existing `unit_recognised` gate, kept) | 0 |
| c. inequality | printed value starts with <, >, <=, >= | 3 |
| d. unverified facts | the entry's `unverified` list has an item other than `display_decimals: ...` | 81 |

Interpretation to confirm: every one of the 56 entries lists a `display_decimals` gap in `unverified` (how many decimals to draw), so read literally rule d would hold everything. I excluded that one item, because it concerns how a number is drawn and not what it says. Any other unverified fact holds the entry. Tests: `STORY-013.auto-accept-hold.test.ts`. Note that rule a's ambiguous-label hold applies to the entry (all vitamin D total rows), not to a single printed label, because the dictionary gives no machine-readable label list for the rule.

## 4. Why 0.99

`confidenceOf` (core `confidence.ts`) is the weakest evidence cap times a small factor from the mean of all caps. Every cap is 1 at its best setting, and the next best setting of any field
caps the score at 0.97 or less (flag unknown 0.97, range none 0.95, range unparsed 0.85, context-only name 0.9, misspelled name 0.8, missing unit 0.7, implausible 0.4, OCR sources 0.8 and 0.6).
So the score has a gap: nothing scores between 0.97 and 1. A floor anywhere in that gap means "every field's evidence is at its best". The lowest floor with zero wrong values on this data is
about 0.80 (everything the gates admit), but the data has no wrong value to rank against, so it cannot show that weaker evidence is safe, only that it was not wrong in 3 cases. The safety margin
is therefore taken from the model: 0.99 sits inside the gap, away from both neighbours (0.9696 below, 1.0 above), so a small change to the weights does not move a value across it. The cost is
3 values that go to review though right. Alternatives considered: 0.95 and 0.85 add no value on the golden set once the holds are in force (0.8466 adds 2; 0.7977 adds 1 more). Not enough to justify trusting evidence the golden set cannot check.

## 5. Limits

1. **Synthetic fixtures, 31 of them.** They were written by the clinical-data-specialist to exercise layouts, and the parser was built against them, so they are in-sample. Real labs will have layouts
   and failures the fixtures do not. `fx36` duplicates `fx01` and `fx25` and `fx26` are similar lipid reports, so the effective number of independent values is smaller than 56 and the Wilson bound
   flatters the result.
2. **Zero wrong values means no wrong value to learn a floor from.** The floor is a model-based margin (section 4), not a fitted cut between right and wrong.
3. **Digital only.** Nothing here applies to OCR. Scans, photos and embedded-OCR layers have floors of null and routing refuses them in code (STORY-013 AC-3).
4. **Correctness is read from the printed text** against the fixture's expected text. It does not prove the text layer matches what a person sees on the page (a PDF whose hidden text differs from
   its drawing); no fixture tests that.
5. **Recommended later check:** the same method over real reports kept locally (gitignored), reporting only aggregate counts (DOCUMENT_PIPELINE 9.4 step 9), before the family relies on
   auto-accepted values for more than looking at a trend. Raise the floor, or turn the switch off, if one wrong value is found.
6. The 99.5 percent illustration of 9.5 is not met (section 1).

## 6. The switch, and how to turn it off

The device decides with `thresholds.json` (`routeValue`). The server has its own switch, `app.settings.auto_accept_enabled` (S5-A10, migration `20261222050000`): off by default, and while it is off the
insert policy refuses every `auto_accepted` row. Migration `20261222080000_slice5_auto_accept_on.sql` turns it on, as a one-row data update. A migration is the right home here: it is reviewed in
the PR, it is the same in CI, local and production, and the pgTAP tests prove the policy both ways. The cost is that every environment, including a fresh local database, starts with it on. If the team
lead prefers the first switch-on to be a deliberate production act, drop the migration and run `update app.settings set auto_accept_enabled = true;` as the service role instead (the floors in
`thresholds.json` still ship, and the server refuses their values until the switch is on).

To turn auto-accept off in production without a deploy: the service role runs `update app.settings set auto_accept_enabled = false;`. Values already stored as `auto_accepted` stay, drawn as
unverified; a person can confirm or reject each.

## 7. What changed in code, and the protected tests

- `packages/core/src/extraction/thresholds.json`: floors above. No code constant.
- Three core assertions pinned the null file and one pgTAP assertion pinned "off by default". They are protected, so they are not edited here; amendment scripts
  `docs/testing/s5-protected-amendments/amend-o1-auto-accept-thresholds.mjs` (two core test files, six edits) and `amend-o1-auto-accept-switch-on.mjs` (one pgTAP file, one edit) carry the change
  for the qa-lead and the team lead to apply. Until they are applied, these fail on this branch: three in the routing test, one golden calibration test, one pgTAP group, and nothing else does.
- Holds: `packages/core/src/extraction/auto-accept-gate.ts`, wired in `extract.ts` (`hold` field) and `route.ts` (`hold` input).
- A fourth protected assertion changes: the routing test that expects an ordinary WBC count to be auto-accepted (WBC lists unverified facts), in the same amendment script.
- New tests: `packages/core/test/STORY-013.auto-accept-floor.test.ts`, `packages/core/test/STORY-013.auto-accept-hold.test.ts` and `packages/core/test/golden/STORY-013.auto-accept-floor.test.ts`.
- The pgTAP file for the edit guard backend (not protected) now starts its off-state block by turning the switch off.
