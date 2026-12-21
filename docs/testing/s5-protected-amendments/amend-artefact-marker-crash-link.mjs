#!/usr/bin/env node
// Amendment to a PROTECTED guard (scripts/ci/check-no-standin-in-artefacts.ts), qa-lead, security note on #86: the Android crash hook of the S5-0b error boundary e2e is the deep link `fhr-e2e://crash`.
// It is added to MARKERS as a direct marker (today the guard finds it only through the shorter `fhr-e2e`). The guard's own test has no per-marker case to extend (it runs over the MARKERS list), so nothing else changes.
// Idempotent: nothing happens if it is in.
//
//   node docs/testing/s5-protected-amendments/amend-artefact-marker-crash-link.mjs --check
//   node docs/testing/s5-protected-amendments/amend-artefact-marker-crash-link.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'scripts/ci/check-no-standin-in-artefacts.ts';
const END = '\n] as const;';
const LINE = "\n  'fhr-e2e://crash', // the Android crash hook of the error boundary e2e (S5-0b): a deep link, E2E build only";

const text = readFileSync(resolve(root, file), 'utf8');
const start = text.indexOf('export const MARKERS = [');
const end = start < 0 ? -1 : text.indexOf(END, start);
if (start < 0 || end < 0 || text.split(END).length - 1 !== 1) { process.stderr.write(`${file}: the MARKERS list was not found exactly once. Nothing was changed.\n`); process.exit(1); }
if (text.slice(start, end).includes("'fhr-e2e://crash'")) { process.stdout.write('already there: nothing to change\n'); process.exit(0); }
if (check) { process.stdout.write('ok: the MARKERS list is found exactly once and does not hold the crash link yet\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.slice(0, end) + LINE + text.slice(end));
process.stdout.write(`amended ${file}\n`);
