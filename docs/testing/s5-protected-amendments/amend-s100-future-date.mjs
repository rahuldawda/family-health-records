#!/usr/bin/env node
// Amendment for STORY-100 on Android: test data only, no assertion changes (fast path, team lead, 31 Dec 2026).
// The flow typed "1 1 <next year>" as a date in the future, with the year of the runner's clock (UTC). The app counts days in India, where 1 January has begun from 18:30 UTC on
// 31 December: the date was today, and the app rightly asked for an adult (job 164180406762, 31 Dec 2026, 19:24 UTC). 31 December of next year is in the future on every clock.
//
//   node docs/testing/s5-protected-amendments/amend-s100-future-date.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s100-future-date.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'e2e/mobile/STORY-100-about-you.yaml';
const EDITS = [
  ["# a date in the future: next year, computed on the runner's clock so the flow does not age\n",
    "# a date in the future: the last day of next year on the runner's clock, so the flow does not age (1 January can be today: the app counts in India's days, the runner in UTC)\n"],
  ['- inputText: "1 1 ${output.nextYear}"\n', '- inputText: "31 12 ${output.nextYear}"\n'],
];

const before = readFileSync(resolve(root, FILE), 'utf8');
let text = before;
for (const [from, to] of EDITS) {
  if (text.includes(to)) continue;
  const found = text.split(from).length - 1;
  if (found !== 1) { process.stderr.write(`${FILE}: expected the old text once, found it ${found} times: ${from}\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (text === before) { process.stdout.write('already applied\n'); process.exit(0); }
if (!check) writeFileSync(resolve(root, FILE), text);
process.stdout.write(`${check ? 'would change' : 'changed'} ${FILE}\n`);
