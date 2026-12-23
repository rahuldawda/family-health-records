#!/usr/bin/env node
// Amendment to EIGHT Maestro flows (androidqa, 23 Dec 2026), S5-A8 and S5-A9, fast path (four STORY-011 flows are protected; the four STORY-009 flows are not on the protected lists): scrolls and one wait are added. No assertion, value, tap target or driver check is changed or removed.
// From reading the flows against UploadReview.tsx, frame.tsx, ReviewParts.tsx and RepeatWarning.tsx at 320x640 (none of these lines has run on a device). Two facts decide it: `scrollUntilVisible` is satisfied by
// any sliver of an element (the reported bounds are clipped to the scroll view: job 158314513194 tapped upload-date at y=16), so (1) a sliver of a block says nothing about what is lower in it, and (2) a
// control reached by scrolling UP can stop under the status bar. And a text outside the window is not found at all.
//   name-banner: scroll to each banner control before it is read or tapped.
//   name-banner, calm, font-scale: after "keep", the line that replaces the banner can be above the window: find it from the title down.
//   calm-empty: the Bill row was reached by scrolling UP: reach it from the title down.
//   STORY-009 warning-shown, trash, calm: scroll to the reason under the warning before reading it.
//   STORY-009 warning-shown: Save report scrolls the page to the warning (UploadReview.tsx, toWarning), so the title is read after scrolling up to it.
//   STORY-009 calm, font-scale: reach "Skip" from the title down before tapping it.
//
//   node docs/testing/s5-protected-amendments/amend-a8-a9-layout-audit.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-a9-layout-audit.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const to = (id) => `- runFlow:\n    file: subflows/scroll-to.yaml\n    env:\n      ID: ${id}\n`;
// up to the page title, then down to the element, so it comes in from the bottom and not under the status bar
const fromTitle = (id) => `- scrollUntilVisible:\n    element:\n      id: upload-review-title\n    direction: UP\n    timeout: 30000\n${to(id)}`;
const see = (id) => `- assertVisible:\n    id: ${id}\n`;
const tap = (id) => `- tapOn:\n    id: ${id}\n`;
const waitKept = '- extendedWaitUntil:\n    visible:\n      id: upload-name-kept\n';

// each step: [old text, new text]; every old text must be found exactly once in the file as it is when the step is reached
const before = (old, added) => [old, `${added}${old}`];
const keptStep = before(waitKept, fromTitle('upload-name-kept'));
const reasonStep = before(`${see('upload-save-reason')}    text: \${REASON}\n`, to('upload-save-reason'));
const skipStep = before(tap('upload-repeat-skip'), fromTitle('upload-repeat-skip'));
const plan = [
  ['STORY-011-name-banner', [
    before(`${see('upload-name-text')}    text: \${BANNER_RE}\n`, to('upload-name-text')),
    before(`${see('upload-name-keep')}    text: \${KEEP_BUTTON}\n`, to('upload-name-keep')),
    before(see('upload-name-change'), to('upload-name-change')),
    before(tap('upload-name-keep'), to('upload-name-keep')),
    keptStep,
  ]],
  ['STORY-011-calm', [keptStep]],
  ['STORY-011-font-scale', [keptStep]],
  ['STORY-011-calm-empty', [
    [`- scrollUntilVisible:\n    element:\n      id: upload-type-option-bill\n    direction: UP\n    timeout: 15000\n`, fromTitle('upload-type-option-bill')],
  ]],
  ['STORY-009-warning-shown', [
    reasonStep,
    [`${tap('upload-save')}${see('upload-review-title')}${see('upload-repeat-same')}`,
      `${tap('upload-save')}# Save report takes the page to the warning; wait for it, then look for the title above\n- extendedWaitUntil:\n    visible:\n      id: upload-repeat-same\n    timeout: 10000\n- scrollUntilVisible:\n    element:\n      id: upload-review-title\n    direction: UP\n    timeout: 30000\n${see('upload-review-title')}${to('upload-repeat-same')}${see('upload-repeat-same')}`],
  ]],
  ['STORY-009-trash', [reasonStep]],
  ['STORY-009-calm', [reasonStep, skipStep]],
  ['STORY-009-font-scale', [skipStep]],
];

const problems = [];
const out = [];
for (const [name, steps] of plan) {
  const file = `e2e/mobile/${name}.yaml`;
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [old, neu] of steps) {
    const n = text.split(old).length - 1;
    if (n !== 1) { problems.push(`${file}: expected ${JSON.stringify(old)} once, found ${n}`); break; }
    text = text.replace(old, () => neu);
  }
  out.push([file, text]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once in ${out.length} files\n`); process.exit(0); }
for (const [file, text] of out) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
