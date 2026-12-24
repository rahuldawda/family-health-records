#!/usr/bin/env node
// Amendment to PROTECTED flows (STORY-014), QA fast path: a wait only (24 Dec 2026).
// Design section 155: on "Check this value", "Yes", "No" and "More" become usable only when the picture stands in place, a moment after "loading" has gone. A tap on a button that is still
// off is lost without an error, and the flow then fails a later step. Each tap on one of the three now waits until that button is enabled. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-014-wait-for-enabled.mjs --check
//   node docs/testing/s5-protected-amendments/amend-014-wait-for-enabled.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
// the taps each flow has on the three buttons
const expected = {
  'e2e/mobile/STORY-014-value-review.yaml': { 'review-yes': 3, 'review-no': 1 },
  'e2e/mobile/STORY-014-value-review-calm.yaml': { 'review-more': 1 },
  'e2e/mobile/STORY-014-ai-and-rest.yaml': { 'review-yes': 1 },
};
const wait = (id) => `- extendedWaitUntil:\n    visible:\n      id: ${id}\n      enabled: true\n    timeout: 60000\n`;
const tap = /^- tapOn:\n {4}id: (review-yes|review-no|review-more)\n/gm;

// all files are read and counted before any is written
const out = [];
for (const [file, taps] of Object.entries(expected)) {
  const text = readFileSync(resolve(root, file), 'utf8');
  const found = {};
  let waiting = 0;
  const next = text.replace(tap, (all, id, at) => {
    found[id] = (found[id] ?? 0) + 1;
    if (text.slice(0, at).endsWith(wait(id))) waiting += 1;
    return wait(id) + all;
  });
  const same = Object.keys({ ...taps, ...found }).every((id) => taps[id] === found[id]);
  if (!same || waiting > 0) { process.stderr.write(`${file}: expected ${JSON.stringify(taps)} taps without the wait, found ${JSON.stringify(found)}, ${waiting} already waiting. Nothing was changed.\n`); process.exit(1); }
  out.push([file, next]);
}
if (check) { process.stdout.write('ok: every tap is found, none waits yet\n'); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
