#!/usr/bin/env node
// Slice 4 amendment to a PROTECTED slice 3 test (S4-4 security fix H2), written by the team lead under the fast path (test data only).
// After H2, a handover of a profile whose managed consent is withdrawn is refused (create_invite: handover_invalid; redeem_invite:
// invite_unusable). The shared fixture's P_Y (c8) has its consent withdrawn, and STORY-100 AC11 hands P_Y over to joiner 31 to test the
// under-18 rule on a corrected date. That cell is not about withdrawal, so P_Y's consent is made live again inside this file's own
// transaction, exactly as amend-handover-live-consent.mjs does for STORY-065. No assertion, expected value or test name changes.
//
//   node docs/testing/s4-protected-amendments/amend-age-gate-live-consent.mjs --check   # verify the old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-age-gate-live-consent.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-100_age_gate.test.sql';
const anchor = "select pg_temp.joiner(31, 'Yara Younger', 'member', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-0000000000a2');";
const insert = "-- S4-4 H2: a withdrawn profile cannot be handed over; P_Y's consent is live again for this cell (test data only)\nupdate public.consent_records set withdrawn_at = null where subject_profile_id = '00000000-0000-0000-0000-0000000000c8';\n";

let text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(anchor).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the anchor exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
text = text.replace(anchor, () => insert + anchor);
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
