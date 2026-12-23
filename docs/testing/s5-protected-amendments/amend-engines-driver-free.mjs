#!/usr/bin/env node
// Amendment to ONE PROTECTED S5-A5 flow (team lead, 23 Dec 2026). The flow no longer watches the screen while the self-test runs: the Maestro driver died twice at the memory
// stage (jobs 158359465552, 158901862606). The waiting and both assertions move to scripts/ci/run-engines-selftest.sh (engines-wait.sh): the finished report, written as the
// app's last act before it shows "done", with the app alive, within the same 600 s. Assertions leave the flow (moved, not dropped): needs the qa-lead.
//
//   node docs/testing/s5-protected-amendments/amend-engines-driver-free.mjs --check
//   node docs/testing/s5-protected-amendments/amend-engines-driver-free.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'e2e/mobile/STORY-006-android-engines.yaml';
const path = resolve(import.meta.dirname, '../../..', file);
const old = '- openLink: fhr-e2e://engines-selftest\n- extendedWaitUntil:\n    visible:\n      id: engines-selftest-done\n    timeout: 600000\n- assertVisible:\n    id: engines-selftest-done\n- assertVisible:\n    id: engines-selftest-wrote-report\n';
const neu = '- openLink: fhr-e2e://engines-selftest\n# nothing more: the driver must not poll while the self-test stresses memory. run-engines-selftest.sh waits over adb for the finished report.\n';

const text = readFileSync(path, 'utf8');
const found = text.split(old).length - 1;
if (found !== 1) { process.stderr.write(`${file}: expected the old text once, found ${found}. Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
