#!/usr/bin/env node
// Amendment to scripts/ci/android-engines-ci.test.mjs (protected; androidqa, 23 Dec 2026). Lint only: `pnpm lint` fails on ci/android-parallel with seven `no-regex-spaces` errors in this file, so
// `lint-types` would be red. Each run of literal spaces inside a regular expression is written as ` {n}`, which matches exactly the same text. No assertion, message or value changes.
//
//   node docs/testing/s5-protected-amendments/amend-android-parts-lint.mjs --check
//   node docs/testing/s5-protected-amendments/amend-android-parts-lint.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const file = 'scripts/ci/android-engines-ci.test.mjs';
const sp = (n) => ' '.repeat(n);
/** [text before the spaces, number of spaces, text after]: the part is unique in the file. */
const edits = [
  [String.raw`/^`, 4, String.raw`[a-z]+\) echo`],
  [String.raw`/\n`, 8, String.raw`part: \[`],
  [String.raw`/\n`, 6, String.raw`ANDROID_PART: `],
  [String.raw`/\n`, 8, String.raw`id: part\n`],
  [String.raw`id: part\n`, 8, String.raw`run: bash`],
  [String.raw`(?:- |`, 8, String.raw`)if: (.+)$/m`],
  [String.raw`/^`, 4, String.raw`continue-on-error:/m`],
  [String.raw`/^`, 4, String.raw`if: [^\n]*always`],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [before, n, after] of edits) {
  const old = before + sp(n) + after;
  const found = text.split(old).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected one match before "${after}", found ${found}\nNothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => `${before} {${n}}${after}`);
}
if (check) { process.stdout.write(`ok: ${edits.length} old texts are each found exactly once\n`); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
