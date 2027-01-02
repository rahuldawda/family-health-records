#!/usr/bin/env node
// Amendment to ONE PROTECTED S5-A5 test, for STORY-126 (android-qa, 2 Jan 2027). NOT applied: the team lead applies it.
// The engines report has one more part that has to be there, `pictures` (docs/testing/STORY-126-android-picture-check.md; gate: scripts/ci/check-pictures.mjs, own test: check-pictures.test.mjs). The good
// report of the protected test has no such part, so without this every case in it that expects a pass fails. Nothing is loosened: the good report gets the part, and the list of parts that must not be missing
// gets one more name. An assertion is added; none is taken away or changed.
//
//   node docs/testing/s5-protected-amendments/amend-126-pictures-part.mjs --check
//   node docs/testing/s5-protected-amendments/amend-126-pictures-part.mjs --print   the amended text on stdout, nothing is written
//   node docs/testing/s5-protected-amendments/amend-126-pictures-part.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'scripts/ci/check-engines-report.test.mjs';
const path = resolve(import.meta.dirname, '../../..', file);
const edits = [
  ['const good = () => ({\n  report: {\n', `// STORY-126: Android's picture code with a good, a damaged and a cancelled picture (its own cases are in check-pictures.test.mjs)
const SCAN = { answer: 'ok', notOptimised: false, pageCount: 1, bytesBefore: 1480000, bytesAfter: 620000, ms: 2500, pictureMs: [900], longestJsBlockMs: 300, look: null, pictures: [{ grey: true, width: 2479, height: 3508, bytes: 1479000, toWidth: 2066, toHeight: 2924, toBytes: 619000, jpeg: true, same: false }] };
const PICTURES = {
  good: { ...SCAN, look: { isolated: true, colourSpread: 0, tileShift: 1.2 } }, secondPass: 'nothing_to_shrink', goodAfterDamaged: SCAN, slow: { ...SCAN, pictureMs: [2000] }, goodAfterCancelled: SCAN,
  damaged: { ...SCAN, pageCount: 2, pictureMs: [900, 800], pictures: [{ ...SCAN.pictures[0], same: true }, { ...SCAN.pictures[0], grey: false }] },
  cancelled: { answer: 'timeout', picture: 'timeout', pictureStarted: true, finishedFirst: false, cancelledAfterMs: 800, answerMs: 60, longestJsBlockMs: 200 },
  processes: { looksWhileCancelling: 9, serviceSeenWhileCancelling: 5, filesWhileCancelling: 1, looksAfterCancel: 14, serviceLeftAfterCancel: 0, filesLeftAfterCancel: 0, serviceLingeredMs: 90, names: ['dev.fhr.app'], processes: 20, peakMb: { good: 120, slow: 190 } },
};
const good = () => ({
  report: {
    pictures: structuredClone(PICTURES),
`],
  ["['smoke', 'h1', 'fixtures', 'timing', 'memory', 'caps']) assert.equal(run(", "['smoke', 'h1', 'fixtures', 'timing', 'memory', 'caps', 'pictures']) assert.equal(run("],
];

let text = readFileSync(path, 'utf8');
for (const [old] of edits) {
  const found = text.split(old).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected the old text once, found ${found}. Nothing was changed.\n`); process.exit(1); }
}
if (process.argv.includes('--check')) { process.stdout.write(`ok: the ${edits.length} old texts are found exactly once\n`); process.exit(0); }
for (const [old, neu] of edits) text = text.replace(old, () => neu);
if (process.argv.includes('--print')) { process.stdout.write(text); process.exit(0); }
writeFileSync(path, text);
process.stdout.write(`amended ${file}\n`);
