#!/usr/bin/env node
// Scroll fix to TWO PROTECTED Android flows (STORY-028, team lead, 23 Dec 2026; fast path: steps only, no assertion changes).
// "Scroll up until the person button is visible" can end with the button half under the status bar (bounds y 0 to 26 in job 158901862708), where a tap does not reach the app, so the list never
// opened. STORY-025-timeline and STORY-057-report-screen already pull once more to the very top for this reason; the same step is added before the three taps here.
//
//   node docs/testing/s5-protected-amendments/amend-s028-swipe-to-top.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s028-swipe-to-top.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const files = [['e2e/mobile/STORY-028-health-summary.yaml', 2], ['e2e/mobile/STORY-028-health-summary-calm.yaml', 1]];
const spot = /(- scrollUntilVisible:\n {4}element:\n {6}id: whose-button\n {4}direction: UP\n(?: {4}[a-z]+: \d+\n)+)(- tapOn:\n {4}id: whose-button\n)/g;
const step = '# one more swipe to the very top: a button only just in the window can sit under the status bar, where a tap does not reach the app\n- swipe:\n    direction: DOWN\n';
const out = [];
for (const [name, times] of files) {
  const text = readFileSync(resolve(root, name), 'utf8');
  const found = [...text.matchAll(spot)].length;
  if (found !== times) {
    process.stderr.write(`${name}: expected ${times} place(s), found ${found}. Nothing was changed.\n`);
    process.exit(1);
  }
  out.push([name, text.replace(spot, (_, scroll, tap) => scroll + step + tap)]);
}
if (process.argv.includes('--check')) process.stdout.write('ok: 3 places in 2 files\n');
else for (const [name, text] of out) {
  writeFileSync(resolve(root, name), text);
  process.stdout.write(`amended ${name}\n`);
}
