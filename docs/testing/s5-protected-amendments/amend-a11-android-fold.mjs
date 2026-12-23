#!/usr/bin/env node
// Amendment to three PROTECTED Maestro flows (S5-A11, STORY-014), after their first run on 320x640 (PR #125 at c4035b0c, job 158558951604). SCROLL ONLY: it only inserts steps. No existing line is changed or removed.
// VR-1 and VR-2 are one scrolling column above pinned buttons (contract S5-A11.md section 7), so the progress line, what was read and more can be out of view. Each such element is brought into view before it is
// asserted or tapped (subflows/find-on-screen.yaml, both directions; find-above-keyboard.yaml where the keyboard is open). Before "Yes, it matches" the value's name is scrolled to the middle of the screen, so
// that the `assertNotVisible` on that name afterwards looks at a place that is on screen and cannot pass just because the name is off it; it also keeps the Undo steps inside the 8 seconds of the snackbar.
//
//   node docs/testing/s5-protected-amendments/amend-a11-android-fold.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-android-fold.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const sub = (file, id) => `- runFlow:\n    file: subflows/${file}.yaml\n    env:\n      ID: ${id}\n`;
const find = (id) => sub('find-on-screen', id);
const typing = (id) => sub('find-above-keyboard', id);
const middle = (id) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: DOWN\n    centerElement: true\n    timeout: 20000\n    optional: true\n`;
const see = (id) => `- assertVisible:\n    id: ${id}\n`;
const no = (id) => `- assertNotVisible:\n    id: ${id}\n`;
const tap = (id) => `- tapOn:\n    id: ${id}\n`;
const wait = (id) => `- extendedWaitUntil:\n    visible:\n      id: ${id}\n`;
const copy = (id) => `- copyTextFrom:\n    id: ${id}\n`;

// [the step the insertion goes before, what is inserted]; the steps are looked for in this order, each after the one before
const files = {
  'e2e/mobile/STORY-014-value-review.yaml': [
    [see('review-size'), find('review-size')],
    [see('review-report-${DOC_A_ID}'), find('review-report-${DOC_A_ID}')],
    [see('review-progress'), find('review-progress')],
    [see('review-unreadable'), find('review-unreadable')],
    [see('disclaimer-footer'), find('disclaimer-footer')],
    [see('review-crop'), find('review-crop')],
    [see('review-read-name'), find('review-read-name')],
    [see('review-read-value'), find('review-read-value')],
    [see('review-read-unit'), find('review-read-unit')],
    [see('review-read-range'), find('review-read-range')],
    [see('review-read-unverified'), find('review-read-unverified')],
    [no('review-ai'), find('review-read-name')],
    [copy('review-check-progress'), find('review-check-progress')],
    // name in the middle, then Yes
    [tap('review-yes'), middle('review-read-name')],
    [see('review-check-progress'), find('review-check-progress')],
    [wait('review-progress'), find('review-progress')],
    [copy('review-read-name'), find('review-read-name')],
    [`- assertVisible:\n    id: review-read-name\n    text: "\${maestro.copiedText}"\n`, find('review-read-name')],
    [see('review-change-title'), typing('review-change-title')],
    [see('review-change-test'), typing('review-change-test')],
    [see('review-change-hint'), typing('review-change-hint')],
    [see('review-change-unit-mg/dL'), typing('review-change-unit-mg/dL')],
    [see('review-change-unit-mmol/L'), typing('review-change-unit-mmol/L')],
    [tap('review-change-value'), typing('review-change-value')],
    [see('review-change-value-error'), typing('review-change-value-error')],
    [tap('review-change-value'), typing('review-change-value')],
    [tap('review-change-unit-mg/dL'), typing('review-change-unit-mg/dL')],
    // the unreadable row is tapped: in the middle, clear of the pinned button and the snackbar
    [wait('review-unreadable'), find('review-unreadable') + middle('review-unreadable')],
    [see('unreadable-line'), find('unreadable-line')],
    [tap('unreadable-test'), find('unreadable-test')],
    [tap('unreadable-test-option-HBA1C'), typing('unreadable-test-option-HBA1C')],
    [tap('unreadable-value'), typing('unreadable-value')],
  ],
  'e2e/mobile/STORY-014-value-review-calm.yaml': [
    [see('review-size'), find('review-size')],
    [see('review-read-name'), find('review-read-name')],
    [see('review-read-unverified'), find('review-read-unverified')],
    // after "Skip for now" the screen changes in place and keeps its scroll position: the title is above it
    [`- tapOn:\n    id: review-check-back\n`, ''],
    [wait('review-skipped'), find('review-skipped')],
    [see('review-size'), find('review-size')],
  ],
  'e2e/mobile/STORY-014-ai-and-rest.yaml': [
    [see('review-read-name'), find('review-read-name')],
    [see('review-rest-next'), find('review-rest-next')],
    [see('review-rest-stop'), find('review-rest-stop')],
    [tap('review-rest-carry-on'), find('review-rest-carry-on')],
    [see('review-ai'), find('review-ai')],
    [see('review-read-unverified'), find('review-read-unverified')],
    [see('review-read-name'), find('review-read-name')],
  ],
};
// the Calm "skip" step: find the title again before the existing wait for it
files['e2e/mobile/STORY-014-value-review-calm.yaml'][3] = [`- extendedWaitUntil:\n    visible:\n      id: review-check-title\n    timeout: 30000\n- tapOn:\n    id: review-check-back\n`, find('review-check-title')];

const out = [];
for (const [file, edits] of Object.entries(files)) {
  const text = readFileSync(resolve(root, file), 'utf8');
  if (text.includes('subflows/find-on-screen.yaml')) { process.stderr.write(`${file}: already amended. Nothing was changed.\n`); process.exit(1); }
  let done = '';
  let rest = text;
  for (const [anchor, insert] of edits) {
    const at = rest.indexOf(anchor);
    if (at < 0) { process.stderr.write(`${file}: step not found (in order): ${JSON.stringify(anchor)}. Nothing was changed.\n`); process.exit(1); }
    done += rest.slice(0, at) + insert + anchor;
    rest = rest.slice(at + anchor.length);
  }
  out.push([file, done + rest]);
}
if (check) { process.stdout.write('ok: every step is found, in order\n'); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
