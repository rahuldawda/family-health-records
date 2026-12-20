#!/usr/bin/env node
// Amendment to a PROTECTED guard (scripts/ci/check-no-standin-in-artefacts.ts), qa-lead, security review of #66: the canary global of the S5-A3 e2e (`globalThis.__fhr_canary`, read by the engine-worker hook)
// is a test-only name too, and must never be found in a production artefact. It is added to MARKERS next to the others (`__fhr_e2e` is already there from #63). Idempotent: nothing happens if it is in.
//
//   node docs/testing/s5-protected-amendments/amend-artefact-marker-canary.mjs --check
//   node docs/testing/s5-protected-amendments/amend-artefact-marker-canary.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'scripts/ci/check-no-standin-in-artefacts.ts';
const END = '\n] as const;';
const LINE = "\n  '__fhr_canary', // the canary global of the engine e2e (S5-A3): read by the worker hook, never in a production build";

const text = readFileSync(resolve(root, file), 'utf8');
const start = text.indexOf('export const MARKERS = [');
const end = start < 0 ? -1 : text.indexOf(END, start);
if (start < 0 || end < 0 || text.split(END).length - 1 !== 1) { process.stderr.write(`${file}: the MARKERS list was not found exactly once. Nothing was changed.\n`); process.exit(1); }
if (text.slice(start, end).includes("'__fhr_canary'")) { process.stdout.write('already there: nothing to change\n'); process.exit(0); }
if (check) { process.stdout.write('ok: the MARKERS list is found exactly once and does not hold the canary yet\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.slice(0, end) + LINE + text.slice(end));
process.stdout.write(`amended ${file}\n`);
