#!/usr/bin/env node
// OD-046 (owner, 25 Dec 2026): while a value waits, "Values to check" stands ABOVE the results on Home (web and Android, both looks). CHANGED EXPECTATIONS, by the qa-lead: six protected tests state the old
// order. Each new expectation is as strict as the old one: the same complete list in the same way, with the card moved before the results and nothing else moved, added or dropped.
//   - STORY-120.home-order and STORY-093.home-slots, web and Android: the card's place in the list.
//   - STORY-028-health-summary.yaml: the card was reached by searching down from the results. The flow now goes to the end of the summary (the box after it), checks there that the summary does not say the
//     waiting line a second time (at the card it would be checked where the line could never be), and reaches the card by searching UP.
//   - STORY-117-auto-accept.yaml (Standard, and Calm at 200%): one step ADDED. From the card a search downwards reaches the summary's first heading, which it could not if the card came after the results.
//
//   node docs/testing/s5-protected-amendments/amend-od046-home-check-card.mjs --check
//   node docs/testing/s5-protected-amendments/amend-od046-home-check-card.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');
const check = args.includes('--check');

const slotEdits = [
  [`Show Doctor, the emergency card, the values summary, "Values to check", the add-a-report button (STORY-120).`, `Show Doctor, the emergency card, "Values to check", the values summary, the add-a-report button (STORY-120, OD-046).`],
  [`  ['ShowDoctorSlot', 'show-doctor'], ['EmergencySlot', 'emergency'], ['SummarySlot', 'summary'], ['ValuesToCheckSlot', 'values-to-check'], ['AddReportFab', 'add-report'],`,
    `  ['ShowDoctorSlot', 'show-doctor'], ['EmergencySlot', 'emergency'], ['ValuesToCheckSlot', 'values-to-check'], ['SummarySlot', 'summary'], ['AddReportFab', 'add-report'],`],
  [`Show Doctor, emergency card, summary, Values to check, add a report'`, `Show Doctor, emergency card, Values to check, summary, add a report'`],
];

const files = {
  'apps/web/test/STORY-120.home-order.test.tsx': [
    [`what is said about the person, then the results', () => {`, `what is said about the person, Values to check, then the results', () => {`],
    [`['person-button', 'show-doctor', 'emergency', 'person-notices', 'people-failed', 'summary', 'values-to-check', 'fab', 'drop']`, `['person-button', 'show-doctor', 'emergency', 'person-notices', 'people-failed', 'values-to-check', 'summary', 'fab', 'drop']`],
    [`Calm: the emergency card first, then what is said, then the results', () => {`, `Calm: the emergency card first, then what is said, Values to check, then the results', () => {`],
    [`['emergency', 'person-notices', 'people-failed', 'summary', 'values-to-check', 'fab', 'footer']`, `['emergency', 'person-notices', 'people-failed', 'values-to-check', 'summary', 'fab', 'footer']`],
  ],
  'apps/mobile/test/STORY-120.home-order.test.tsx': [
    [`what is said about the person, the results, and the floating button last', () => {`, `what is said about the person, Values to check, the results, and the floating button last', () => {`],
    [`['update', 'person-button', 'show-doctor', 'emergency', 'person-notices', 'people-failed', 'summary', 'values-to-check', 'fab']`, `['update', 'person-button', 'show-doctor', 'emergency', 'person-notices', 'people-failed', 'values-to-check', 'summary', 'fab']`],
    [`Calm: the emergency card first, then what is said, the results and "Add a report"', () => {`, `Calm: the emergency card first, then what is said, Values to check, the results and "Add a report"', () => {`],
    [`['update', 'emergency', 'person-notices', 'people-failed', 'summary', 'values-to-check', 'fab', 'footer']`, `['update', 'emergency', 'person-notices', 'people-failed', 'values-to-check', 'summary', 'fab', 'footer']`],
  ],
  'apps/web/test/STORY-093.home-slots.test.tsx': slotEdits,
  'apps/mobile/test/STORY-093.home-slots.test.tsx': slotEdits,
  'e2e/mobile/STORY-028-health-summary.yaml': [
    [`# the values still waiting are said on the Values to check card (S5-A11), not shown; the summary does not say it a second time
- scrollUntilVisible:
    element:
      id: review-card-count
    direction: DOWN
    timeout: 120000
- assertVisible:
    id: review-card-count
    text: "1 value to check"
- assertNotVisible:
    id: summary-waiting-more
`, `# the values still waiting are said on the Values to check card (S5-A11), not shown; the summary does not say it a second time. Its line would end the summary, so look there: at the box that follows it
- scrollUntilVisible:
    element:
      id: home-pages
    direction: DOWN
    timeout: 120000
- assertNotVisible:
    id: summary-waiting-more
# OD-046: the card stands above the results
- scrollUntilVisible:
    element:
      id: review-card-count
    direction: UP
    speed: 90
    timeout: 120000
- assertVisible:
    id: review-card-count
    text: "1 value to check"
`],
  ],
  'e2e/mobile/STORY-117-auto-accept.yaml': [
    [`- assertVisible:
    id: review-card-count
    text: "1 value to check"
- tapOn:
    id: review-card-check
`, `- assertVisible:
    id: review-card-count
    text: "1 value to check"
# OD-046: the card stands above the results. From the card a search downwards reaches the summary's first heading; it could not if the card came after the results
- scrollUntilVisible:
    element:
      id: summary-out-title
    direction: DOWN
    timeout: 60000
- scrollUntilVisible:
    element:
      id: review-card-check
    direction: UP
    timeout: 60000
- tapOn:
    id: review-card-check
`],
  ],
};

const out = {};
let bad = false;
let count = 0;
for (const [file, edits] of Object.entries(files)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to] of edits) {
    const n = text.split(from).length - 1;
    if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}: ${from}\n`); bad = true; continue; }
    text = text.replace(from, () => to);
    count++;
  }
  out[file] = text;
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: ${count} old texts, each found exactly once, in ${Object.keys(out).length} files\n`); process.exit(0); }
for (const [file, text] of Object.entries(out)) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
