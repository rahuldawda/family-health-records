#!/usr/bin/env node
// Amendment for layout C on Android (qa, 24 Dec 2026, scrolls and waits only, no assertion changes). Found by reading the flows against the source; not run on a device.
// 1. Trend screen has a large "latest value" above the chart: at 320x640 and 200% text `trend-chart-1` starts below the fold, so waiting for it to be visible times out.
//    Wait for the title, then scroll to the chart (STORY-084 runs at 2.0, STORY-114-correct-value too).
// 2. Value rows carry a range line and outlined buttons: long lists need a faster, longer search (speed 90, 120 s), and test-list searches more than 15 s.
// 3. Calm Settings rows are taller: read "Your privacy" after scrolling back up to it.
//   node docs/testing/s5-protected-amendments/amend-layout-c-android.mjs --check
//   node docs/testing/s5-protected-amendments/amend-layout-c-android.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const dir = 'e2e/mobile/';

const chartWait = '- extendedWaitUntil:\n    visible:\n      id: trend-chart-1\n    timeout: 30000\n';
const chartScroll = '- extendedWaitUntil:\n    visible:\n      id: trend-title\n    timeout: 30000\n- runFlow:\n    file: subflows/find-on-home.yaml\n    env:\n      ID: trend-chart-1\n';
const farDown = (id) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: DOWN\n    speed: 90\n    timeout: 120000\n    optional: true\n`;
const find = (id) => `- runFlow:\n    file: subflows/find-on-home.yaml\n    env:\n      ID: ${id}\n`;
const chip = 'trend-table-source-7e000000-0000-4000-8000-0000000003ef-chip-sourceDeleted';
const see = 'trend-row-see-7e000000-0000-4000-8000-00000000040d';
const longTable = [chip, see].map((id) => [find(id), farDown(id) + find(id)]);
const listRow = (id) => [`      id: ${id}\n    direction: DOWN\n    timeout: 15000\n`, `      id: ${id}\n    direction: DOWN\n    speed: 90\n    timeout: 60000\n`];

const FILES = {
  'STORY-084-source-deleted.yaml': [[chartWait, chartScroll], ...longTable],
  'STORY-084-source-deleted-calm.yaml': longTable,
  'STORY-114-correct-value.yaml': [[chartWait, chartScroll]],
  'STORY-026-trend-chart.yaml': [
    listRow('trends-row-GLU_FASTING'),
    [
      '- extendedWaitUntil:\n    visible:\n      id: trend-stack-1-2026-03-14\n    timeout: 15000\n',
      '- runFlow:\n    file: subflows/find-on-home.yaml\n    env:\n      ID: trend-stack-1-2026-03-14\n',
    ],
  ],
  'STORY-026-trend-chart-calm.yaml': [listRow('trends-row-LDL_C')],
  'STORY-068-font-scale-settings-owner.yaml': [
    [
      '- assertVisible:\n    id: signout-button\n- assertVisible:\n    id: settings-privacy\n',
      '- assertVisible:\n    id: signout-button\n- scrollUntilVisible:\n    element:\n      id: settings-privacy\n    direction: UP\n    timeout: 20000\n- assertVisible:\n    id: settings-privacy\n',
    ],
  ],
};

const out = [];
for (const [name, edits] of Object.entries(FILES)) {
  let text = readFileSync(resolve(root, dir + name), 'utf8');
  for (const [from, to] of edits) {
    // every chart wait of a file is the same step; every other old text must be there exactly once
    const n = text.split(from).length - 1;
    if (from === chartWait ? n < 1 : n !== 1) { process.stderr.write(`${name}: expected ${JSON.stringify(from)}${from === chartWait ? '' : ' exactly once'}, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
    text = text.split(from).join(to);
  }
  out.push([name, text]);
}
if (process.argv.includes('--check')) { process.stdout.write(`ok: every old text is found in ${out.length} files\n`); process.exit(0); }
for (const [name, text] of out) writeFileSync(resolve(root, dir + name), text);
process.stdout.write(`amended ${out.length} files in ${dir}\n`);
