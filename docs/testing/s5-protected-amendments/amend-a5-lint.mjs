#!/usr/bin/env node
// Lint-only amendment to two PROTECTED S5-A5 tests (qa-lead, 20 Dec 2026), identical behaviour: a run of six spaces in a regular expression becomes ` {6}` (no-regex-spaces), and the unused helper `without`
// is removed (@typescript-eslint/no-unused-vars).
//
//   node docs/testing/s5-protected-amendments/amend-a5-lint.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a5-lint.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'scripts/ci/android-engines-ci.test.mjs', edits: [['.split(/\\n      - (?=name:|uses:|run:|id:|if:)/)', '.split(/\\n {6}- (?=name:|uses:|run:|id:|if:)/)']] },
  { file: 'scripts/ci/check-pdfium-lock.test.mjs', edits: [["const without = (path, lock = good()) => { const keys = path.split('.'); let o = lock; for (const k of keys.slice(0, -1)) o = o[k]; delete o[keys.at(-1)]; return lock; };\n", '']] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 60)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.replace(old, () => neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
