#!/usr/bin/env node
// Amendment to THREE PROTECTED Maestro flows (androidqa, 23 Dec 2026), S5-B7, for qa-lead approval: PR #105, job 158173688823 (8746d6c), after amend-b7-android-scroll-details-legend.mjs was applied. Scroll and order only.
//  1. STORY-026-trend-chart, the list view: the table is up (`trend-table-1`) and the dump shows its header and the rows of 15 Jun 2024 and 15 Jun 2025, then the tab bar: the 14 Mar 2026 rows are further down the
//     page. The flow asserted "14 Mar 2026" first and "Date" and "Report range" (the header cells, now above the fold) after it. The asserts keep their words; the header cells and "High" (the 2025 row shows
//     it) are read where they are on screen, then the flow scrolls to "14 Mar 2026" and asserts it.
//  2. STORY-027-multi-marker, the Add a test sheet: `trend-add-row-LDL_C` is in the dump (the last row, above "Add"), yet scrollUntilVisible found nothing in 21 s: it needs the element 100% visible (the row is clipped
//     by the sheet's list, maxHeight 320) and it swipes at the middle of the screen, which is the dimmed backdrop and the sheet header, not the list. The flow now swipes the LIST, starting on a row in it
//     (the HDL_C row), which brings LDL_C fully into view, and taps it as before.
//  3. STORY-026-trend-chart-calm: the Calm chart screen has the Show as a list toggle (contract S5-B7, `trend-list-toggle-<n>`, "Show as a list", Standard and Calm), but it sits below the 320-high Calm chart:
//     the dump lists the chart's points, then the tab bar. The flow scrolls DOWN to it before the assertion. (The "not found" warnings of the earlier scrolls are Maestro's first tries; those steps passed.)
//
//   node docs/testing/s5-protected-amendments/amend-b7-android-table-sheet-calm.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-android-table-sheet-calm.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const A = 'e2e/mobile/STORY-026-trend-chart.yaml', B = 'e2e/mobile/STORY-027-multi-marker.yaml', C = 'e2e/mobile/STORY-026-trend-chart-calm.yaml';
const edits = [
  [A,
    '- assertVisible:\n    text: "14 Mar 2026"\n- assertVisible:\n    text: "High"\n- assertVisible:\n    text: "Date"\n- assertVisible:\n    text: "Report range"\n',
    '# the header and a status word are on screen first; the 14 Mar 2026 rows are further down\n- assertVisible:\n    text: "Date"\n- assertVisible:\n    text: "Report range"\n- assertVisible:\n    text: "High"\n- scrollUntilVisible:\n    element:\n      text: "14 Mar 2026"\n    direction: DOWN\n    timeout: 15000\n- assertVisible:\n    text: "14 Mar 2026"\n', 1],
  [B,
    '- scrollUntilVisible:\n    element:\n      id: trend-add-row-LDL_C\n    direction: DOWN\n    timeout: 6000\n    optional: true\n- scrollUntilVisible:\n    element:\n      id: trend-add-row-LDL_C\n    direction: UP\n    timeout: 15000\n',
    '# LDL_C is clipped at the bottom of the sheet\'s own list: swipe the list (from a row in it), not the screen\n- swipe:\n    from:\n      id: trend-add-row-HDL_C\n    direction: UP\n', 1],
  [C,
    '- assertVisible:\n    id: trend-list-toggle-1\n',
    '- scrollUntilVisible:\n    element:\n      id: trend-list-toggle-1\n    direction: DOWN\n    timeout: 15000\n- assertVisible:\n    id: trend-list-toggle-1\n', 1],
];

const files = new Map();
for (const [f] of edits) if (!files.has(f)) files.set(f, readFileSync(resolve(root, f), 'utf8'));
const problems = edits.map(([f, old, , n]) => [f, old, n, files.get(f).split(old).length - 1]).filter(([, , n, got]) => got !== n).map(([f, old, n, got]) => `${f}: expected the old text ${n} time(s), found ${got}: ${old.split('\n').slice(0, 2).join(' ')}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found as expected\n'); process.exit(0); }
for (const [f, old, neu] of edits) files.set(f, files.get(f).split(old).join(neu));
for (const [f, text] of files) writeFileSync(resolve(root, f), text);
process.stdout.write(`amended ${[...files.keys()].join(', ')}\n`);
