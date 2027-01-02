# Marker dictionary v0: notes

File: `packages/core/src/markers/dictionary-v0.json` (moved from `docs/clinical/` in slice 1). Written 2026-12-19 by the clinical-data-specialist. It held 40 core
markers and 16 look-alike guard entries (56 total); since 1 Jan 2027 it holds 312 entries, 299 of them core ("STORY-123" at the end).

The dictionary has **no reference ranges**. They come from the report itself. The app never interprets results.
"Plausibility" hints in a few context rules only separate look-alikes (for example free T3 from total T3);
they are never shown to users.

## Schema (per entry)

| Field | Meaning |
|---|---|
| `code`, `name`, `tier` | Stable code, canonical name, `core` or `lookalike`. |
| `panels`, `specimen` | Typical panel headers and specimen (serum, plasma, whole blood, urine). |
| `loinc[]` | `{code, long_name, note, src}`. Several codes when method or specimen differ. `long_name` is LOINC's LONG_COMMON_NAME. |
| `canonical_unit` | mg/dL for conventional chemistry. Counts use /uL, vitamins and hormones use the unit common on Indian reports. |
| `accepted_units[]` | `{unit, factor_to_canonical, derivation, src, precision_note?}`. canonical = reported x factor. HbA1c mmol/mol uses `formula` (affine, no factor). |
| `display_decimals?`, `display_decimals_src?` | Optional (21 Dec 2026, S5-B6): decimals to show in the display unit (the canonical unit). Only where a published source states the precision; otherwise absent and the display uses the decimals the report printed. Rule in `conventions.display_decimals`. v0 sets it for HbA1c (%) only, 1 decimal; every other entry lists the gap in `unverified`. |
| `value_type` | `numeric`, `ordinal` (`ordinal_values`, `ordinal_normalisation`) or `text` (urine pus cells, with `range_parsing`). |
| `synonyms`, `abbreviations`, `misspellings` | Matching vocabulary (see provenance below). |
| `context_rules[]` | Typed rules: `require_any_token`, `forbid_any_token`, `boost_by_panel_header`, `disambiguate_by_unit`, `method_select_loinc`, `ambiguous_label`, `default_for_bare_label`, `note`. Types are defined in `conventions.context_rule_types`. |
| `negative_patterns[]` | Case-insensitive regexes written with a `(?i)` prefix (strip it for JavaScript, which has no inline flags). A match means the label must NOT map to this marker. |
| `sources[]` | IDs into the top-level `sources` registry (URL, title, access date 2026-12-19). `AUTHORED` means "written from specialist knowledge, not yet validated". |
| `unverified[]` | Facts in this entry that no source backs. |

Top-level `context_rules[]` (added 20 Dec 2026, S5-A1): `{id, names, section_any?, specimen_any?, target, review?, sources, description}`. They decide
bare labels that two markers print (see "Colliding names" below). Shape and semantics: `conventions.context_rules_toplevel`.

Matching order is in `conventions.matching_order`. Fuzzy matches are suggestions only, never auto-accepted.

## How facts were verified

- **LOINC codes and long names:** looked up on the HL7 terminology server (`tx.fhir.org`, LOINC v2.83), because
  `loinc.org` returned HTTP 403 to the fetch tool. Every code in the file resolved and is active in that
  release. A human should still spot-check a handful on https://loinc.org/{code}/.
- **Conversion factors:** from the lab tables listed in `sources` (Labcorp, CDC NHANES, NGSP), plus pure unit
  identities (g/dL to g/L, 1 lakh = 100,000, 1 IU = 1 U). Several tables were seen only in search-result
  summaries, not the full page (PMC_SI, MAYO_SI, CT_PROTOCOL, CDC_VITD, ACUTE_UREA). They are marked as such in `sources`.
- **Synonyms:** SGPT/GPT and SGOT/GOT/AST aliases and PCV for hematocrit are cited (Wikipedia). LOINC short
  names (for example "ALT SerPl-cCnc") were seen on the terminology server. All other synonyms,
  abbreviations and misspellings are **authored** (`AUTHORED`) and unverified against real Indian reports.
  They need validation in slice 1 against `private-fixtures/` and the golden tests. Misspellings are
  plausible OCR and typing errors, not observed ones.

## Source disagreements and rounding differences (recorded, not resolved)

1. **Total 25-OH vitamin D LOINC.** LOINC defines 1989-3 as 25-hydroxyvitamin D3 only. The total (D2+D3) code is
   62292-8, and 35365-6 ("Vitamin D+Metabolites") is also used. Labs may report the total assay under 1989-3.
   The dictionary lists 62292-8 first and records 1989-3 with a warning.
2. **Cholesterol factor.** Labcorp 0.0259 mmol/L per mg/dL (gives x38.61), clinical-trial table 0.02586 (x38.67). Used 38.67.
3. **Triglyceride factor.** Labcorp and PMC table 0.0113 (x88.5). Some references use 0.01129 (x88.57), which was not
   verified. Used 88.5.
4. **Uric acid.** Labcorp 0.059 mmol/L per mg/dL (x16.95), only 2 significant digits. The molar-mass value (x16.81, 59.48 umol/L) was
   not found in a source. Used the Labcorp-derived value. The error can reach about 0.8%.
5. **Free T4.** Mayo 12.87 and Labcorp 12.9 pmol/L per ng/dL. Used 12.87 first. **Free T3.** Mayo 1.54 and another table 1.5362. Used 1.54 (Mayo).
   Free T3 is not in the Labcorp table.
6. **Total T3.** Labcorp 0.0154 nmol/L per ng/dL (x64.94). The unrounded 0.01536 gives x65.1.
7. **Urea molar factor.** The mmol/L to mg/dL factor of 6.0 comes from BUN x 2.14 and BUN = mmol/L x 2.8, so 5.99. The molar-mass value 6.006 was not checked.
8. **Vitamin D 25-OH.** CDC gives 2.4959 ng/mL to nmol/L for total and D3, but 2.4233 for D2. The factors differ, so D2 is a separate entry.
9. **HbA1c.** Labcorp lists "glycohemoglobin" with SI as a fraction (x0.01). Indian reports use NGSP %. The IFCC mmol/mol conversion
   is affine. The inverse equation is a rearrangement, not printed on the NGSP page.

## Ambiguities on Indian reports (need owner or clinical confirmation)

- **D1: "Vitamin D3" and "25 OH Vitamin D3" labels** are very often the *total* 25-OH assay. Rule in the file:
  map to `VITD_25OH` with a review flag unless the report prints a separate D2 row. Needs confirmation.
- **Bare "Glucose" / "Blood Sugar"** carries no timing. Mapped to `GLU_RANDOM` with review, never silently to fasting.
- **"Protein" and "Glucose" in urine routine** versus serum rows: decided by panel header and specimen, never the label alone.
- **Urea vs BUN:** kept separate (BUN is about 0.47 x urea). Which one Indian reports print is assumed, not verified.
- **Differential counts:** percent vs absolute is decided by unit and label cues (`NEUT_ABS` and `LYMPH_ABS` guard entries).
- **"WBC" in urine microscopy vs CBC:** header or /HPF unit decides.

## Unverified facts (summary)

- All misspellings, and synonyms not named in the "How facts were verified" section.
- Frequency of units such as "lakhs/cumm", "gm%", "mIU/mL" on real reports.
- The uric acid and urea molar-mass-based factors (see above).
- `loinc.org` pages themselves (403 to the tool). HL7 terminology server used instead.
- Several factor tables were read from search summaries, not full pages (marked in `sources`).
- `ukat/L` enzyme factor is derived from the unit definition, not a published table.

## Guard (look-alike) entries

`VITD2_25OH`, `VITD3_25OH`, `NON_HDL_C`, `CHOL_HDL_RATIO`, `GLU_RANDOM`, `EAG`, `BUN`, `ESR`, `GGT`,
`BILI_INDIRECT`, `GLOBULIN`, `AG_RATIO`, `NEUT_ABS`, `LYMPH_ABS`, `MCH`, `MCHC`. The brief named VITD2_25OH, VITD3_25OH, NON_HDL_C, GLU_RANDOM, BUN, CHOL_HDL_RATIO, ESR and GGT. The rest were added because real reports print them next to core rows: MCH ("Mean
Corpuscular Hemoglobin") contains "Hemoglobin", indirect bilirubin contains "direct", and `EAG` sits beside HbA1c.

## Codes

All 40 core codes match the brief. None were changed.

## S5-A1 changes (20 Dec 2026, clinical-data-specialist)

### VITB12 negative pattern
`(?i)vitamin\s*b\s*1\b(?!\d)` matched the entry's own misspelling "Vitamin B 1 2" (`b 1` then a word boundary). Now
`(?i)vitamin\s*b\s*1(?![\s-]*\d)`: a "1" followed by more digits, even after spaces or hyphens, is B12. "Vitamin B1" and "Vitamin B 1" (thiamine) are still excluded.
No medical fact changed. Checked against all VITB12 names by STORY-016.dictionary-schema.

### Colliding names
Nine printed names belong to two markers. Six are decided by the new `context_rules`, three by unit (STORY-016 AC-6 pins this list).

| Name(s) | Markers | Decided by |
|---|---|---|
| glucose, sugar, glucoes | GLU_RANDOM, URINE_GLUCOSE | `ctx-urine-glucose`, `ctx-fasting-glucose`, `ctx-random-glucose` (section or specimen) |
| albumin, alb, albumln | ALBUMIN, URINE_PROTEIN | `ctx-serum-albumin`, `ctx-urine-protein` |
| neut, lym | NEUT_PCT / NEUT_ABS, LYMPH_PCT / LYMPH_ABS | unit: the PCT entry accepts only %, percent; the ABS entry only count units |
| wbc | WBC, URINE_PUS_CELLS | unit: /HPF family versus /uL, /cumm family |

"Protein" and "Proteins" are printed only by URINE_PROTEIN but are decided by `ctx-urine-protein` and `ctx-serum-protein`, because serum total protein is the other reading.

### Sources of the new rules
Each rule cites `LOINC_TX` and `AUTHORED`. LOINC_TX backs the specimen split: the target entries' own LOINC codes (checked 2026-12-19 on tx.fhir.org, LOINC v2.83,
as above) name urine versus serum or plasma. Section phrases are the target entries' own panels, names and `boost_by_panel_header` headers, which are `AUTHORED`.
Not re-verified on 20 Dec 2026: tx.fhir.org was blocked from this session's network, so no live lookup was possible. "Chemical Examination" (a header boost of the urine
entries) is left out of the urine rules because it is not specific to urine. "LFT" is not a trigger for albumin because the ALBUMIN entry does not list it.
D1 (vitamin D3 labels) is unchanged and keeps its review flag.

### Unit rules and token rules (S5-A2, 20 Dec 2026)
- PLT: `plt-lakh` listed only `lakhs/cumm`, so a platelet count printed in /cumm (factor 1, for example "1,20,000 /cumm") was outside the rule. Units are now `lakhs/cumm`, `/cumm`, `/uL`. No new factor: `/cumm` and `/uL` were already accepted with factor 1 (1 cumm = 1 mm3 = 1 uL, `UNIT_IDENTITY`, accessed 2026-12-19). Grouped digits such as "1,20,000" are a value-parsing matter for the parser, not the dictionary.
- A unit in `disambiguate_by_unit` stands for every accepted unit of the entry with the same factor (or formula), so only one spelling per conversion is listed.
- `require_any_token` documents the cue a label usually carries. It is not enforced on names the dictionary prints: 49 printed names (for example "Fee T3", "TCHOL", "HDLC") lack their entry's token.

### Printed-label variants added (S5-A2, 20 Dec 2026)
Six synonyms for labels seen on synthetic fixtures, each a qualified form of a name the entry already prints (a leading "S." for serum, a parenthetical qualifier, dots between letters): "Hematocrit (PCV)" (HCT), "S. Bilirubin (Direct)" (BILI_DIRECT), "S. Protein, Total" (PROTEIN_TOTAL), "V.L.D.L." (VLDL_C), "Glucose - Post Prandial (2 hr)" (GLU_PP), "25-Hydroxy Vitamin D (Total, serum)" (VITD_25OH). AUTHORED: no external source, not validated on real reports. A general normalisation (strip "S." and parenthetical qualifiers, remove dots) would need matching.ts and is left to the builder.
PLT: `10^3/uL` added to `plt-lakh`. Its factor 1000 is already in the entry (UNIT_IDENTITY: 10^3 per uL = 1000 per uL; 10^9/L = 10^3/uL, accessed 2026-12-19). x10^3/uL, thou/uL, K/uL, x10^9/L, 10^9/L are the same factor and stand for it. UNVERIFIED: that "thou/uL" and "K/uL" are printed on Indian reports.

## STORY-123: the tests of a usual check-up (1 Jan 2027, clinical-data-specialist)

56 entries became 312 (299 `core`, 13 `lookalike`), because a check-up prints 80 to 120 tests. No old entry changed its code, unit or factor; old entries only gained spellings, units and negative patterns.
`STORY-123.dictionary-growth` holds the old dictionary's answers for its 741 names, each with 10 units and in 8 places (`test/helpers/STORY-123.old-names.json`), and checks that they stay the same.

### New in the format
- `unit: "text result"` with `unitless: true`: 32 tests whose result is words (HBsAg, urine colour, blood group). A value entry needs a stored unit, so this is its word; it is never printed on a report and is not meant to be shown.
- `text_values`: words such a test prints. **Nothing reads this field yet.** `ordinal_values` holds only the single words the parser can read safely; "Pale Yellow" and "Non Reactive" need parser work.
- `loinc: []` is allowed when `unverified` has a line starting "loinc:".

### Sources
- **LOINC:** every new code was looked up by its exact code in a file that was opened: NLM's VSAC package (`LOINC_VSAC`), an HL7 Switzerland package (`LOINC_CH`), or mimic-code's mapping (`LOINC_MIMIC`, only 2532-0, which it calls discouraged). loinc.org and tx.fhir.org were not reachable, so whether a code is still active in the newest release was **not** checked.
- **No code found (12):** NLR, MENTZER, RDWI, GREEN_KING, GLYC_ALBUMIN, ACTIVE_B12, FAI, CLOTTING_TIME, EL_CAESIUM, EL_URANIUM, URINE_BILE_SALTS, URINE_OTHERS.
- **Units:** only unit identities (mg/L and mg/dL, /uL and 10^3/uL, 1 IU = 1 U) have a factor. 13 new tests accept units with different factors. No molar or other substance-specific factor was added: a value in such a unit is not converted and waits. Left out for lack of a source: D-dimer in ug/mL FEU against ng/mL, ionised calcium in mg/dL, Lp(a) mg/dL against nmol/L (two entries, `LPA` and `LPA_MOLAR`).
- **Spellings:** authored, from the names laboratories commonly use. Spelling slips of a single laboratory are not listed: a name with a wrong letter is suggested and a person confirms it.

### Names that two tests print
57 names (9 before). They are decided in two ways, and without the cue the name is not matched:
- **By section:** "Bilirubin" (serum or urine), next to the older "Glucose" and "Albumin". New rules: `ctx-serum-bilirubin`, `ctx-urine-bilirubin`, `ctx-urine-others`, `ctx-urine-volume`, `ctx-urine-occult-blood`, `ctx-stool-occult-blood`.
- **By unit:** differential counts (% or a count), RDW and PDW (% or fL), reticulocytes, nucleated red cells, immature granulocytes, "Red blood cells" (blood or /HPF), CK-MB (U/L or ng/mL), Lp(a), free PSA (ng/mL or %), "PCT" (platelets % or procalcitonin ng/mL), D-dimer. For each of these the two tests share no unit at all.

### Possible ranges
94 of the 256 new tests have one (24 are percentages, 0 to 100; the rest are OHDSI rows for the same LOINC code and unit). The other 162 are in `needsDoctor` of `possible-ranges.json`: recognised, typed in and charted, but never accepted without a person.
47 of the 162 have no unit (ratios and results in words) and would wait anyway. The other 115 include these that check-ups print often: LDH, FSH, LH, PTH, IgE, IgG, IgM, IgA, homocysteine, folate, phosphorus, zinc, copper, apolipoprotein A1, Lp(a), RDW-SD, DHEA-S, AMH, IGF-1, anti-thyroglobulin, CA 15-3, ASO, D-dimer, fibrinogen, vitamins A, E, K, C and B1 to B7, trace and toxic elements.
Source rows left out because their numbers do not fit the unit they name are in `excludedRows`. The low limit for basophils makes a printed 0.00 wait.

### Look-alike tier
CA_CORR, TCO2 and INSULIN (no fasting or after-meal cue) joined it. Six tests left it, by decision of the team lead (1 Jan 2027); BUN and EAG stay. NON_HDL_C, GLOBULIN, BILI_INDIRECT, GLU_RANDOM, the ratios and vitamins D2 and D3 were not looked at and stay.
A test in the tier always waits. One that left it is accepted only from digital text, under a listed name, in its own unit, inside its possible range. Scans are never accepted (`thresholds.json`: no floor for `ocr` and `embedded-ocr`), so the one-letter neighbours below matter only if that changes; then they need their own rule first.

| Test | Could be taken for | Do the units separate them? | What a wrong match would do | Decision |
|---|---|---|---|---|
| ESR | no test with a name like it | yes: no other test accepts mm/hr | nothing found | core |
| MCH | MCHC (the name cut before "Concentration"), MCV, hemoglobin | yes: pg against g/dL, fL. Only reticulocyte hemoglobin also has pg, under another name | a concentration drawn as a mass; cannot happen with the unit printed, and without a unit it waits | core |
| MCHC | MCH, hemoglobin (g/dL too), hematocrit (% too) | from MCH yes; from hemoglobin and hematocrit no, but those names are far from "MCHC", and the possible range is narrow (27 to 40 g/dL) | a hemoglobin of 13 drawn as MCHC: outside the possible range, so it waits | core |
| NEUT_ABS | the percentage; lymphocytes, monocytes, eosinophils (ANC, ALC, AMC, AEC) | from the percentage yes, no shared unit; from the other counts no, only the name does | another cell count on the neutrophil line | core; exact in digital text, one letter on a scan |
| LYMPH_ABS | the same, and the total count (ALC, TLC) | the same | the same | core; the same |
| GGT | ALT and AST (SGGT, SGPT, SGOT: one letter; GGT, GPT, GOT) | no, all in U/L | a liver enzyme on another one's line; ALT and AST carry the same risk and were always core | core; exact in digital text, one letter on a scan |
| BUN | urea | **no**: mg/dL and mmol/L for both | in mg/dL a value wrong by about 2.14 times, which can look normal when it is not, or the reverse | **stays**, see below |
| EAG | fasting, after-meal and random glucose | **no**: mg/dL and mmol/L for all | a three-month average among single readings | **stays**: its name is clear, but it has no possible range and is often printed without a range, so leaving the tier would release nothing; with a range the printed-range rule below decides |

**BUN, what the reader must check.** The name alone is not enough: a laboratory may print "BUN" and report urea, and then only the printed range shows it. In digital text with an exactly listed name, accept BUN only when a range with an upper limit is printed beside it, and that limit is inside BUN's window (17.93 to 33.47 mg/dL, `range_scale`, built from cited limits of 20 to 30). A range of urea ending at 40 or 50 then holds the row, and so does no range at all. In mmol/L there is no such danger: one mole of urea is the same amount under either name, and only the line it is drawn on differs.
**Narrower since 1 Jan 2027:** the window alone does not tell BUN from urea, because Indian urea ranges such as 10 - 25, 13 - 31 and 9 - 33 end inside it. The rule is now in `bun-or-urea.md`: a high limit up to 20, or a low limit up to 8 with a high limit up to 25; and when the report prints urea too, the two must agree.

### A printed range in place of a possible range (proposal accepted by the team lead, 1 Jan 2027; the reader builds it, security reviews it)
For a test without a sourced possible range, a value in digital text may be accepted when its name is exactly a listed one, its unit is the test's own, and a range with two limits is printed on the same row and holds the value. Why this is safe: the possible range is there to catch a number that cannot belong to this test, such as a lost decimal point, a wrong scale or another row's value, and the laboratory's own range for this test, in this unit, on this row, is narrower than any possible range we would use. No new medical number enters the app, the range is not used to judge anything new, and every value outside it still waits. What it does not catch: a value and a range that both come from another row; another row's value that happens to fit this range; a wrong name over the right range; a mistake of the laboratory; and a ten-fold slip where the range is wide, that is when it starts at 0 or its upper limit is more than ten times the lower one (then a value ten times too small still fits). For such wide ranges I recommend that the value waits. It also has a side effect to know: for these tests normal values go in by themselves and High or Low ones wait, so until someone checks them a trend can look better than the reports are; the count of waiting values beside the trend must stay visible. Tests held for another reason (range scale, look-alike tier, no unit, "<" or ">") stay held.

### Trends groups
An added test that fits an existing group stands there (`PANEL_GROUP` in `trend-model.ts`; "Haematology" went to "Blood count"). Seven groups were added for 113 more (team lead, 1 Jan 2027). The first panel of an entry that has a group decides, so LDH names the liver panel first. To add a group: its panels in `PANEL_GROUP`, its key in `GROUP_ORDER`, one line in `labels.ts` (web and Android) and one text in `trends.json`.

| Key | Word | Panels | Tests |
|---|---|---|---|
| `iron` | Iron | Iron profile | 6: iron, TIBC, UIBC, transferrin, saturation, ferritin |
| `clotting` | Blood clotting | Coagulation profile | 9 |
| `minerals` | Minerals and metals | Toxic elements | 24: zinc, copper, lead and others. Calcium, phosphorus and magnesium stay under "Electrolytes" |
| `heart` | Heart | Cardiac markers | 14: CK, CK-MB, troponins, BNP, homocysteine, hs-CRP and others |
| `hormones` | Hormones | Hormone profile, Fertility profile | 26 |
| `immunity` | Inflammation and immunity | Immunology | 16: CRP, rheumatoid factor, IgE, IgG, IgA, IgM and others |
| `infections` | Infections | Serology, Fever profile | 18, most with a result in words, which Trends does not draw. Malaria moved here from "Blood count" |
| `other` | Other tests | | 14: the 8 tumour markers (PSA, CEA, CA 125, CA 19-9, CA 15-3, AFP), on purpose, so that no heading frightens anyone; and amylase, lipase, lactate, ammonia, lithium, stool occult blood |
