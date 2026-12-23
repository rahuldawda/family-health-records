#!/usr/bin/env node
// Amendment to a PROTECTED Maestro flow (S5-B8, STORY-028), after its first run at 320x640 in parallel parts (PR #114, run 51297504560, job 158474416743). A SCROLL AND WAIT ONLY: no assertion is dropped or changed.
// At font scale 2.0 on 320x640 the whose-button, title and tagline fill the screen, so the summary starts below the fold: "Assert id: summary is visible" waited 30 s for something a person would have to scroll to
// (at 1.0 it is on screen and the flow passed). The flow now scrolls to the "Out of range" heading (down and up, subflows/find-on-home.yaml), which is drawn only once the values have loaded, and then makes the
// same two assertions, `summary` and `summary-out` visible, followed by the same wait for `summary-loading` to be gone. This is done at both places where the flow waited for the summary.
// Precaution, not seen to fail: the four scrolls to a whole card stop at half of the card visible (visibilityPercentage 50), because with large text a card can be taller than the space above the pinned button,
// and then 100 percent is never reached. Also not seen to fail: an optional scroll to the unit, which can wrap below the value. The assertions after all of these are unchanged.
//
//   node docs/testing/s5-protected-amendments/amend-b8-android-summary-below-fold.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b8-android-summary-below-fold.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-028-health-summary.yaml';

const wait = (kind, id) => `- extendedWaitUntil:
    ${kind}:
      id: ${id}
    timeout: 30000
`;
const find = `- runFlow:
    file: subflows/find-on-home.yaml
    env:
      ID: summary-out-title
`;
const assertVisible = (id) => `- assertVisible:
    id: ${id}
`;

const edits = [
  [`${wait('visible', 'summary')}${wait('notVisible', 'summary-loading')}${wait('visible', 'summary-out')}`,
    `${find}${assertVisible('summary')}${assertVisible('summary-out')}${wait('notVisible', 'summary-loading')}`, 1],
  [`      text: "Showing: \${MANY_NAME}"
    timeout: 30000
${wait('visible', 'summary-out')}`, `      text: "Showing: \${MANY_NAME}"
    timeout: 30000
${find}${assertVisible('summary-out')}`, 1],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [old, neu, times] of edits) {
  const n = text.split(old).length - 1;
  if (n !== times) { process.stderr.write(`${file}: expected the old text ${times} time(s), found ${n}: ${JSON.stringify(old.slice(0, 80))}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => neu);
}
// the scrolls to a whole card
const card = /(- scrollUntilVisible:\n {4}element:\n {6}id: summary-card-\$\{MANY_(?:OUT|LATEST)_HIDDEN_CODE\}\n)/g;
const cards = (text.match(card) ?? []).length;
if (cards !== 4) { process.stderr.write(`${file}: expected 4 scrolls to a card, found ${cards}. Nothing was changed.\n`); process.exit(1); }
text = text.replace(card, (m) => `${m}    visibilityPercentage: 50\n`);
// the unit can wrap to the line under its value, below the fold at large text: scroll to it before it is asserted
const unit = `- assertVisible:
    id: summary-unit-\${OUT_CODE}
`;
if (text.split(unit).length !== 2) { process.stderr.write(`${file}: expected the unit assertion exactly once. Nothing was changed.\n`); process.exit(1); }
text = text.replace(unit, () => `- scrollUntilVisible:
    element:
      id: summary-unit-\${OUT_CODE}
    direction: DOWN
    timeout: 6000
    optional: true
${unit}`);
if (check) { process.stdout.write('ok: every old text is found as often as expected\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
