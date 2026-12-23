#!/usr/bin/env node
// STORY-013 after STORY-108 lifted the holds on the UREA entry and the label "TGL" (team lead; sources in the clinical report; qa-lead approved rc24-urea-same-scale).
// Usage: node docs/testing/s5-protected-amendments/amend-s108-urea-tgl-holds.mjs [--check]
// Each lifted hold is replaced by the opposite assertion, never just removed. The conditions of the lift are in STORY-108.urea-tgl-lift.test.ts.
// Also adds a page-level TLC assertion: the old title named TLC but nothing asserted it, and TGL was the only page row that showed a held label.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/STORY-013.auto-accept-hold.test.ts';
const edits = [
  ["it.each([['TG', 'TGL'], ['HDL_C', 'Good Cholesterol']", "it.each([['HDL_C', 'Good Cholesterol']"],
  ["the markers with an unverified label are held as a whole (TG, HDL_C, LDL_C, WBC, NEUT_PCT), and others are not', () => {\n    for (const marker_code of ['TG', 'HDL_C',",
    "the markers with an unverified label are held as a whole (HDL_C, LDL_C, WBC, NEUT_PCT), and others are not', () => {\n    for (const marker_code of ['HDL_C',"],
  ["    expect(holdReason({ ...clean, marker_code: 'HGB' })).toBeNull();\n", "    expect(holdReason({ ...clean, marker_code: 'HGB' })).toBeNull();\n    expect(holdReason({ ...clean, marker_code: 'TG' })).toBeNull();\n"],
  ["  it.each(['UREA', 'T3_TOTAL', 'URINE_PROTEIN'])('STORY-013 %s is held as a whole entry',", "  it('STORY-108 the holds on the UREA entry and on the label TGL are lifted; BUN stays held', () => {\n    expect(h('UREA', 'Blood Urea', 'mg/dL')).toBeNull();\n    expect(h('TG', 'TGL', 'mg/dL')).toBeNull();\n    expect(h('BUN', 'BUN', 'mg/dL')).toBe('lookalike');\n  });\n  it.each(['T3_TOTAL', 'URINE_PROTEIN'])('STORY-013 %s is held as a whole entry',"],
  ["read from a page: TGL and TLC rows are pending at a floor of 0, and the same markers under their cited names are accepted", "read from a page: a TLC row is pending at a floor of 0; TGL, and the markers under their cited names, are accepted"],
  ["    expect(one(cells('TGL', '150', 'mg/dL', '< 150'))).toMatchObject({ marker_code: 'TG', verification_status: 'pending', hold: 'unverified_label' });\n",
    "    expect(one(cells('TGL', '150', 'mg/dL', '< 150'))).toMatchObject({ marker_code: 'TG', verification_status: 'auto_accepted', hold: null });\n    expect(one(cells('TLC', '7500', '/cumm'))).toMatchObject({ marker_code: 'WBC', verification_status: 'pending', hold: 'unverified_label' });\n"],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [before, after] of edits) {
  const found = text.split(before).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected 1, found ${found}: ${before.split('\n')[0]}\nNothing was changed.\n`); process.exit(1); }
  text = text.replace(before, () => after);
}
if (!check) writeFileSync(resolve(root, file), text);
process.stdout.write(`${check ? 'check' : 'applied'}: ${edits.length} replacements in 1 file\n`);
