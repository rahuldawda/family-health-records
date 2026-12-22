#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 23 Dec 2026), S5-B9, fast path (scroll only; the qa-lead to note): e2e/mobile/STORY-025-timeline.yaml asserts a row's date right after scrolling to
// its YEAR HEADING. Job 157912274334 (3855512): `Assert that "5 Jan 2024" is visible` FAILED (27 s) although the screen dump holds the node (id reports-row-date-... text=5 Jan 2024): the year heading was
// scrolled into view, the row under it is the last one on the 320x640 screen, clipped by the tab bar, and Maestro does not count a clipped element as visible ("10 Jul 2024" just above passed). The app
// renders the right text; the flow must scroll to the row. Each date line below gets `scrollUntilVisible` on that text in front of its assertVisible (it returns at once when the text is visible). Every assertion stays.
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
const file = 'e2e/mobile/STORY-025-timeline.yaml';
const texts = ['5 Jan 2024', '1 Mar 2016', 'No date'];
const edits = texts.map((t) => [`- assertVisible: "${t}"\n`, `- scrollUntilVisible:\n    element:\n      text: "${t}"\n    direction: DOWN\n    timeout: 20000\n- assertVisible: "${t}"\n`]);

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.map(([old]) => [old, text.split(old).length - 1]).filter(([, n]) => n !== 1).map(([old, n]) => `${file}: expected the old text exactly once, found ${n}: ${old.trim()}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
