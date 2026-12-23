#!/usr/bin/env node
// Amendment to THREE PROTECTED Maestro flows (androidqa, 22 Dec 2026), S5-B7 on the merged tree, for qa-lead approval: PR #105, job 157958141373 (2aef7cc). STORY-026-trend-chart.yaml, STORY-027-multi-marker.yaml and
// STORY-026-trend-chart-calm.yaml tap or assert a row that is on the Trends tab but BELOW THE FOLD of the 320x640 screen at font scale 1.3: since the main merge the tab opens with the "Showing: <person>" bar
// (S5-B4) above the title, so the list starts lower. The screen dump at the first failure holds the search box and the first group's first row (trends-row-HDL_C, "13 results", so the counts load and the rows ARE
// there) and then the tab bar; the sugar group (GLU_FASTING), CHOL_TOTAL and, in Calm, the "More tests" card are further down. Each flow now scrolls to the element first (scrollUntilVisible returns at once when
// it is already in view). Nothing else changes: every assertion stays.
//
//   node docs/testing/s5-protected-amendments/amend-b7-android-scroll-to-rows.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-android-scroll-to-rows.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const scroll = (id) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: DOWN\n    timeout: 15000\n`;
const edits = [
  ['e2e/mobile/STORY-026-trend-chart.yaml', '- tapOn:\n    id: trends-row-GLU_FASTING\n', `${scroll('trends-row-GLU_FASTING')}- tapOn:\n    id: trends-row-GLU_FASTING\n`],
  ['e2e/mobile/STORY-027-multi-marker.yaml', '- tapOn:\n    id: trends-row-CHOL_TOTAL\n', `${scroll('trends-row-CHOL_TOTAL')}- tapOn:\n    id: trends-row-CHOL_TOTAL\n`],
  ['e2e/mobile/STORY-026-trend-chart-calm.yaml', '- assertVisible:\n    id: trends-more\n    text: "More tests"\n', `${scroll('trends-more')}- assertVisible:\n    id: trends-more\n    text: "More tests"\n`],
  ['e2e/mobile/STORY-026-trend-chart-calm.yaml', '- tapOn:\n    id: trends-more\n', `${scroll('trends-more')}- tapOn:\n    id: trends-more\n`],
  ['e2e/mobile/STORY-026-trend-chart-calm.yaml', '- assertVisible:\n    id: trends-row-LDL_C\n', `${scroll('trends-row-LDL_C')}- assertVisible:\n    id: trends-row-LDL_C\n`],
];

const files = new Map();
for (const [f] of edits) if (!files.has(f)) files.set(f, readFileSync(resolve(root, f), 'utf8'));
const problems = edits.map(([f, old]) => [f, old, files.get(f).split(old).length - 1]).filter(([, , n]) => n !== 1).map(([f, old, n]) => `${f}: expected the old text exactly once, found ${n}: ${old.split('\n').slice(0, 2).join(' ')}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [f, old, neu] of edits) files.set(f, files.get(f).replace(old, () => neu));
for (const [f, text] of files) writeFileSync(resolve(root, f), text);
process.stdout.write(`amended ${[...files.keys()].join(', ')}\n`);
