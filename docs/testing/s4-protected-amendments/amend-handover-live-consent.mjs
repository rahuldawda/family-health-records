#!/usr/bin/env node
// Slice 4 amendment to two PROTECTED slice 3 pgTAP files (STORY-101 H2, security fix of PR #19), prepared by the qa-lead for the team lead's fast path.
// create_invite (and so create_handover_invite) now answers `handover_invalid`, and redeem_invite `invite_unusable`, for a claimed profile that has managed consent
// records none of which is live. The shared fixture's P_Y (c8) is exactly that (its managed_adult consent is withdrawn), and both files use P_Y as "an adult managed profile
// with live consent". Decision (team lead): change the test data, not what each cell checks. So each file gets, right before its first use of P_Y:
//   - ONE NEW cell: a handover invite for the withdrawn P_Y is refused with `handover_invalid` (nothing is written), then
//   - one data statement inside the file's own transaction that makes P_Y's managed consent live again (withdrawn_at = null).
// No existing assertion changes: no expected value, no test name is edited, nothing is removed or weakened; only the two plan counts go up by one for the new cell.
// (No cell in either file is about a withdrawn profile; the cells that expected `invalid_email`, `too_many_open_invites`, `no error` etc. for P_Y keep those values.)
//
//   node docs/testing/s4-protected-amendments/amend-handover-live-consent.mjs --check   # verify every old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-handover-live-consent.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
// Apply it in the same PR as the H2 migration change.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const A1 = '00000000-0000-0000-0000-0000000000a1';
const B1 = '00000000-0000-0000-0000-0000000000b1';
const C8 = '00000000-0000-0000-0000-0000000000c8';
const revive = `update public.consent_records set withdrawn_at = null where subject_profile_id = '${C8}';  -- P_Y's consent is live again for the rest of this file (H2: a withdrawn profile cannot be handed over)`;

const files = {
  'backend/supabase/tests/STORY-065_handover.test.sql': [
    { old: 'select plan(58);', new: 'select plan(59);' },
    {
      old: `-- a handover invite created earlier for a profile found under 18 at redeem time (its date of birth was edited since)\nselect is(pg_temp.invite_msg('${A1}', '${B1}', 'ho-late'`,
      new: `-- STORY-101 H2: a handover invite for a profile whose managed consent is withdrawn (P_Y in the fixture) is refused, and writes nothing\n`
        + `select is(pg_temp.invite_msg('${A1}', '${B1}', 'ho-withdrawn', 'member', '${C8}'), 'handover_invalid', 'STORY-101 H2 a handover invite for a withdrawn profile (P_Y) is refused with handover_invalid');\n`
        + `${revive}\n`
        + `-- a handover invite created earlier for a profile found under 18 at redeem time (its date of birth was edited since)\nselect is(pg_temp.invite_msg('${A1}', '${B1}', 'ho-late'`,
    },
  ],
  'backend/supabase/tests/STORY-065_handover_email.test.sql': [
    { old: 'select plan(61);', new: 'select plan(62);' },
    {
      old: `select is(pg_temp.hi('${A1}', '${B1}', 'h-null', 'member', true, '${C8}', null), 'invalid_email'`,
      new: `-- STORY-101 H2: a handover invite for a profile whose managed consent is withdrawn (P_Y in the fixture) is refused, and writes nothing\n`
        + `select is(pg_temp.hi('${A1}', '${B1}', 'h-withdrawn', 'member', true, '${C8}', pg_temp.e('yara@example.test')), 'handover_invalid', 'STORY-101 H2 a handover invite for a withdrawn profile (P_Y) is refused with handover_invalid');\n`
        + `${revive}\n`
        + `select is(pg_temp.hi('${A1}', '${B1}', 'h-null', 'member', true, '${C8}', null), 'invalid_email'`,
    },
  ],
};

let bad = 0;
const out = [];
for (const [file, edits] of Object.entries(files)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const e of edits) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${e.old.slice(0, 70)}\n`); bad++; continue; }
    text = text.replace(e.old, () => e.new);
  }
  out.push([file, text]);
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once (${out.length} files)\n`); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
