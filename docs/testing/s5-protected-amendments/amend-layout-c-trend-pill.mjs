#!/usr/bin/env node
// Amendment to FOUR PROTECTED Android flows (qa, 24 Dec 2026; waits and scrolls only, no assertion changes). Layout C puts a status pill beside or below the latest value on the chart page, so the chart and
// its summary can start below a 320x640 screen. Each flow now waits for the screen's title and scrolls to what it checks (subflows/find-on-home.yaml, up to 120 s).
//   node docs/testing/s5-protected-amendments/amend-layout-c-trend-pill.mjs --check
//   node docs/testing/s5-protected-amendments/amend-layout-c-trend-pill.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const WAIT = '- extendedWaitUntil:\n    visible:\n      id: trend-chart-1\n    timeout: 30000\n';
const find = (id) => `- runFlow:\n    file: subflows/find-on-home.yaml\n    env:\n      ID: ${id}\n`;
const READY = '- extendedWaitUntil:\n    visible:\n      id: trend-title\n    timeout: 60000\n' + find('trend-chart-1');
const SUMMARY = '- assertNotVisible:\n    id: trend-loading\n- assertVisible:\n    id: trend-summary-1\n';
const PERSON = '- assertVisible:\n    id: trend-person\n';
const FILES = [
  ['STORY-013-routing', [[WAIT, READY]]],
  ['STORY-026-trend-chart', [[WAIT + SUMMARY, READY + find('trend-summary-1') + SUMMARY], ['    text: ".*results.*latest.*"\n# the chart says whose it is, and there is one summary for the whole chart\n' + PERSON, '    text: ".*results.*latest.*"\n# the chart says whose it is, and there is one summary for the whole chart\n' + find('trend-person') + PERSON]]],
  ['STORY-026-trend-chart-calm', [[WAIT + PERSON, READY + find('trend-person') + PERSON]]],
  ['STORY-027-multi-marker', [[WAIT, READY], ['# AC-1: one chart, three series, a legend naming each\n- assertVisible:\n    id: trend-chart-1\n', '# AC-1: one chart, three series, a legend naming each\n' + find('trend-chart-1') + '- assertVisible:\n    id: trend-chart-1\n']]],
];

const done = [];
for (const [name, edits] of FILES) {
  const file = `e2e/mobile/${name}.yaml`;
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to] of edits) {
    const n = text.split(from).length - 1;
    if (n !== 1) { process.stderr.write(`${file}: expected ${JSON.stringify(from)} exactly once, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
    text = text.replace(from, () => to);
  }
  done.push([file, text]);
}
if (process.argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, text] of done) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
