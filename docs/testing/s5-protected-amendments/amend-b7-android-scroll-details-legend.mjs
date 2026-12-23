#!/usr/bin/env node
// Amendment to THREE PROTECTED Maestro flows (androidqa, 23 Dec 2026), S5-B7 on the merged tree, for qa-lead approval: PR #105, job 158127073700 (eb973c1), after amend-b7-android-scroll-to-rows.mjs was applied (f1251f5).
// What the dumps of that run show (320x640 screen, font scale 1.3), all of it content that is rendered but off screen, or scrolled off by our own earlier scroll:
//  - STORY-026-trend-chart: the point-details sheet lists two values; the second's lab line (".*Second Lab.*") is below the sheet's fold (the dump holds the first value's lab and the second value's range, then nothing).
//    The sheet is a ScrollView (PointDetails.tsx, maxHeight 90%), so the flow scrolls to it; then back UP to the Close button, and DOWN to the "Show as list" toggle which sits after the chart and legend.
//  - STORY-027-multi-marker: the chart is up (trend-chart-1) but `trend-legend-1-CHOL_TOTAL` is not in the dump: the legend View is rendered after the chart, Earlier/Later and the band text (TrendChart.tsx) and
//    is below the fold. The flow scrolls DOWN to each legend row and to the list toggle before using them.
//  - STORY-026-trend-chart-calm: the previous amendment scrolls DOWN to "More tests"; the next step taps the Cholesterol preset, which is now above the fold (job: "Element not found: trends-preset-cholesterol"
//    while the preset exists on the page). The flow scrolls back UP to it first.
//  - Added on 23 Dec 2026 (no CI round spent): the "Add a test" sheet lists the tests in its own ScrollView (AddTest.tsx, maxHeight 320), so its rows (HDL_C, HBA1C, LDL_C) may be out of view, and which way depends on
//    where the last pick left the list: those taps, the `trend-add` taps, Calm's `trend-more`, and the Back buttons (after a scroll down the title row is above the fold) scroll DOWN, and UP if that fails. In
//    the list view the first row ("Jun 2014") is looked for the same way.
// scrollUntilVisible returns at once when the element is already in view. Every assertion stays.
//
//   node docs/testing/s5-protected-amendments/amend-b7-android-scroll-details-legend.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-android-scroll-details-legend.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const scroll = (sel, dir = 'DOWN') => `- scrollUntilVisible:\n    element:\n${sel}\n    direction: ${dir}\n    timeout: 15000\n`;
const byId = (id) => `      id: ${id}`;
const byText = (t) => `      text: "${t}"`;
const tap = (id) => `- tapOn:\n    id: ${id}\n`;
const vis = (id, extra = '') => `- assertVisible:\n    id: ${id}\n${extra}`;
// both directions: the first try is optional (it times out quietly when the element is on the other side), the second is the one that must find it
const both = (id, first = 'DOWN') => `- scrollUntilVisible:\n    element:\n${byId(id)}\n    direction: ${first}\n    timeout: 6000\n    optional: true\n${scroll(byId(id), first === 'DOWN' ? 'UP' : 'DOWN')}`;
const A = 'e2e/mobile/STORY-026-trend-chart.yaml', B = 'e2e/mobile/STORY-027-multi-marker.yaml', C = 'e2e/mobile/STORY-026-trend-chart-calm.yaml';
// [file, old text, new text, how many times the old text occurs]
const edits = [
  [A, '- assertVisible: ".*Second Lab.*"\n', `${scroll(byText('.*Second Lab.*'))}- assertVisible: ".*Second Lab.*"\n`, 1],
  [A, tap('trend-details-close'), `${scroll(byId('trend-details-close'), 'UP')}${tap('trend-details-close')}`, 1],
  [A, `${tap('trend-list-toggle-1')}- extendedWaitUntil:\n    visible:\n      id: trend-table-1\n`, `${scroll(byId('trend-list-toggle-1'))}${tap('trend-list-toggle-1')}- extendedWaitUntil:\n    visible:\n      id: trend-table-1\n`, 1],
  [B, `${vis('trend-legend-1-CHOL_TOTAL')}# add HDL, then LDL\n`, `${scroll(byId('trend-legend-1-CHOL_TOTAL'))}${vis('trend-legend-1-CHOL_TOTAL')}# add HDL, then LDL\n`, 1],
  [B, vis('trend-legend-1-CHOL_TOTAL', '    text: ".*otal cholesterol.*"\n'), `${scroll(byId('trend-legend-1-CHOL_TOTAL'))}${vis('trend-legend-1-CHOL_TOTAL', '    text: ".*otal cholesterol.*"\n')}`, 1],
  [B, vis('trend-legend-1-LDL_C', '    text: ".*LDL cholesterol.*"\n'), `${scroll(byId('trend-legend-1-LDL_C'))}${vis('trend-legend-1-LDL_C', '    text: ".*LDL cholesterol.*"\n')}`, 1],
  [B, `${tap('trend-list-toggle-1')}- extendedWaitUntil:\n    visible:\n      id: trend-table-1\n`, `${scroll(byId('trend-list-toggle-1'))}${tap('trend-list-toggle-1')}- extendedWaitUntil:\n    visible:\n      id: trend-table-1\n`, 1],
  [C, tap('trends-preset-cholesterol'), `${scroll(byId('trends-preset-cholesterol'), 'UP')}${tap('trends-preset-cholesterol')}`, 1],
  [B, tap('trend-add'), `${both('trend-add')}${tap('trend-add')}`, 2],
  [B, tap('trend-add-row-HDL_C'), `${both('trend-add-row-HDL_C')}${tap('trend-add-row-HDL_C')}`, 1],
  [B, tap('trend-add-row-HBA1C'), `${both('trend-add-row-HBA1C')}${tap('trend-add-row-HBA1C')}`, 1],
  [B, tap('trend-add-row-LDL_C'), `${both('trend-add-row-LDL_C')}${tap('trend-add-row-LDL_C')}`, 1],
  [B, '- assertVisible:\n    text: ".*Jun 2014.*"\n', `- scrollUntilVisible:\n    element:\n      text: ".*Jun 2014.*"\n    direction: DOWN\n    timeout: 6000\n    optional: true\n- assertVisible:\n    text: ".*Jun 2014.*"\n`, 1],
  [A, tap('trend-back'), `${both('trend-back', 'UP')}${tap('trend-back')}`, 1],
  [C, tap('trend-more'), `${both('trend-more')}${tap('trend-more')}`, 1],
  [C, tap('trend-back'), `${both('trend-back', 'UP')}${tap('trend-back')}`, 1],
];

const files = new Map();
for (const [f] of edits) if (!files.has(f)) files.set(f, readFileSync(resolve(root, f), 'utf8'));
const problems = edits.map(([f, old, , n]) => [f, old, n, files.get(f).split(old).length - 1]).filter(([, , n, got]) => got !== n).map(([f, old, n, got]) => `${f}: expected the old text ${n} time(s), found ${got}: ${old.split('\n').slice(0, 2).join(' ')}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found as expected\n'); process.exit(0); }
for (const [f, old, neu] of edits) files.set(f, files.get(f).split(old).join(neu)); // every occurrence: the old text is counted above
for (const [f, text] of files) writeFileSync(resolve(root, f), text);
process.stdout.write(`amended ${[...files.keys()].join(', ')}\n`);
