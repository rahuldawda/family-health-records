#!/usr/bin/env node
// Amendment to a PROTECTED flow (e2e/mobile/STORY-080-signout-wipe-b.yaml, STORY-080 AC4, security R6.5), android-qa, 21 Dec 2026, for the qa-lead to approve and the team lead to apply. It ADDS STEPS.
// Why: the driver e2e/mobile/STORY-080-signout-wipe.sh runs `device-checks.sh wiped` after part A and again after part B, and both must find nothing on disk. Part B signs the second account in, opens its card
// (a saved copy is made, as it should be) and relaunches offline, but never signs out, so the second check meets the second account's legitimate copy. CI run 50878592214 (6022076): the first check passed
// (offline_store_created, offline_wipe_done x2) and the second failed (emergency-cards.db, 16384 bytes) after offline_store_created and offline_store_opened of the second account.
// The fix keeps both checks: part B ends by signing out (the signout-button on Home, then the sign-in screen), so the second check proves the second account's copy is wiped too.
//
//   node docs/testing/s5-protected-amendments/amend-080-part-b-signout.mjs --check
//   node docs/testing/s5-protected-amendments/amend-080-part-b-signout.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-080-signout-wipe-b.yaml';

const OLD = '- assertNotVisible: ${NAME_A}\n- setAirplaneMode: disabled\n';
const NEW = `- assertNotVisible: \${NAME_A}
- setAirplaneMode: disabled
# the second account signs out too: the driver's second disk check then proves that its saved copy is wiped (the first account's was checked after part A)
- back
- extendedWaitUntil:
    visible:
      id: home-title
    timeout: 20000
- tapOn:
    id: signout-button
- extendedWaitUntil:
    visible:
      id: signin-google
    timeout: 30000
`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
