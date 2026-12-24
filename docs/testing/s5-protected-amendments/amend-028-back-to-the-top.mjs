#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-028), team lead fast path: one scroll gets the speed and the limit the same flow already uses further down (24 Dec 2026).
// Cause (PR 170, job 159136939120, 200% text): from the "values to check" card back up to the person button took 13 slow swipes, and the limit of 30 s ran out while the page was still scrolled
// (the "Out of range" title stood at 337, above its place at normal text size). The same flow passed on four earlier runs of the same screen, on faster machines. No assertion is changed.
//
//   node docs/testing/s5-protected-amendments/amend-028-back-to-the-top.mjs --check
//   node docs/testing/s5-protected-amendments/amend-028-back-to-the-top.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-028-health-summary.yaml';
const step = (limits) => `- scrollUntilVisible:\n    element:\n      id: whose-button\n    direction: UP\n${limits}`;
const from = step('    timeout: 30000\n');
const to = step('    speed: 90\n    timeout: 120000\n');
if (!existsSync(resolve(root, file))) { process.stderr.write(`${file}: not found\n`); process.exit(1); }
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(from).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old scroll exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the scroll is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(from, () => to));
process.stdout.write(`amended ${file}\n`);
