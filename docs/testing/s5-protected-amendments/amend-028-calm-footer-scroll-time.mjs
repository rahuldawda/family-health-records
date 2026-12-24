#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-028), QA fast path: a scroll's time limit only (24 Dec 2026).
// Measured on an emulator at 320x640 with layout C (run 51548859000): the owner's Calm Home is 4238 px in a 370 px window. The DOWN search for the
// disclaimer footer made 13 swipes in its 30 s and stopped about 160 px short of the end; further swipes brought the whole footer (268 px) into view.
// Default speed stays: the search only gets the time the longer page needs. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-028-calm-footer-scroll-time.mjs --check
//   node docs/testing/s5-protected-amendments/amend-028-calm-footer-scroll-time.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-028-health-summary-calm.yaml';
const old = `      id: disclaimer-footer
    direction: DOWN
    timeout: 30000
`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the footer search is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => old.replace('30000', '60000')));
process.stdout.write(`amended ${file}\n`);
