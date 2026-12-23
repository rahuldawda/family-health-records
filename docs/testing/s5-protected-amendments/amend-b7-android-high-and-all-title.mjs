#!/usr/bin/env node
// Amendment to TWO PROTECTED Maestro flows (androidqa, 23 Dec 2026), S5-B7, for qa-lead approval: PR #105, job 158215551779 (bd6ab40), after amend-b7-android-table-sheet-calm.mjs was applied. Order and scroll only.
//  1. STORY-026-trend-chart, list view: `"High" is visible` fails although the app writes it as expected. The dump has the 15 Jun 2025 row's `trend-table-status-...-414-word` = "High" (the word is right) but the
//     row is cut by the tab bar (its range and "See on report" cells are not in the dump), so the exact-text assertion, which needs the element fully in view, fails. The rows of 14 Mar 2026 are both High and
//     come into view with the scroll to that date, so "High" is asserted after it, next to the date it belongs to. Same assertions, same words.
//  2. STORY-026-trend-chart-calm: the tap on `trends-more` DID open the full list (the dump shows `trends-list` with its rows), but `trends-all-title` is not in the dump: the page keeps the scroll position it had
//     on the presets (the "More tests" button was at the bottom), so the title is above the top of the window. The flow waits for the list, scrolls UP to the title, then waits for the title as before.
//
//   node docs/testing/s5-protected-amendments/amend-b7-android-high-and-all-title.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-android-high-and-all-title.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const A = 'e2e/mobile/STORY-026-trend-chart.yaml', C = 'e2e/mobile/STORY-026-trend-chart-calm.yaml';
const edits = [
  [A,
    '- assertVisible:\n    text: "Report range"\n- assertVisible:\n    text: "High"\n- scrollUntilVisible:\n    element:\n      text: "14 Mar 2026"\n    direction: DOWN\n    timeout: 15000\n- assertVisible:\n    text: "14 Mar 2026"\n',
    '- assertVisible:\n    text: "Report range"\n- scrollUntilVisible:\n    element:\n      text: "14 Mar 2026"\n    direction: DOWN\n    timeout: 15000\n- assertVisible:\n    text: "14 Mar 2026"\n# both 14 Mar 2026 values are High; the word is read in view with its date (the 2025 row above is cut by the tab bar)\n- assertVisible:\n    text: "High"\n', 1],
  [C,
    '- extendedWaitUntil:\n    visible:\n      id: trends-all-title\n    timeout: 15000\n',
    '# the page keeps its scroll position from the presets, so the title may be above the window: wait for the list, scroll up to the title\n- extendedWaitUntil:\n    visible:\n      id: trends-list\n    timeout: 15000\n- scrollUntilVisible:\n    element:\n      id: trends-all-title\n    direction: UP\n    timeout: 15000\n- extendedWaitUntil:\n    visible:\n      id: trends-all-title\n    timeout: 15000\n', 1],
];

const files = new Map();
for (const [f] of edits) if (!files.has(f)) files.set(f, readFileSync(resolve(root, f), 'utf8'));
const problems = edits.map(([f, old, , n]) => [f, old, n, files.get(f).split(old).length - 1]).filter(([, , n, got]) => got !== n).map(([f, old, n, got]) => `${f}: expected the old text ${n} time(s), found ${got}: ${old.split('\n').slice(0, 2).join(' ')}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found as expected\n'); process.exit(0); }
for (const [f, old, neu] of edits) files.set(f, files.get(f).split(old).join(neu));
for (const [f, text] of files) writeFileSync(resolve(root, f), text);
process.stdout.write(`amended ${[...files.keys()].join(', ')}\n`);
