#!/usr/bin/env node
// Amendment to TWO of the qa-lead's STORY-108 controls (branch fix/s117-holds; document-processing, 25 Dec 2026). CHANGED EXPECTATIONS, for the qa-lead to judge. Team lead's decision for
// STORY-117 (security H-A): a value is accepted without a check only when no sample is named anywhere in the file, or every sample named is blood, serum or plasma. Both controls have a urine
// sample line in the same file, so the blood value on the other page now waits for a person. They stay as tests, with the stricter expectation.
//
//   node docs/testing/s5-protected-amendments/amend-s117-sample-anywhere.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s117-sample-anywhere.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/STORY-108.hold-variants.test.ts';

const edits = [
  [`  it('STORY-108 H-A control: a sample line that names blood ends it', async () => {
    const r = await read(['Sample Type: Urine', head, creat], ['Sample Type: Serum', head, chol]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);`, `  it('STORY-108 STORY-117 H-A a urine sample named anywhere holds the file, also before a page that names blood', async () => {
    const r = await read(['Sample Type: Urine', head, creat], ['Sample Type: Serum', head, chol]);
    expect(r.values.length).toBe(2);
    expect(auto(r.values)).toEqual([]);`],
  [`  it('STORY-108 H-A control: a blood page before a urine page stays accepted', async () => {
    const r = await read(['Sample Type: Serum', head, chol], ['Sample Type: Urine', head, creat]);
    expect(auto(r.values)).toEqual(['CHOL_TOTAL']);`, `  it('STORY-108 STORY-117 H-A a urine sample named anywhere holds the file, also after a page that names blood', async () => {
    const r = await read(['Sample Type: Serum', head, chol], ['Sample Type: Urine', head, creat]);
    expect(r.values.length).toBe(2);
    expect(auto(r.values)).toEqual([]);`],
];

let text = readFileSync(resolve(root, file), 'utf8');
let bad = false;
for (const [from, to] of edits) {
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}: ${from}\n`); bad = true; continue; }
  text = text.replace(from, () => to);
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} old texts, each found exactly once, in 1 file\n`); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
