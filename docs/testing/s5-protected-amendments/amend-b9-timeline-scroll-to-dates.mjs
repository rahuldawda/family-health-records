#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 23 Dec 2026), S5-B9, fast path (scroll only; the qa-lead to note): e2e/mobile/STORY-025-timeline.yaml asserts a row's date right after scrolling to
// its YEAR HEADING. Job 157912274334 (3855512): `Assert that "5 Jan 2024" is visible` FAILED (27 s) although the screen dump holds the node (id reports-row-date-... text=5 Jan 2024): the year heading was
// scrolled into view, the row under it is the last one on the 320x640 screen, clipped by the tab bar, and Maestro does not count a clipped element as visible ("10 Jul 2024" just above passed). The app
// renders the right text; the flow must scroll to the row. EXTENDED (team lead): every text or date assertion of STORY-025-timeline and the bottom-of-screen ids of STORY-057-report-screen get the same scroll. Each such line gets `scrollUntilVisible` on that text in front of its assertVisible (it returns at once when the text is visible). Every assertion stays.
//
//   node docs/testing/s5-protected-amendments/amend-b9-timeline-scroll-to-dates.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-timeline-scroll-to-dates.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');
const sc = (el) => `- scrollUntilVisible:\n    element:\n      ${el}\n    direction: DOWN\n    timeout: 20000\n`;
const byText = (t) => [`- assertVisible: "${t}"\n`, sc(`text: "${t}"`) + `- assertVisible: "${t}"\n`];
const byId = (id) => [`- assertVisible:\n    id: ${id}\n`, sc(`id: ${id}`) + `- assertVisible:\n    id: ${id}\n`];
const plan = [
  ['e2e/mobile/STORY-025-timeline.yaml', ['14 Jun 2026', '10 Jul 2024', '5 Jan 2024', '1 Mar 2016', 'Undated', 'No date', '.*2 Feb 2025.*'].map(byText).concat(['report-pages', 'report-removed-pages'].map(byId))],
  ['e2e/mobile/STORY-057-report-screen.yaml', [byText('Lab report, 14 Jun 2026'), ...['report-values-line', 'disclaimer-footer'].map(byId)]],
];

const problems = [];
const out = [];
for (const [file, edits] of plan) {
  const text = readFileSync(resolve(root, file), 'utf8');
  for (const [old] of edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${file}: expected the old text exactly once, found ${n}: ${old.trim().split('\n').join(' ')}`); }
  out.push([file, edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text)]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, t] of out) writeFileSync(resolve(root, file), t);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
