# Short test names for laptop tables and the phone's Home

Clinical-data-specialist; approved by the team lead, 1 Jan 2027. Not built yet. Use these only in laptop tables and in the rows of the phone's Home (added with the new look, 1 Jan 2027). The test's own page, other cards, Calm, print, the emergency card and screen readers keep the full name. A name that does not fit takes two lines; it is never cut.

Rules
- At most 22 characters, and no two tests have the same one (checked for all 312, with the full names of the tests that have no short one).
- A short name never drops the word that tells two tests apart: "%" or "count", "free" or "total", "direct" or "indirect", "Urine", "after meal", "hs", D2 or D3.
- No short name is a listed name of another test (checked with the matcher). So "Reticulocytes, abs." and not "count", which reports print for the percentage, and "Urine microalbumin" and not "Urine albumin", which is a dipstick name.
- Well-known short forms stand alone (HbA1c, TSH, ESR). SGOT and SGPT come first because Indian reports print them most often (our assumption, no source), with AST and ALT behind them.
- The names come from the dictionary's own synonyms or shorten its full name. They are wording, not medical facts.
- Short names drawn on 1 Jan 2027: HbA1c, TSH, SGOT (AST), SGPT (ALT), Hematocrit (PCV), "Glucose, after meal" and Alkaline phosphatase are right. Three were corrected: "Neutrophils" to "Neutrophils %" (there is a count as well), "Vitamin D" to "Vitamin D (25-OH)" (calcitriol, D2 and D3 are other tests), and "White cell count (WBC)" to "WBC (TLC)" (length only).
- "Albumin" alone is also a dipstick name on urine reports. It is allowed for the blood test, because the app always calls the other one "Urine protein".

The 159 tests not listed keep their full name, which has at most 20 characters.

| Code | Full name | Short name |
|---|---|---|
| `CHOL_HDL_RATIO` | Total cholesterol / HDL ratio | Total chol / HDL ratio |
| `WBC` | White blood cell count (total leukocyte count) | WBC (TLC) |
| `HCT` | Hematocrit (packed cell volume) | Hematocrit (PCV) |
| `MCV` | Mean corpuscular volume | MCV |
| `NEUT_PCT` | Neutrophils (percent of leukocytes) | Neutrophils % |
| `LYMPH_PCT` | Lymphocytes (percent of leukocytes) | Lymphocytes % |
| `NEUT_ABS` | Neutrophils (absolute count) | Neutrophils, count |
| `LYMPH_ABS` | Lymphocytes (absolute count) | Lymphocytes, count |
| `MCH` | Mean corpuscular hemoglobin | MCH |
| `MCHC` | Mean corpuscular hemoglobin concentration | MCHC |
| `BILI_DIRECT` | Bilirubin, direct (conjugated) | Bilirubin, direct |
| `BILI_INDIRECT` | Bilirubin, indirect (unconjugated) | Bilirubin, indirect |
| `AST` | Aspartate aminotransferase (SGOT) | SGOT (AST) |
| `ALT` | Alanine aminotransferase (SGPT) | SGPT (ALT) |
| `PROTEIN_TOTAL` | Protein, total (serum) | Protein, total |
| `ALBUMIN` | Albumin (serum) | Albumin |
| `CREAT` | Creatinine (serum) | Creatinine |
| `UREA` | Urea (blood urea) | Urea |
| `URIC_ACID` | Uric acid (serum) | Uric acid |
| `NA` | Sodium (serum) | Sodium |
| `K` | Potassium (serum) | Potassium |
| `GLOBULIN` | Globulin (calculated) | Globulin |
| `AG_RATIO` | Albumin/globulin ratio | A/G ratio |
| `GGT` | Gamma-glutamyl transferase | GGT |
| `TSH` | Thyroid stimulating hormone | TSH |
| `T3_TOTAL` | Total triiodothyronine (T3) | T3, total |
| `T4_TOTAL` | Total thyroxine (T4) | T4, total |
| `FT3` | Free triiodothyronine (free T3) | Free T3 |
| `FT4` | Free thyroxine (free T4) | Free T4 |
| `GLU_PP` | Glucose, post-prandial (2 hours after meal) | Glucose, after meal |
| `HBA1C` | Glycated hemoglobin (HbA1c) | HbA1c |
| `EAG` | Estimated average glucose (from HbA1c) | Average glucose (eAG) |
| `VITD_25OH` | Vitamin D, 25-hydroxy (total) | Vitamin D (25-OH) |
| `VITD2_25OH` | Vitamin D2, 25-hydroxy (ergocalciferol metabolite) | Vitamin D2 (25-OH) |
| `VITD3_25OH` | Vitamin D3, 25-hydroxy (cholecalciferol metabolite) | Vitamin D3 (25-OH) |
| `VITB12` | Vitamin B12 (cobalamin) | Vitamin B12 |
| `URINE_PROTEIN` | Urine protein (dipstick) | Urine protein |
| `URINE_GLUCOSE` | Urine glucose (dipstick) | Urine glucose |
| `URINE_PUS_CELLS` | Urine pus cells (leukocytes per HPF) | Urine pus cells |
| `ESR` | Erythrocyte sedimentation rate | ESR |
| `RDW_CV` | Red cell distribution width (RDW-CV) | RDW-CV |
| `RDW_SD` | Red cell distribution width (RDW-SD) | RDW-SD |
| `PDW` | Platelet distribution width | PDW |
| `PDW_PCT` | Platelet distribution width (percent) | PDW % |
| `P_LCR` | Platelet large cell ratio (P-LCR) | P-LCR |
| `P_LCC` | Platelet large cell count (P-LCC) | P-LCC |
| `IPF` | Immature platelet fraction | Immature platelets % |
| `MONO_PCT` | Monocytes (percent of leukocytes) | Monocytes % |
| `MONO_ABS` | Monocytes (absolute count) | Monocytes, count |
| `EOS_PCT` | Eosinophils (percent of leukocytes) | Eosinophils % |
| `EOS_ABS` | Eosinophils (absolute count) | Eosinophils, count |
| `BASO_PCT` | Basophils (percent of leukocytes) | Basophils % |
| `BASO_ABS` | Basophils (absolute count) | Basophils, count |
| `IG_PCT` | Immature granulocytes (percent) | Immature gran. % |
| `IG_ABS` | Immature granulocytes (absolute count) | Immature gran., count |
| `NRBC_PCT` | Nucleated red blood cells (percent) | NRBC % |
| `NRBC_ABS` | Nucleated red blood cells (absolute count) | NRBC, count |
| `RETIC_PCT` | Reticulocytes (percent) | Reticulocytes % |
| `RETIC_ABS` | Reticulocytes (absolute count) | Reticulocytes, abs. |
| `IRF` | Immature reticulocyte fraction | Immature retic. (IRF) |
| `RETIC_HB` | Reticulocyte hemoglobin | Reticulocyte Hb |
| `BANDS_PCT` | Band forms (percent of leukocytes) | Band forms % |
| `MYELO_PCT` | Myelocytes (percent of leukocytes) | Myelocytes % |
| `METAMYELO_PCT` | Metamyelocytes (percent of leukocytes) | Metamyelocytes % |
| `BLASTS_PCT` | Blasts (percent of leukocytes) | Blasts % |
| `ATYP_LYMPH_PCT` | Atypical lymphocytes (percent) | Atypical lymph. % |
| `NLR` | Neutrophil to lymphocyte ratio | Neut. / lymph. ratio |
| `SMEAR_RBC` | Blood smear: red cells | Smear: red cells |
| `SMEAR_WBC` | Blood smear: white cells | Smear: white cells |
| `SMEAR_PLT` | Blood smear: platelets | Smear: platelets |
| `TIBC` | Total iron binding capacity | TIBC |
| `UIBC` | Unsaturated iron binding capacity | UIBC |
| `TSAT` | Transferrin saturation | Transferrin sat. % |
| `CA_CORR` | Calcium (corrected for albumin) | Calcium, corrected |
| `PHOS` | Phosphorus (inorganic) | Phosphorus |
| `TCO2` | Carbon dioxide (total) | Total CO2 |
| `CK` | Creatine kinase (CK, CPK) | CK (CPK) |
| `CK_MB` | Creatine kinase MB (activity) | CK-MB, activity |
| `CK_MB_MASS` | Creatine kinase MB (mass) | CK-MB, mass |
| `LDH` | Lactate dehydrogenase (LDH) | LDH |
| `TROP_I_HS` | Troponin I (high sensitivity) | Troponin I, hs |
| `TROP_T_HS` | Troponin T (high sensitivity) | Troponin T, hs |
| `BNP` | BNP (B-type natriuretic peptide) | BNP |
| `CRP` | C-reactive protein (CRP) | CRP |
| `HS_CRP` | C-reactive protein (high sensitivity) | hs-CRP |
| `APO_B_A1` | Apolipoprotein B / A1 ratio | Apo B / A1 ratio |
| `LPA_MOLAR` | Lipoprotein (a), molar | Lp(a), molar |
| `TG_HDL_RATIO` | Triglycerides / HDL ratio | TG / HDL ratio |
| `SD_LDL` | Small dense LDL cholesterol | Small dense LDL |
| `AST_ALT_RATIO` | SGOT / SGPT ratio (AST/ALT) | SGOT / SGPT ratio |
| `BUN_CREAT_RATIO` | BUN / creatinine ratio | BUN / creat. ratio |
| `UREA_CREAT_RATIO` | Urea / creatinine ratio | Urea / creat. ratio |
| `URINE_ALBUMIN` | Urine albumin (microalbumin) | Urine microalbumin |
| `ACR` | Albumin / creatinine ratio (urine) | Urine albumin/creat. |
| `UPCR` | Protein / creatinine ratio (urine) | Urine protein/creat. |
| `URINE_PROTEIN_24H` | Urine protein (24 hours) | Urine protein, 24 h |
| `INSULIN_PP` | Insulin (after a meal) | Insulin, after meal |
| `INSULIN` | Insulin (time not stated) | Insulin, no time |
| `HOMA_IR` | HOMA-IR (insulin resistance index) | HOMA-IR |
| `FOLATE` | Folate (vitamin B9, folic acid) | Folate (B9) |
| `ACTIVE_B12` | Active vitamin B12 (holotranscobalamin) | Active B12 |
| `VIT_E` | Vitamin E (tocopherol) | Vitamin E |
| `VIT_C` | Vitamin C (ascorbic acid) | Vitamin C |
| `VIT_B1` | Vitamin B1 (thiamine) | Vitamin B1 |
| `VIT_B2` | Vitamin B2 (riboflavin) | Vitamin B2 |
| `VIT_B5` | Vitamin B5 (pantothenic acid) | Vitamin B5 |
| `VIT_B6` | Vitamin B6 (pyridoxine) | Vitamin B6 |
| `VITD_125` | Vitamin D, 1,25-dihydroxy (calcitriol) | Calcitriol (1,25-D) |
| `ANTI_TG` | Anti-thyroglobulin antibodies | Anti-thyroglobulin |
| `TRAB` | TSH receptor antibodies | TRAb |
| `TESTO_BIO` | Testosterone (bioavailable) | Testosterone, bioav. |
| `LH` | Luteinising hormone (LH) | LH |
| `FSH` | Follicle stimulating hormone (FSH) | FSH |
| `E2` | Oestradiol (estradiol, E2) | Oestradiol (E2) |
| `OHP17` | 17-hydroxyprogesterone | 17-OH progesterone |
| `CORTISOL` | Cortisol (time not stated) | Cortisol, no time |
| `DHEAS` | DHEA-S (DHEA sulphate) | DHEA-S |
| `SHBG` | Sex hormone binding globulin (SHBG) | SHBG |
| `AMH` | Anti-Mullerian hormone (AMH) | AMH |
| `PTH` | Parathyroid hormone (PTH) | PTH |
| `IGF1` | IGF-1 (insulin-like growth factor 1) | IGF-1 |
| `PSA_FREE_PCT` | PSA (free / total percent) | PSA, free % |
| `CEA` | Carcinoembryonic antigen (CEA) | CEA |
| `AFP` | Alpha-fetoprotein (AFP) | AFP |
| `RF` | Rheumatoid factor (RA factor) | Rheumatoid factor |
| `ASO` | ASO titre (anti-streptolysin O) | ASO |
| `ANA` | Antinuclear antibodies (ANA) | ANA |
| `DSDNA` | Anti-dsDNA antibodies | Anti-dsDNA |
| `IGG` | IgG (immunoglobulin G) | IgG |
| `IGA` | IgA (immunoglobulin A) | IgA |
| `IGM` | IgM (immunoglobulin M) | IgM |
| `TTG_IGA` | Anti-tTG IgA (tissue transglutaminase) | Anti-tTG IgA |
| `HBSAG` | Hepatitis B surface antigen (HBsAg) | HBsAg |
| `ANTI_HBS` | Anti-HBs (hepatitis B surface antibody) | Anti-HBs |
| `ANTI_HCV` | Hepatitis C antibodies (anti-HCV) | Anti-HCV |
| `VDRL` | Syphilis screen (VDRL / RPR) | VDRL / RPR |
| `TPHA` | Syphilis antibodies (TPHA) | TPHA |
| `DENGUE_IGG` | Dengue IgG antibodies | Dengue IgG |
| `DENGUE_IGM` | Dengue IgM antibodies | Dengue IgM |
| `CHIK_IGM` | Chikungunya IgM antibodies | Chikungunya IgM |
| `WIDAL_PARA_AH` | Widal: S. paratyphi A (AH) | Widal: paratyphi AH |
| `WIDAL_PARA_BH` | Widal: S. paratyphi B (BH) | Widal: paratyphi BH |
| `HAV_IGM` | Hepatitis A IgM antibodies | Hepatitis A IgM |
| `HEV_IGM` | Hepatitis E IgM antibodies | Hepatitis E IgM |
| `HPYLORI_IGG` | H. pylori IgG antibodies | H. pylori IgG |
| `PT` | Prothrombin time (PT) | Prothrombin time (PT) |
| `URINE_SG` | Urine specific gravity | Urine sp. gravity |
| `URINE_LE` | Urine leukocyte esterase | Urine leuk. esterase |
| `URINE_RBC` | Urine red blood cells (per HPF) | Urine red cells |
| `URINE_EPITHELIAL` | Urine epithelial cells (per HPF) | Urine epith. cells |
| `URINE_CAOX` | Urine calcium oxalate crystals | Urine Ca oxalate |
| `URINE_AMORPHOUS` | Urine amorphous deposits | Urine amorphous dep. |
| `URINE_OTHERS` | Urine microscopy: others | Urine, others |
