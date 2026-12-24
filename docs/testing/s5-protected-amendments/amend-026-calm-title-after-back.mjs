#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-026), QA fast path: a scroll only (24 Dec 2026).
// Back from a trend now returns the Trends list to the row that was pressed (it used to stay wherever the trend page had been scrolled to). At large text the Calm list is in the shell's scroll area and goes to the pressed button,
// so after Back the tab's title can be above the window. Scroll up to it before the same assertion. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-026-calm-title-after-back.mjs --check
//   node docs/testing/s5-protected-amendments/amend-026-calm-title-after-back.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-026-trend-chart-calm.yaml';
const old = `- tapOn:
    id: trend-back
- assertVisible:
    id: trends-title
`;
const next = `- tapOn:
    id: trend-back
- scrollUntilVisible:
    element:
      id: trends-title
    direction: UP
    timeout: 30000
- assertVisible:
    id: trends-title
`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the step back from the trend is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
