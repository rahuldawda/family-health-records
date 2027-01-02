#!/usr/bin/env node
// Amendment for the Android flows (Maestro) of the new look, by android-qa: what amend-s132-flows.mjs does not cover. Left unapplied; the team lead applies it AFTER amend-s132-flows.mjs, with the code of STORY-132 and STORY-134.
// Every entry says whether it is a step (the way through the app, or a wait) or a CHANGED ASSERTION, which the qa-lead has to agree to.
//   STEP        STORY-013, STORY-014 (4 flows): the page that checks a whole report (STORY-134) comes before the screens with one value each: subflows/check-one-by-one.yaml. Back from a value leads to that page first.
//   ASSERTION   STORY-014 VR-4: the form of a row that could not be read is the one form of STORY-134: a test of the list is chosen after "Choose a test from the list", the unit too; there is no line "Type it in from the paper."
//   ASSERTION   STORY-013: "Check them" with one report that waits opens its page; the count is in the title of that page.
//
//   node docs/testing/s5-protected-amendments/amend-s134-flows.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s134-flows.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const START = '- tapOn:\n    id: review-start\n';
/** From the list of reports to the first value that waits. */
const START_ONE = `${START}# the page of the whole report comes first (STORY-134)\n- runFlow:\n    file: subflows/check-one-by-one.yaml\n`;
const BACK = '- tapOn:\n    id: review-check-back\n';
/** From a value to the list of reports: over the page of the report. */
const BACK_TO_LIST = `${BACK}# back to the page of the whole report, then to the list (STORY-134)\n- extendedWaitUntil:\n    visible:\n      id: check-title\n    timeout: 30000\n- tapOn:\n    id: check-back\n`;

// [file, [[old, new, how often the old text is in the file]]]; applied in order
const PLAN = [
  ['e2e/mobile/STORY-013-routing.yaml', [
    ['- extendedWaitUntil:\n    visible:\n      id: review-start\n    timeout: 30000\n- assertVisible:\n    id: review-title\n    text: "${WAITING_COUNT} values to check"',
      '# one report waits, so its page opens at once, with the count in its title (STORY-134)\n- extendedWaitUntil:\n    visible:\n      id: check-title\n      text: "${WAITING_COUNT} values to check"\n    timeout: 30000\n- assertNotVisible:\n    id: review-title', 1],
  ]],
  ['e2e/mobile/STORY-014-ai-and-rest.yaml', [
    [START, START_ONE, 1],
    [BACK, BACK_TO_LIST, 1],
  ]],
  ['e2e/mobile/STORY-014-value-review-calm.yaml', [
    [START, START_ONE, 1],
    [BACK, BACK_TO_LIST, 1],
  ]],
  ['e2e/mobile/STORY-014-notices-open.yaml', [
    [START, START_ONE, 1],
  ]],
  ['e2e/mobile/STORY-014-value-review.yaml', [
    [START, START_ONE, 3],
    [BACK, BACK_TO_LIST, 2],
    ['- scrollUntilVisible:\n    element:\n      id: unreadable-line\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: unreadable-line\n    text: "Type it in from the paper."\n', '', 1],
    ['- scrollUntilVisible:\n    element:\n      id: unreadable-test\n    direction: DOWN\n    centerElement: true\n    timeout: 20000\n- tapOn:\n    id: unreadable-test\n',
      '# the printed name is kept unless a test of the list is chosen (STORY-134)\n- scrollUntilVisible:\n    element:\n      id: unreadable-choose\n    direction: DOWN\n    centerElement: true\n    timeout: 20000\n- tapOn:\n    id: unreadable-choose\n- scrollUntilVisible:\n    element:\n      id: unreadable-test\n    direction: DOWN\n    centerElement: true\n    timeout: 20000\n- tapOn:\n    id: unreadable-test\n', 1],
    ['- inputText: "6.2"\n', '- inputText: "6.2"\n- runFlow:\n    file: subflows/find-above-keyboard.yaml\n    env:\n      ID: unreadable-unit-%\n- tapOn:\n    id: unreadable-unit-%\n', 1],
  ]],
];

const out = [];
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  // a file is done when it has every new text that is not empty
  if (subs.every(([, to]) => to !== '' && text.includes(to)) || (subs.some(([, to]) => to === '') && subs.filter(([, to]) => to !== '').every(([, to]) => text.includes(to)))) { out.push([path, null, file]); continue; }
  for (const [from, to, times] of subs) {
    const found = text.split(from).length - 1;
    if (found !== times) { process.stderr.write(`${file}: expected ${JSON.stringify(from.slice(0, 120))} ${times} times, found it ${found} times; nothing written\n`); process.exit(1); }
    text = text.split(from).join(to);
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (text !== null && !check) writeFileSync(path, text);
  process.stdout.write(`${text === null ? 'already applied' : check ? 'would change' : 'changed'} ${file}\n`);
}
