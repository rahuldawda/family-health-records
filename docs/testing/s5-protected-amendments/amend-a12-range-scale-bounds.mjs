#!/usr/bin/env node
// Amendment to TWO of the qa-lead's STORY-108 tests (S5-A12; qa-lead, 23 Dec 2026). CHANGED EXPECTATIONS, accepted by the team lead: after clinical's 39d9fda8, a marker whose scale the size cannot decide
// gets no limits (so no High or Low) from a range printed without a unit. Both tests keep the printed text and flag, and still require limits for every other marker; the Android test names four
// High or Low values that keep theirs (fx13: HGB, WBC, PLT, CREAT). The fixtures' expected.json is what is printed and is not changed. The golden floor (0.75) is not changed by this.
//
//   node docs/testing/s5-protected-amendments/amend-a12-range-scale-bounds.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-range-scale-bounds.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const edits = [
  [
    "apps/mobile/test/STORY-108.save-values.test.ts",
    "const pdfOf = (id: string) =>",
    "// Clinical hold list (docs/clinical/range-scale-mismatch.md, 39d9fda8; accepted by the team lead, 23 Dec 2026): for these markers size cannot tell which unit a range printed without one is in, so it gives\n// no limits (no High or Low from it: a wrong one is worse than none). The printed text and the printed flag are kept. Written out here, not read from the product.\nconst SIZE_CANNOT_DECIDE = new Set(['BILI_TOTAL', 'BILI_INDIRECT', 'BUN', 'FT4', 'T4_TOTAL', 'FT3', 'VITB12', 'VITD_25OH', 'VITD2_25OH', 'VITD3_25OH', 'URINE_GLUCOSE']);\nconst limitsOf = (e: Exp): Exp => (SIZE_CANNOT_DECIDE.has(e.marker_code) || (e.marker_code === 'T3_TOTAL' && /^(ng\\/mL|nmol\\/L)$/.test(e.unit)) ? { ...e, ref_low: null, ref_high: null } : e);\nconst pdfOf = (id: string) =>",
  ],
  [
    "apps/mobile/test/STORY-108.save-values.test.ts",
    "    for (const e of expectedOf(fx)) expect(have, `${n} ${e.marker_code} on page ${e.page}`).toContain(keyOfExp(e));\n",
    "    for (const e of expectedOf(fx)) expect(have, `${n} ${e.marker_code} on page ${e.page}`).toContain(keyOfExp(limitsOf(e)));\n    if (n === 'fx13') {\n      // High and Low stay covered: markers whose scale the size does decide keep their limits, and the two that it does not keep their text and flag only\n      const of = (marker: string) => { const r = rows.find((x) => x.marker_code === marker)!; return [r.ref_low ?? null, r.ref_high ?? null, r.flag ?? null, ws(r.ref_range_text)]; };\n      expect(of('HGB')).toEqual([13, 17, 'L', expect.stringMatching(/13.*17/)]);\n      expect(of('WBC')).toEqual([4, 10, 'H', expect.stringMatching(/4.*10/)]);\n      expect(of('PLT')).toEqual([150, 410, 'H', expect.stringMatching(/150.*410/)]);\n      expect(of('CREAT')).toEqual([0.7, 1.3, 'L', expect.stringMatching(/0\\.7.*1\\.3/)]);\n      expect(of('VITD_25OH')).toEqual([null, null, 'L', '30 - 100']);\n      expect(of('VITB12')).toEqual([null, null, 'H', '211 - 911']);\n    }\n",
  ],
  [
    "backend/supabase/functions/tests/STORY-108.save-values.int.test.ts",
    "const num = (x: string | null | undefined)",
    "// Clinical hold list (docs/clinical/range-scale-mismatch.md, 39d9fda8; accepted by the team lead, 23 Dec 2026): for these markers size cannot tell which unit a range printed without one is in, so it gives\n// no limits (no High or Low from it: a wrong one is worse than none). The printed text and the printed flag are kept. Written out here, not read from the product.\nconst SIZE_CANNOT_DECIDE = new Set(['BILI_TOTAL', 'BILI_INDIRECT', 'BUN', 'FT4', 'T4_TOTAL', 'FT3', 'VITB12', 'VITD_25OH', 'VITD2_25OH', 'VITD3_25OH', 'URINE_GLUCOSE']);\nconst limitsOf = (v: ExpectedValue) => (SIZE_CANNOT_DECIDE.has(v.marker_code!) || (v.marker_code === 'T3_TOTAL' && /^(ng\\/mL|nmol\\/L)$/.test(v.unit)) ? { low: null, high: null } : { low: v.ref_low, high: v.ref_high });\nconst num = (x: string | null | undefined)",
  ],
  [
    "backend/supabase/functions/tests/STORY-108.save-values.int.test.ts",
    "value_normalised::text, unit_normalised, page_no::text, profile_id::text from public.lab_values where document_id = '${r.documentId}' and marker_code is not null`))",
    "value_normalised::text, unit_normalised, page_no::text, profile_id::text, ref_range_text, flag from public.lab_values where document_id = '${r.documentId}' and marker_code is not null`))",
  ],
  [
    "backend/supabase/functions/tests/STORY-108.save-values.int.test.ts",
    "unit: x[5] ?? '', page: Number(x[6]), person: x[7]! }));",
    "unit: x[5] ?? '', page: Number(x[6]), person: x[7]!, range: ws(x[8]), flag: x[9] || null }));",
  ],
  [
    "backend/supabase/functions/tests/STORY-108.save-values.int.test.ts",
    "      if (!close(row!.low, v.ref_low) || !close(row!.high, v.ref_high)) wrong.push(`${v.marker_code}: limits ${row!.low}..${row!.high}, expected ${v.ref_low}..${v.ref_high}`);\n",
    "      const want = limitsOf(v);\n      if (!close(row!.low, want.low) || !close(row!.high, want.high)) wrong.push(`${v.marker_code}: limits ${row!.low}..${row!.high}, expected ${want.low}..${want.high}`);\n      if (row!.range !== ws(v.ref_range_text) || row!.flag !== v.flag) wrong.push(`${v.marker_code}: the printed range or flag is not kept`);\n",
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
