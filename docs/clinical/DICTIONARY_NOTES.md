# Marker dictionary v0: notes

File: `packages/core/src/markers/dictionary-v0.json` (moved from `docs/clinical/` in slice 1). Written 2026-12-19 by the clinical-data-specialist. It holds 40 core
markers and 16 look-alike guard entries (56 total).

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
