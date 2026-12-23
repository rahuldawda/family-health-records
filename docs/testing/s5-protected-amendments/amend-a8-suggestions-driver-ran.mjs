#!/usr/bin/env node
// Amendment to ONE PROTECTED script (androidqa, 23 Dec 2026), S5-A8, comment only (no command changes): e2e/mobile/STORY-011-suggestions.sh says in its header "UNRUN until an emulator job runs it". The android job now runs it
// (scripts/ci/s5a8-checks.sh, called from run-maestro.sh after the S5-A7 step). Apply this AFTER the first android run that has run the driver and passed, so the header stays true: it removes the words "UNRUN until an
// emulator job runs it." and nothing else.
//
//   node docs/testing/s5-protected-amendments/amend-a8-suggestions-driver-ran.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-suggestions-driver-ran.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-011-suggestions.sh';
const old = ' UNRUN until an emulator job runs it.';
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => ''));
process.stdout.write(`amended ${file}\n`);
