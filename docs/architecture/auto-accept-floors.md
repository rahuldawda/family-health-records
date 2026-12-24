# Auto-accept floors (owner decision O1, 22 Dec 2026)

Owner decision O1: "Auto-accept is fine if the app is confident of what it has read. If there is doubt (accuracy floor), manual confirmation remains." This note sets the floors from the golden
run (DOCUMENT_PIPELINE 9.4 and 9.5), says how, and says what the evidence cannot show. Author: document-processing-engineer. Reviewers asked: security, clinical-data-specialist.

## 1. Result

| Source | Floor in `thresholds.json` | Why |
|---|---|---|
| `digital` (born-digital PDF text layer) | **0.99** | Admits a value only when every piece of evidence is at its best setting (section 4). 124 of 157 expected values on the golden set are auto-accepted (floor plus the dictionary holds of section 4a), none wrong. |
| `embedded-ocr` | null (nothing is auto-accepted) | No golden evidence; OD-006 and STORY-013 AC-3 also forbid it in code. |
| `ocr` (scans and photos) | null (nothing is auto-accepted) | Same. The v1 app reads digital PDFs only. |
| `autoAcceptMaxErrorRate` | 0.005 | A regression gate, not a measured claim: STORY-012 AC-6 fails if any value at or over the floor is wrong on the golden set (one wrong value among 124 would be 0.8 percent, over 0.005). |

**Measured again on 23 Dec 2026** (`node packages/core/scripts/auto-accept-evidence.ts`): two fixtures were added since the tables below were made, and a ratio or pH now always waits for a person
(`docs/clinical/unitless-markers.md`; it holds two urine pH values). Now 33 fixtures and 160 expected values: **125 auto-accepted at 0.99, 0 wrong**, Wilson lower bound 0.9702. The floor stays 0.99.
The numbers below (31 fixtures, 157 values, 124 accepted) are from the first measurement.

Stated bound: on the golden set, 124 of 124 auto-accepted values are right in every field. The 95 percent Wilson lower bound for value-level precision is **0.9700** (97.0 percent). That is
below the 99.5 percent that DOCUMENT_PIPELINE 9.5 gives as an illustration (the section says it is "an illustration, not a measurement"). With zero errors the lower bound is n / (n + 3.84), so
99.5 percent needs about 764 error-free auto-accepted values; the golden set has 124. By the letter of 9.4 step 4 ("if no threshold reaches the floor, auto-accept stays off") this would stay off.
I did not apply that, because the owner decided (O1) that confident digital values are auto-accepted and that "the accuracy floor" is the doubt line, and because an auto-accepted value is drawn as
unverified and can be confirmed or rejected at any time. **That reading is a decision for the team lead and the owner** (see the report). The floor can only be raised from here; the same gate
(zero wrong on the golden set) applies to every later change.

### What the apps accept (the app path, qa-lead, 24 Dec 2026)

The counts above come from `extractValues`. The apps read a report with `readLayouts`, which adds the whole-file rules (patient, date and page certainty), and accept less. With the switch forced on,
over the same 160 expected values: **web 107, Android 102, none wrong**. **The owner's floor of 120 of 160 (OD-027, OD-036) stands, is not met on the app path, and blocks switching auto-accept on.**

`STORY-117.auto-accept-app-path.test.ts` (`packages/core/test/golden/` for the web, `apps/mobile/test/` for Android) fails on any wrong value and when a count falls below 107 or 102. **It only guards
against a fall**: a green run does not mean the floor is met. The floor itself is release gate G28 (`docs/testing/RELEASE_GATES.md`), run with `FHR_AUTO_ACCEPT_GATE=1`; it fails today.

## 2. Method (reproducible)

Script: `node packages/core/scripts/auto-accept-evidence.ts` (prints every number below as JSON). It reads only `fixtures/reports` (synthetic; the gitignored private folder is never read).

1. Run every digital fixture (`source_type = digital_pdf` with a PDF: 31 fixtures, 157 expected values) through the real parser, `extractValues`, with the text layer from PDF.js (the golden
   harness, `packages/core/test/golden/harness.ts`).
2. Match predicted to expected values with the harness's one matching rule (`matchValues`). A predicted value is **correct** only if every field is right: marker code, printed name, printed value,
   unit, printed range and flag. An extracted row with no expected counterpart is wrong. Page is compared separately.
3. Run once with the digital threshold set to 0, so that every gate in `route.ts` and `extract.ts` decides alone (marker found, unit recognised, plausible number, no qualifier such as
   "<0.5", no review reason). What comes back `auto_accepted` is the only population a floor could ever admit: **131 values** (with the dictionary holds of section 4a in force; 153 without them). The other 27 extracted rows are held or gated out whatever the floor.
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

Sweep over the 131 values that pass every gate and every dictionary hold (a floor between two levels behaves as the next level up):

| Floor `t` | Auto-accepted | Wrong | Precision | Wilson 95 % lower | Share of 157 expected charted without review |
|---|---|---|---|---|---|
| up to 0.7977 | 131 | 0 | 100 % | 0.9715 | 83.4 % |
| above 0.7977, up to 0.8466 | 127 | 0 | 100 % | 0.9706 | 80.9 % |
| above 0.8466, up to 0.9489 | 125 | 0 | 100 % | 0.9702 | 79.6 % |
| above 0.9696, up to 1.0 (chosen 0.99) | **124** | **0** | **100 %** | **0.9700** | **79.0 %** |

By source type: the digital rows are the table above. For scans and photos (`fx19`, `fx20`, `fx21`, `fx27`, `fx34`) the golden harness has no text layer to read (OCR is slice 6), so there is
no precision figure and none is claimed; they stay at null.

Per half (floor 0.99): even fixtures 67 of 67 right, Wilson lower bound 0.9458; odd fixtures 57 of 57, 0.9369. Both halves were used while the parser was written, so this shows spread, not
held-out accuracy (limit 1 below).

Review workload at 0.99: 33 of 157 expected values (21.0 percent, about 1.1 per document) go to review. By reason: 8 lookalike tier, 7 whole-entry holds (urea, total T3, urine protein),
6 ambiguous label, 3 an inequality sign, 1 an unverified label, 1 an unverified unit, 7 right but with evidence weaker than the floor. Without any hold the figure was 143 of 157; the holds cost 19
values and, on this set, prevented no error (the golden set has no wrong value to prevent).

## 4a. Values the dictionary holds back (clinical rule, hold d narrowed 22 Dec 2026)

A value is never auto-accepted, whatever its confidence, if any of these holds. Code: `packages/core/src/extraction/auto-accept-gate.ts` (no medical threshold in it); `routeValue` refuses a value with a `hold`; the confidence is not changed. Classification: `docs/clinical/auto-accept-hold-d.md`.

| Hold | Rule | Golden values held |
|---|---|---|
| a. lookalike, review context, ambiguous label | entry `tier: lookalike`, or target of a top-level context rule with `review`, or an entry with an `ambiguous_label` rule (vitamin D, D2 or D3); a match the matcher flagged for review; a fuzzy suggestion (the matcher gives it no marker code at all, so it cannot be accepted, and the gate holds it a second time) | 8 and 6 |
| b. unit | unit missing or not in `accepted_units` (the existing `unit_recognised` gate, kept) | 0 |
| c. inequality | printed value starts with <, >, <=, >= | 3 |
| d. an unverified fact used by the row | label: TGL (TG), Good Cholesterol (HDL_C), Bad Cholesterol (LDL_C), TLC (WBC), Polymorphs and DLC-N (NEUT_PCT); unit: any converted unit of URIC_ACID and FT3, mIU/mL of TSH; glucose PP with a label timing other than 2 hours; whole entry: UREA, T3_TOTAL, URINE_PROTEIN. Frequency and usage claims do not hold. | 1 label, 1 unit, 7 whole-entry |

The gate gets the printed label and unit text of the row (`raw_name`, `unit_original`), compared lower-case with spaces and punctuation removed. If a caller does not give a label, the gate holds the whole entry for TG, HDL_C, LDL_C, WBC and NEUT_PCT (tested). The label and unit table is plain data in the gate; clinical offered to add `unverified_labels` and `unverified_units` to the dictionary so the table can come from the data (not done). Tests: `STORY-013.auto-accept-hold.test.ts`. The ambiguous-label hold applies to the whole entry (vitamin D total rows), because the dictionary has no machine-readable label list for that rule.

## 4. Why 0.99

`confidenceOf` (core `confidence.ts`) is the weakest evidence cap times a small factor from the mean of all caps. Every cap is 1 at its best setting, and the next best setting of any field
caps the score at 0.97 or less (flag unknown 0.97, range none 0.95, range unparsed 0.85, context-only name 0.9, misspelled name 0.8, missing unit 0.7, implausible 0.4, OCR sources 0.8 and 0.6).
So the score has a gap: nothing scores between 0.97 and 1. A floor anywhere in that gap means "every field's evidence is at its best". The lowest floor with zero wrong values on this data is
about 0.80 (everything the gates admit), but the data has no wrong value to rank against, so it cannot show that weaker evidence is safe, only that it was not wrong in 7 cases. The safety margin
is therefore taken from the model: 0.99 sits inside the gap, away from both neighbours (0.9696 below, 1.0 above), so a small change to the weights does not move a value across it. The cost is
7 values that go to review though right. Alternatives considered: 0.95 and 0.85 each add 1 value (125 of the 131 eligible), 0.80 adds 2 more (127), and 0.79 the last 4. Not enough to justify trusting evidence the golden set cannot check.

## 5. Limits

1. **Synthetic fixtures, 31 of them.** They were written by the clinical-data-specialist to exercise layouts, and the parser was built against them, so they are in-sample. Real labs will have layouts
   and failures the fixtures do not. `fx36` duplicates `fx01` and `fx25` and `fx26` are similar lipid reports, so the effective number of independent values is smaller than 124 and the Wilson bound
   flatters the result.
2. **Zero wrong values means no wrong value to learn a floor from.** The floor is a model-based margin (section 4), not a fitted cut between right and wrong.
3. **Digital only.** Nothing here applies to OCR. Scans, photos and embedded-OCR layers have floors of null and routing refuses them in code (STORY-013 AC-3).
4. **Correctness is read from the printed text** against the fixture's expected text. It does not prove the text layer matches what a person sees on the page (a PDF whose hidden text differs from
   its drawing); no fixture tests that.
5. **Recommended later check:** the same method over real reports kept locally (gitignored), reporting only aggregate counts (DOCUMENT_PIPELINE 9.4 step 9), before the family relies on
   auto-accepted values for more than looking at a trend. Raise the floor, or turn the switch off, if one wrong value is found.
6. The 99.5 percent illustration of 9.5 is not met (section 1).

## 6. The switch, and how to turn it off

The device decides with `thresholds.json` (`routeValue`), and since OD-036 its switch `autoAcceptOn` is **on**: the apps propose, the server decides. **The server switch is the one real switch**, so turning auto-accept on or off needs no new APK or web deploy. The server has its own switch, `app.settings.auto_accept_enabled` (S5-A10, migration `20261222050000`), and **it is off**. Migration
`20261222080000_slice5_auto_accept_on.sql` adds the server's gate and floor checks but no longer turns the switch on: merging a migration applies it to the hosted project, and security (review of
PR #125, C1) found open ways for a wrong value to be accepted without a person. While it is off, a signed-in client's `auto_accepted` insert is stored as `pending` (reason `switch_off`).

Before it goes on, all of these must be true:

1. The security findings H-A, H-B and M-A to M-D of the S5-A12 review are fixed.
2. The owner has decided to turn it on.
3. The owner has checked it on real reports, kept locally.
4. The variants of H-A, H-B, M-A and M-B below are closed too. **Condition 1 is not met while any of them is open**: the reported cases are closed, these close ones are not. They are stated as
   the security re-review wrote them (`feat/s5-a12-save-values` @437fbfc6, 23 Dec 2026; line numbers are of that commit). Fixes are on `feat/s5-a12-hold-variants` (tests `STORY-108.hold-variants`);
   they count as closed when security has re-tested them. No heading ends a specimen hold: see the H-A row in `S5-A12-plan.md`.

   **Variants still accepted with the switch forced on (synthetic data).** All in `packages/core/src/extraction/`. With the switch off they wait for a person.

   **H-A, High if switched on.** A urine sodium of 140 is stored as blood sodium when:
   1. page 2 begins with a running header on the panel list ("LABORATORY REPORT", "Biochemistry"), and the sample was named on page 1 only;
   2. "Sample Type: Urine" is inside a line longer than 60 characters, or in the patient block;
   3. "Specimen: Urine" is printed below the table;
   4. the heading ends in a full stop ("Urine biochemistry.").

   Fix (`parse.ts:323-329`): look for a sample label plus a specimen word anywhere in a line of any length, above or below the table; let only a new sample line that names blood clear `state.sample`, never a header.

   **H-B, High if switched on.** A name's first half more than 2 text heights above ("LDL" 21 or 24 points over "Cholesterol") gives total cholesterol. So does "Cholesterol," with "HDL" and a method note in cells on the next line.
   Fix (`parse.ts:269`, `neighbour`): allow about 3 text heights, and count any text in the name column of the next line, also when other cells follow.

   **M-A, Medium if switched on.** A second patient labelled "Name:", "Pt. Name:" or only with a title is not noticed. A longer name that begins with the first one counts as the same person.
   Fix (`metadata.ts:170`, `patientNames`): add these labels; hold the file when two names are not equal after normalising.

   **M-B, Medium if switched on.** Under "PREVIOUS RESULTS" a sub-heading such as "ELECTROLYTES" ends the hold (`parse.ts:329`). "LAST VISIT RESULTS" is not on the list.
   Fix: a panel heading must not end a "previous" or "control" hold; add the wording.

It is then turned on by a new migration holding `update app.settings set auto_accept_enabled = true;`, reviewed in its own PR. The pgTAP tests prove the gate with the switch both ways; the "on"
cases turn it on inside the test.

To turn auto-accept off in production without a deploy: the service role runs `update app.settings set auto_accept_enabled = false;`. Values already stored as `auto_accepted` stay, drawn as
unverified; a person can confirm or reject each.

## 7. What changed in code, and the protected tests

- `packages/core/src/extraction/thresholds.json`: floors above. No code constant.
- Three core assertions pinned the null file and one pgTAP assertion pinned "off by default". They are protected, so they are not edited here; amendment scripts
  `docs/testing/s5-protected-amendments/amend-o1-auto-accept-thresholds.mjs` (two core test files, five edits) and `amend-o1-auto-accept-switch-on.mjs` (one pgTAP file, one edit) carry the change
  for the qa-lead and the team lead to apply. Until they are applied, these fail on this branch: two in the routing test, one golden calibration test, one pgTAP group, and nothing else does.
- The switch staying off (section 6) needs `amend-a120-switch-off-stored.mjs` (two protected pgTAP files), which also waits for the qa-lead and the team lead.
- Holds: `packages/core/src/extraction/auto-accept-gate.ts`, wired in `extract.ts` (`hold` field) and `route.ts` (`hold` input).
- Security review of PR #120: with no source named (or an unknown one) `extractValues` now reads the strictest source, `ocr`, never auto-accepted; a caller that read a digital text layer says `{ source: 'digital' }`. `hold` is a required input of `routeValue`. Five protected test lines name the source or `hold` and are changed by `amend-o1-source-and-hold-required.mjs`.
- Embedded OCR layers (security Low): see section 8. `text-source.ts` fails closed. `amend-o1-pages-report-images.mjs` (two protected test helpers, one edit each: `images: []` on the pages they build) carries the test data.
- New tests: `packages/core/test/STORY-013.auto-accept-floor.test.ts`, `packages/core/test/STORY-013.auto-accept-hold.test.ts` and `packages/core/test/golden/STORY-013.auto-accept-floor.test.ts`.
- The pgTAP file for the edit guard backend (not protected) now starts its off-state block by turning the switch off.

## 8. Adapter contract: when a page may count as born-digital

`extractValues` and `parseDocument` take `source: 'digital'` from the caller, and `text-source.ts` then decides per page. A page stays `digital` only if ALL hold; otherwise it is `embedded-ocr`, which is never auto-accepted (floor null):

1. The page REPORTS `images`: an array of `{ x, y, w, h }` (points, origin top-left, as the text items), one per image painted on the page. An empty array means "I looked and there are none". An absent or non-array `images` means the adapter does not look, and the page is `embedded-ocr`. This fails closed: a scanner PDF cannot pass as digital by an adapter that says nothing.
2. The images together (their true union) cover less than 80 percent of the page, no text is drawn invisibly, and no value row lies on an image. The 80 percent is a named constant in `text-source.ts`, not an accuracy threshold; a lower value is stricter.
3. The caller passes `metadata: { producer, creator }` from the document information, and neither names a scanner or OCR tool (OCR, scan, Tesseract, ABBYY, FineReader, CamScanner, Genius, Office Lens, NAPS2, PaperPort, Readiris, OmniPage, VueScan, and printer or scanner makers). A missing metadata field is not a signal either way; the images check is the one that fails closed.

So auto-accept turns on per adapter: it starts working for an adapter on the day that adapter fills in `images` (and `metadata`). Until then every value from it waits for review. Nothing in this repository builds the adapters. Test-only adapters: the PDF.js golden harness reports `images: []` for the synthetic digital fixtures (none paints an image) after the amendment above; synthetic pages in tests say it too. Tests: `STORY-013.embedded-ocr-layer.test.ts`. The server's `text_source` check accepts `embedded_ocr` (migration 20261222080000), and its gate downgrades a value on such a page (`no_text_layer`) or with a confidence under the digital floor (`low_confidence`). Since S5-A12 the client writes `embedded_ocr` for a page it judges a scan; the guard against an OCR layer is still decided on the device.

S5-A12 (23 Dec 2026): web and Android now report `images` and `invisibleText` through `pdf/graphics.ts` `pageImages`, and `metadata` from the picked file. The area rule is the union of the images, and a value row on an image holds its page (docs/architecture/S5-A12-plan.md, section 4).
