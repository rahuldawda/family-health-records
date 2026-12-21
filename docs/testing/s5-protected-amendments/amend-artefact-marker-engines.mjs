#!/usr/bin/env node
// Amendment to a PROTECTED guard (scripts/ci/check-no-standin-in-artefacts.ts), qa-lead, S5-A5: the engine self-test of the E2E build (the link fhr-e2e://engines-selftest and its screen) is test-only and must never be found
// in a production artefact. `engines-selftest` is added to MARKERS. Idempotent. Apply under a lift, with the S5-A5 PR.
//
//   node docs/testing/s5-protected-amendments/amend-artefact-marker-engines.mjs --check
//   node docs/testing/s5-protected-amendments/amend-artefact-marker-engines.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'scripts/ci/check-no-standin-in-artefacts.ts';
const END = '\n] as const;';
const LINE = "\n  'engines-selftest', // the CI-only engine self-test link and screen of the E2E build (S5-A5)";

const text = readFileSync(resolve(root, file), 'utf8');
const start = text.indexOf('export const MARKERS = [');
const end = start < 0 ? -1 : text.indexOf(END, start);
if (start < 0 || end < 0 || text.split(END).length - 1 !== 1) { process.stderr.write(`${file}: the MARKERS list was not found exactly once. Nothing was changed.\n`); process.exit(1); }
if (text.slice(start, end).includes("'engines-selftest'")) { process.stdout.write('already there: nothing to change\n'); process.exit(0); }
if (check) { process.stdout.write('ok: the MARKERS list is found exactly once and does not hold the marker yet\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.slice(0, end) + LINE + text.slice(end));
process.stdout.write(`amended ${file}\n`);
