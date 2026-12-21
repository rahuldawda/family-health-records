#!/usr/bin/env node
// Amendment to a PROTECTED golden test (S5-A2, STORY-017 AC-7), qa-lead decision on the conflict with clinical blocker B3 (#60 review).
// A value with a qualifier ("<0.1", ">2000") is a bound, not a measurement; S5-A1's contract and B3 say its normalised value is null. The test computed an expected
// number from the digits of such a value. Now: a qualified value must come back with value_normalised null (asserted, not skipped), and it leaves the recall
// denominator of the SI-value check, which is about measurements.
//
//   node docs/testing/s5-protected-amendments/amend-a2-units-bounds.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a2-units-bounds.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/golden/STORY-017.units.test.ts';

const edits = [
  ["const found = (r: Run, e: ExpectedValue) =>",
   "const QUALIFIED = /^\\s*(<=|>=|<|>|\\u2264|\\u2265)/; // a bound, not a measurement: it never has a normalised value (S5-A1 contract, clinical review B3)\n" +
   "const found = (r: Run, e: ExpectedValue) =>"],
  ["      const want = expectedNormalised(e); const v = found(r, e);\n      if (!want || !v) continue;\n      n++;\n",
   "      if (QUALIFIED.test(e.value_text)) {\n        const q = found(r, e);\n        if (q) { qualified++; if (q.value_normalised !== null) bad.push(`${r.fx.id}: bound ${e.marker_code} ${e.value_text} ${e.unit} was normalised to ${q.value_normalised}, want null`); }\n        continue;\n      }\n" +
   "      const want = expectedNormalised(e); const v = found(r, e);\n      if (!want || !v) continue;\n      n++;\n"],
  ["    const bad: string[] = []; let n = 0;\n",
   "    const bad: string[] = []; let n = 0; let qualified = 0;\n"],
  ["    expect(n).toBeGreaterThanOrEqual(120);\n    expect(bad).toEqual([]);",
   "    expect(n).toBeGreaterThanOrEqual(120);\n    expect(qualified, 'the fixtures hold bounds and they were found').toBeGreaterThan(0);\n    expect(bad).toEqual([]);"],
  ["for (const e of r.fx.expected.values.filter((x) => SI.test(x.unit))) {\n      const want = expectedNormalised(e); if (!want) continue;",
   "for (const e of r.fx.expected.values.filter((x) => SI.test(x.unit) && !QUALIFIED.test(x.value_text))) {\n      const want = expectedNormalised(e); if (!want) continue;"],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [old] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${old.slice(0, 70)}. Nothing was changed.\n`); process.exit(1); }
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [old, neu] of edits) text = text.replace(old, () => neu);
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
