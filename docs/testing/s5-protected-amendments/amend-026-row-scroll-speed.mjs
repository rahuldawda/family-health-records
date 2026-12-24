#!/usr/bin/env node
// Amendment to two PROTECTED flows (STORY-026), QA fast path: scroll speed only (24 Dec 2026).
// At 320x640 `speed: 90` is a swipe of about 100 ms, a fling of more than one screen. With the taller rows of layout C it can pass a row in the
// middle of a list, and the DOWN search then uses its whole timeout at the bottom (found on PR 174's android (source) job). Default speed for a
// row in the middle of a page. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-026-row-scroll-speed.mjs --check
//   node docs/testing/s5-protected-amendments/amend-026-row-scroll-speed.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const flows = [
  ['e2e/mobile/STORY-026-trend-chart.yaml', 'trends-row-GLU_FASTING'],
  ['e2e/mobile/STORY-026-trend-chart-calm.yaml', 'trends-row-LDL_C'],
];
const edits = flows.map(([file, id]) => {
  const old = `      id: ${id}\n    direction: DOWN\n    speed: 90\n    timeout: 60000\n`;
  const text = readFileSync(resolve(root, file), 'utf8');
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  return [file, text.replace(old, () => old.replace('    speed: 90\n', ''))];
});
if (check) { process.stdout.write('ok: each row scroll is found exactly once\n'); process.exit(0); }
for (const [file, text] of edits) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
