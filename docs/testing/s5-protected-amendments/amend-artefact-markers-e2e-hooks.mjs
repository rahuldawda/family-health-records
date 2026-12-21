#!/usr/bin/env node
// Amendment to a PROTECTED guard (scripts/ci/check-no-standin-in-artefacts.ts), qa-lead, 20 Dec 2026: two new test-only hooks must never reach a production artefact.
//   __FHR_E2E_CRASH__  the crash hook of the S5-0b error boundary e2e (test/s5-0b-e2e)
//   __fhr_e2e          the message tag of the S5-A3 engine-worker hook (probe, probe-result, csp; docs/testing/s5/S5-A3-e2e.md on test/s5-a3-e2e)
// Both are added to MARKERS. Apply under a lift.
//
//   node docs/testing/s5-protected-amendments/amend-artefact-markers-e2e-hooks.mjs --check
//   node docs/testing/s5-protected-amendments/amend-artefact-markers-e2e-hooks.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'scripts/ci/check-no-standin-in-artefacts.ts';
const old = "  '10.0.2.2:54990', // the stand-in as the emulator reaches it\n] as const;";
const neu = "  '10.0.2.2:54990', // the stand-in as the emulator reaches it\n"
  + "  '__FHR_E2E_CRASH__', // the crash hook of the error boundary e2e (S5-0b)\n"
  + "  '__fhr_e2e', // the message tag of the engine-worker hook (probe, probe-result, csp; S5-A3)\n"
  + "] as const;";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
