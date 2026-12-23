#!/usr/bin/env node
// Amendment to THREE PROTECTED Maestro flows (androidqa, 23 Dec 2026), S5-B9, fast path: waits, scrolls and one swipe; every assertion stays, and one is added.
// Job 158240403647, STORY-025-timeline: after `back` from a report, `reports-title` was never visible. The app is right: Back returns the list to the row that was opened (ReportsTab.tsx, onRowLayout), so the
// title and the person button are above the window (the screen dump shows the 2019 to undated rows). Nothing after that line has run on a device; read for the same class (320x640):
//   STORY-025: after `back`, wait for the list, check the opened row is there, scroll UP to the title, then to the very top before tapping the person button.
//   STORY-057: the same before the person button after `back`; scroll to sister's row before tapping it.
//   STORY-071: scroll to each Activity row before it is read or tapped (both directions), and back UP to the title before it is read.
//
//   node docs/testing/s5-protected-amendments/amend-b9-scroll-after-back.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-scroll-after-back.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const scroll = (selector, direction) => `- scrollUntilVisible:\n    element:\n      ${selector}\n    direction: ${direction}\n    timeout: 20000\n`;
const wait = (id) => `- extendedWaitUntil:\n    visible:\n      id: ${id}\n    timeout: 20000\n`;
// one more swipe towards the top: a button that is only just in the window can sit under the status bar, where a tap does not reach the app
const toTop = `${scroll('id: whose-button', 'UP')}# one more swipe to the very top: a button only just in the window can sit under the status bar, where a tap does not reach the app\n- swipe:\n    direction: DOWN\n`;
const whose = '- tapOn:\n    id: whose-button\n';

// each step: [old text, new text]; every old text must be found exactly once
const plan = [
  ['STORY-025-timeline', [
    [`- back\n${wait('reports-title')}`,
      `- back\n${wait('reports-list')}# Back returns the list to the report that was open, so the title and the person button are above the window\n- assertVisible: "1 Mar 2016"\n${scroll('id: reports-title', 'UP')}${wait('reports-title')}`],
    [whose, `${toTop}${whose}`],
  ]],
  ['STORY-057-report-screen', [
    [`- back\n${whose}`, `- back\n${wait('reports-list')}# Back returns the list to the report that was open, so the person button is above the window\n${toTop}${whose}`],
    ['- tapOn: "2 Feb 2025"\n', `${scroll('text: "2 Feb 2025"', 'DOWN')}- tapOn: "2 Feb 2025"\n`],
  ]],
  ['STORY-071-activity-reports', [
    ['- assertVisible: ".*added a lab report for .*"\n', `${scroll('text: ".*added a lab report for .*"', 'DOWN')}- assertVisible: ".*added a lab report for .*"\n`],
    ['- assertVisible: ".*added a report for .*"\n', `${scroll('text: ".*added a report for .*"', 'UP')}- assertVisible: ".*added a report for .*"\n`],
    ['- assertVisible:\n    id: "activity-deleted-.*"\n', `${scroll('id: "activity-deleted-.*"', 'DOWN')}- assertVisible:\n    id: "activity-deleted-.*"\n`],
    ['- tapOn:\n    id: "activity-link-.*"\n', `${scroll('id: "activity-link-.*"', 'DOWN')}- tapOn:\n    id: "activity-link-.*"\n`],
    [`- back\n${wait('activity-title')}`, `- back\n${wait('"activity-entry-.*"')}${scroll('id: activity-title', 'UP')}${wait('activity-title')}`],
    ['- tapOn: ".*added a report for .*"\n', `${scroll('text: ".*added a report for .*"', 'DOWN')}- tapOn: ".*added a report for .*"\n${scroll('id: activity-title', 'UP')}`],
  ]],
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
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, text] of out) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
