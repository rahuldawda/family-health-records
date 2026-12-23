#!/usr/bin/env node
// Amendment to ONE PROTECTED Playwright spec (react-developer, 22 Dec 2026, for the qa-lead and the team lead to approve; nothing is weakened).
//  e2e/web/STORY-027-multi-marker.spec.ts "at the configured limit": with maxSeries 4 the loop adds HDL_C, LDL_C and GLU_FASTING (candidates[0..2]) and the refused one is CREAT (candidates[3]);
//  the last assertion forbids both "glucose" and "creatinine" in the legend, but glucose is the legitimately added fourth series. The claim "the set does not change" is kept, on the refused test only.
//   node docs/testing/s5-protected-amendments/amend-b7-limit-legend-words.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-limit-legend-words.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-027-multi-marker.spec.ts';
const OLD = "  expect(await textOf(T(page, 'trend-legend-1'))).not.toMatch(/glucose|creatinine/i);\n";
const NEW = "  expect(await textOf(T(page, 'trend-legend-1'))).not.toMatch(/creatinine/i);\n";
const path = resolve(root, file);
const src = readFileSync(path, 'utf8');
const n = src.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, src.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
