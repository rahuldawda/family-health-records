#!/usr/bin/env node
// Amendment to three PROTECTED Maestro flows (S5-A11, STORY-014), after their first run on 320x640 (PR #125 at c4035b0c, job 158558951604) and the design ruling that followed: on VR-2 and VR-4 the answer buttons are
// never pinned (they follow the content), only the Undo message stays pinned while it shows, and every new value opens scrolled to the top. Needs that build.
// It only inserts steps; no existing line is changed or removed. Inserted: scrolls, and two assertions (marked ADDED below, qa-lead to approve):
//   (1) Calm: on opening VR-2 the confirm button is NOT on screen, so it is reached by scrolling (a pinned bar fails this); the required scroll before the existing `assertVisible review-yes` proves the id exists;
//   (2) Standard: after the first Yes the next value's name is on screen, so that the following `assertNotVisible` on the name cannot pass merely because the name is off it.
// On purpose nothing scrolls before the first look at the value's name, in either look, nor up to a new value: that the name is there when the screen opens is the rule under test.
// Undo: between Yes and Undo there is no scroll; the steps are lookups and one tap. Assumed from job 158558951604: a lookup under 0.1 s, a tap with its settle about 2 s, so well inside the 8 seconds.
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
const down = (id, centre = false) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: DOWN\n${centre ? '    centerElement: true\n' : ''}    timeout: 20000\n`;
// a button that is about to be tapped goes to the middle, clear of the edge and of the pinned Undo message
const reach = (id) => down(id, true);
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
    // VR-2: no scroll before the crop and the name
    [see('review-read-value'), down('review-read-value')],
    [see('review-read-unit'), down('review-read-unit')],
    [see('review-read-range'), down('review-read-range')],
    [see('review-read-unverified'), down('review-read-unverified')],
    [see('review-yes'), down('review-yes')],
    [see('review-no'), down('review-no')],
    [see('review-more'), down('review-more')],
    [copy('review-check-progress'), find('review-check-progress')],
    [tap('review-yes'), reach('review-yes')],
    // ADDED (2)
    [`- assertNotVisible:\n    id: review-read-name\n    text: "LDL cholesterol"\n`, see('review-read-name')],
    [tap('review-yes'), reach('review-yes')],
    [wait('review-progress'), find('review-progress')],
    [tap('review-yes'), reach('review-yes')],
    [tap('review-no'), reach('review-no')],
    [see('review-change-title'), typing('review-change-title')],
    [see('review-change-test'), typing('review-change-test')],
    [see('review-change-hint'), typing('review-change-hint')],
    [see('review-change-unit-mg/dL'), typing('review-change-unit-mg/dL')],
    [see('review-change-unit-mmol/L'), typing('review-change-unit-mmol/L')],
    [tap('review-change-value'), typing('review-change-value')],
    [see('review-change-value-error'), typing('review-change-value-error')],
    [tap('review-change-value'), typing('review-change-value')],
    [tap('review-change-unit-mg/dL'), typing('review-change-unit-mg/dL')],
    // the unreadable row is tapped: in the middle, clear of VR-1's pinned button and the message
    [wait('review-unreadable'), find('review-unreadable') + reach('review-unreadable')],
    [see('unreadable-line'), down('unreadable-line')],
    [tap('unreadable-test'), reach('unreadable-test')],
    [tap('unreadable-test-option-HBA1C'), typing('unreadable-test-option-HBA1C')],
    [tap('unreadable-value'), typing('unreadable-value')],
    [tap('unreadable-save'), typing('unreadable-save')],
  ],
  'e2e/mobile/STORY-014-value-review-calm.yaml': [
    [see('review-size'), find('review-size')],
    // ADDED (1), after the waits and after the name assert (so it cannot pass on a screen not yet drawn); nothing scrolls before the name
    [see('review-read-unverified'), no('review-yes') + down('review-read-unverified')],
    [see('review-yes'), down('review-yes')],
    [see('review-no'), down('review-no')],
    [tap('review-more'), reach('review-more')],
    [wait('review-skipped'), find('review-skipped')],
    [see('review-size'), find('review-size')],
  ],
  'e2e/mobile/STORY-014-ai-and-rest.yaml': [
    [tap('review-yes'), reach('review-yes')],
    [see('review-rest-next'), down('review-rest-next')],
    [see('review-rest-stop'), down('review-rest-stop')],
    [tap('review-rest-carry-on'), find('review-rest-carry-on')],
    [see('review-ai'), down('review-ai')],
    [see('review-read-unverified'), down('review-read-unverified')],
    [see('review-read-name'), find('review-read-name')],
    [see('review-yes'), down('review-yes')],
  ],
};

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
