#!/usr/bin/env node
// Amendment to two PROTECTED screen tests, STORY-108 AC6 (web 1 run, Android 2 runs: standard and Calm). CHANGED ASSERTION, approved by the qa-lead, 24 Dec 2026, on the team lead's decision:
// a page that is only a picture, or cannot be read, may be another person's, so the whole file waits. The two rows read from the other page are now waiting instead of in Trends.
// The line that says how many pages were not read, and the own-copy line, stay. Apply together with fix/a12-certain-file.
//
//   node docs/testing/s5-protected-amendments/amend-108-picture-page-waits.mjs --check
//   node docs/testing/s5-protected-amendments/amend-108-picture-page-waits.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const before = "[['read', SAYS.read2], ['trends', SAYS.allInTrends2], ['pages-unread', SAYS.page1], ['own-copy', SAYS.ownCopy]]";
const after = "[['read', SAYS.read2], ['waiting', SAYS.waiting2], ['pages-unread', SAYS.page1], ['own-copy', SAYS.ownCopy]]";
const edits = [
  ['apps/web/test/STORY-108.saved-screen.test.tsx', `expect(await lines({ pages: [twoRows(), pictureOnly(2)] })).toEqual(`],
  ['apps/mobile/test/STORY-108.saved-screen.test.tsx', `expect(await lines({ pages: [twoRows(), pictureOnly(2)] }, look)).toEqual(`],
];

const out = [];
let failed = false;
for (const [file, call] of edits) {
  const text = readFileSync(resolve(root, file), 'utf8');
  const old = `${call}${before});`;
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once\n`); failed = true; continue; }
  out.push([file, text.replace(old, () => `${call}${after});`)]);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text] of out) {
  if (!check) writeFileSync(resolve(root, file), text);
  process.stdout.write(`${check ? 'ok' : 'amended'}: ${file}\n`);
}
if (check) process.stdout.write('nothing was changed\n');
