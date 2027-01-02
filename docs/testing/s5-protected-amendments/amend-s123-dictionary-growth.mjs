#!/usr/bin/env node
// Amendment to SIX of the qa-lead's tests (STORY-123; clinical-data-specialist, 1 Jan 2027). The marker dictionary grew from 56 to 312 tests. NOT APPLIED: the qa-lead
// agreed on 1 Jan 2027 after changes, made here; the last edit (6) is newer than that review. The team lead applies it. New tests stand in the STORY-123 files, not here.
//   1. STORY-016.dictionary-schema: the list of names two tests print grows from 9 to 57. "Bilirubin" is decided by section rules; the others by units that the two tests do not share at all (checked here,
//      stricter than for the first three).
//   2. STORY-016.dictionary-schema and STORY-017.loinc: exactly 12 added tests have no LOINC code, because none was found in a source that was opened. The entry must say so; every other test needs a code.
//   3. STORY-026.STORY-108.unitless-markers: the exact list of tests without a unit grows by the added ratios, indices and results in words.
//   4. STORY-016.marker-matching: one test skips names that are two letters longer or shorter than its probe, which cannot be one edit away. It took about 14 s, over its limit on a busy machine. No
//      assertion changes.
//   5. STORY-012.STORY-001.android-text-path (Android): its example of an unknown row, urine epithelial cells, is a known test now. It still has no number, is not charted and waits for a person.
//      The unknown row is tested by STORY-123.android-unknown-row.test.ts, with a made-up name.
//   6. STORY-028.latest-results-rules: its example of a test that never has a Home card was MCHC, which left the look-alike tier. Globulin, still in it and in the same unit, takes its place.
//      Test data only; no assertion changes.
// NOT in this script, still red after it: two golden tests and one Android test that read the specific gravity row of fx12 (the reader ends its range with an ellipsis), and the 0.75 share in
// STORY-013.auto-accept-floor (121 accepted rows as before, of 163 expected instead of 160). See docs/stories/STORY-123.md.
//
//   node docs/testing/s5-protected-amendments/amend-s123-dictionary-growth.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s123-dictionary-growth.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const SCHEMA = 'packages/core/test/STORY-016.dictionary-schema.test.ts';
const LOINC = 'packages/core/test/STORY-017.loinc.test.ts';
const UNITLESS = 'packages/core/test/STORY-026.STORY-108.unitless-markers.test.ts';
const MATCHING = 'packages/core/test/STORY-016.marker-matching.test.ts';
const ANDROID = 'apps/mobile/test/STORY-012.STORY-001.android-text-path.test.ts';
const HOME = 'packages/core/test/STORY-028.latest-results-rules.test.ts';

const edits = [
  [
    SCHEMA,
    "const KNOWN_COLLISIONS = ['alb', 'albumin', 'albumln', 'glucoes', 'glucose', 'lym', 'neut', 'sugar', 'wbc'];",
    `// STORY-123: names two tests print in units they do not share ("Monocytes" in % and per uL, "CK-MB" in U/L and ng/mL): the unit decides, and without one the name is not matched
const BY_UNIT_123 = ['baso', 'basophil', 'basophil count', 'basophils', 'ck mb', 'ckmb', 'creatine kinase mb', 'creatine kinase mb ck mb', 'd dimer', 'd dimer quantitative', 'ddimer', 'eos', 'eosinophil',
  'eosinophil count', 'eosinophils', 'erythrocytes', 'fibrin d dimer', 'free psa', 'ig', 'immature granulocytes', 'immature granulocytes ig', 'lipoprotein a', 'lipoprotein a lp a', 'lp a', 'mono', 'monocyte',
  'monocyte count', 'monocytes', 'nrbc', 'nucleated rbc', 'nucleated rbcs', 'nucleated red blood cells', 'nucleated red blood cells nrbc', 'pct', 'pdw', 'plasma d dimer', 'platelet distribution width',
  'platelet distribution width pdw', 'psa free', 'rdw', 'red blood cells', 'red cell distribution width', 'red cell distribution width rdw', 'red cells', 'retic', 'reticulocyte count', 'reticulocytes'];
const KNOWN_COLLISIONS = ['alb', 'albumin', 'albumln', 'bilirubin', 'glucoes', 'glucose', 'lym', 'neut', 'sugar', 'wbc', ...BY_UNIT_123].sort();
// STORY-123: no LOINC code was found in a source that was opened. Exact list: a new one is a decision
const NO_LOINC_123 = ['ACTIVE_B12', 'CLOTTING_TIME', 'EL_CAESIUM', 'EL_URANIUM', 'FAI', 'GLYC_ALBUMIN', 'GREEN_KING', 'MENTZER', 'NLR', 'RDWI', 'URINE_BILE_SALTS', 'URINE_OTHERS'];`,
  ],
  [SCHEMA, 'does not hold for dictionary v0: nine names are printed by two markers', 'does not hold for dictionary v0: nine names (57 since STORY-123) are printed by two markers'],
  [SCHEMA, "a name belongs to one marker, except the nine listed collisions (no new one may appear)'", "a name belongs to one marker, except the listed collisions (no new one may appear)'"],
  [SCHEMA, "    const unitOnly = new Set(['lym', 'neut', 'wbc']);", "    const unitOnly = new Set(['lym', 'neut', 'wbc', ...BY_UNIT_123]);"],
  [
    SCHEMA,
    "        expect([...units[0]!].some((u) => !units[1]!.has(u)), `${name}: ${codes.join(', ')} accept the same units`).toBe(true);",
    "        expect([...units[0]!].some((u) => !units[1]!.has(u)), `${name}: ${codes.join(', ')} accept the same units`).toBe(true);\n        if (BY_UNIT_123.includes(name)) expect([...units[0]!].filter((u) => units[1]!.has(u)), `${name}: ${codes.join(', ')} share a unit`).toEqual([]);",
  ],
  [
    SCHEMA,
    "      expect(codes.length, `${e.code} has no LOINC code`).toBeGreaterThan(0);",
    "      if (NO_LOINC_123.includes(e.code)) { expect(codes, e.code).toEqual([]); expect(e.unverified.some((u) => u.startsWith('loinc:')), `${e.code} gives no reason`).toBe(true); continue; }\n      expect(codes.length, `${e.code} has no LOINC code`).toBeGreaterThan(0);",
  ],
  [
    LOINC,
    "      if (r.loinc !== e.loinc[0]!.code) bad.push(`${e.code}: ${r.loinc} want ${e.loinc[0]!.code}`);",
    "      const want = e.loinc[0]?.code ?? null; // STORY-123: a few tests have no sourced code\n      if (r.loinc !== want) bad.push(`${e.code}: ${r.loinc} want ${want}`);",
  ],
  [LOINC, "unit: 'furlongs' }).loinc, e.code).toBe(e.loinc[0]!.code);", "unit: 'furlongs' }).loinc, e.code).toBe(e.loinc[0]?.code ?? null);"],
  [LOINC, "value: 'Nil', unit: null }).loinc, e.code).toBe(e.loinc[0]!.code);", "value: 'Nil', unit: null }).loinc, e.code).toBe(e.loinc[0]?.code ?? null);"],
  [
    UNITLESS,
    '/** A stored row as the app writes it:',
    `// STORY-123: the added ratios and indices, and the tests whose result is words (their stored word is "text result"). They have no unit either (that they wait: STORY-123.shared-and-held.test.ts).
const ADDED_123 = ['ANA', 'ANTI_HCV', 'APO_B_A1', 'AST_ALT_RATIO', 'BLOOD_GROUP', 'BUN_CREAT_RATIO', 'CHIK_IGM', 'DENGUE_IGG', 'DENGUE_IGM', 'DENGUE_NS1', 'FAI', 'GREEN_KING', 'HAV_IGM', 'HBSAG', 'HDL_LDL_RATIO',
  'HEV_IGM', 'HIV', 'HLA_B27', 'HOMA_IR', 'HPYLORI_IGG', 'INR', 'LDL_HDL_RATIO', 'MALARIA', 'MENTZER', 'NLR', 'RDWI', 'RH_TYPE', 'SMEAR_PLT', 'SMEAR_RBC', 'SMEAR_WBC', 'STOOL_BLOOD', 'TG_HDL_RATIO', 'TPHA',
  'UREA_CREAT_RATIO', 'URINE_APPEARANCE', 'URINE_BILE_SALTS', 'URINE_BLOOD', 'URINE_COLOUR', 'URINE_LE', 'URINE_NITRITE', 'URINE_OTHERS', 'URINE_SG', 'VDRL', 'WIDAL_PARA_AH', 'WIDAL_PARA_BH', 'WIDAL_TYPHI_H',
  'WIDAL_TYPHI_O'];

/** A stored row as the app writes it:`,
  ],
  [UNITLESS, 'in the dictionary are exactly these three\', () => {', 'in the dictionary are exactly these three and the ones STORY-123 added\', () => {'],
  [UNITLESS, '.toEqual(MARKERS.map((m) => m.code).sort());', '.toEqual([...MARKERS.map((m) => m.code), ...ADDED_123].sort());'],
  [
    ANDROID,
    'a real row that is not a v0 marker (urine epithelial cells, fx12) stays unmapped on both paths: no marker, no LOINC, no number, not chartable, and it goes to review',
    'STORY-123 a count of cells printed as "1-2" (urine epithelial cells, fx12) is a known test on both paths, with no number: not chartable, and it goes to review',
  ],
  [
    ANDROID,
    'toMatchObject({ marker_code: null, loinc: null, value: null, value_normalised: null, chart_eligible: false, review: true });',
    "toMatchObject({ marker_code: 'URINE_EPITHELIAL', loinc: '5787-7', value: null, value_normalised: null, chart_eligible: false, review: true });",
  ],
  [HOME, "...val('MCHC', text, date,", "...val('GLOBULIN', text, date,"],
  [
    MATCHING,
    'for (const [k, cs] of vocabulary) { const d = editDistance(key(probe), k); if (d < best)',
    'const p = key(probe);\n        // only a distance of 0 or 1 counts below, so a name two letters longer or shorter cannot matter (STORY-123: the dictionary is five times as large)\n        for (const [k, cs] of vocabulary) { if (Math.abs(k.length - p.length) > 1) continue; const d = editDistance(p, k); if (d < best)',
  ],
];

const texts = new Map();
let bad = false;
for (const [file, from, to] of edits) {
  const src = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = src.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}: ${from.split('\n')[0]}\n`); bad = true; continue; }
  texts.set(file, src.replace(from, () => to));
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} old texts, each found exactly once, in ${texts.size} files\n`); process.exit(0); }
for (const [file, src] of texts) { writeFileSync(resolve(root, file), src); process.stdout.write(`amended ${file}\n`); }
