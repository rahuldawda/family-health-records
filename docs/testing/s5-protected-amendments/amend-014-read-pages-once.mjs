#!/usr/bin/env node
// Amendment for STORY-014 (golden): the test ran out of its 5 s in `pnpm test:golden` (25 Dec 2026). Fast path: no assertion, floor, width or limit changes.
// Why it was slow: PDF.js parsed every digital fixture TWICE in one test, once in goldenRuns and again with textLayer, for pages that each run already holds (`r.pages`). The rest is PDF.js's own cold start,
// beside 25 other golden files on 4 cores. Measured in full golden runs, the second parse gone: 2.0 to 2.8 s, against 2.5 to 3.5 s beside it (4.6 s seen) as it is.
//
//   node docs/testing/s5-protected-amendments/amend-014-read-pages-once.mjs --check
//   node docs/testing/s5-protected-amendments/amend-014-read-pages-once.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'packages/core/test/golden/STORY-014.dev-row-opening.test.ts';
const edits = [
  ["import { goldenRuns, textLayer } from './harness.ts';", "import { goldenRuns } from './harness.ts';"],
  ['const pages = await textLayer(r.fx);', 'const pages = r.pages;'],
];

let text = readFileSync(resolve(root, FILE), 'utf8');
for (const [old, next] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${FILE}: an old text occurs ${n} times, not once: ${JSON.stringify(old)}\nNothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => next);
}
if (!check) writeFileSync(resolve(root, FILE), text);
process.stdout.write(`${check ? 'ok' : 'amended'}: ${FILE}\n${check ? 'nothing was changed\n' : ''}`);
