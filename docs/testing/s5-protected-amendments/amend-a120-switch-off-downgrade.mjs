#!/usr/bin/env node
// Fix of ONE PROTECTED pgTAP file (backend-engineer, PR #120, 22 Dec 2026), no change of intent beyond the team lead's decision A on the security review (finding 1):
// with the switch off, an `auto_accepted` insert by an owner, caregiver or member is now DOWNGRADED to `pending` by the trigger of 20261222080000 (an upload never fails over it) instead of refused with 42501.
// The three assertions now expect rows:1 (the viewer's case stays 42501: the policy still refuses a viewer). Each old line is found exactly once.
//
//   node docs/testing/s5-protected-amendments/amend-a120-switch-off-downgrade.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a120-switch-off-downgrade.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = "backend/supabase/tests/STORY-059_edit_hardening.test.sql";
const edits = [
  { old: "select is(pg_temp.as_upd('a1', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), '42501', 'STORY-059 P-M1: with the switch off, Owner cannot insert an auto_accepted value (42501)');",
    neu: "select is(pg_temp.as_upd('a1', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), 'rows:1', 'STORY-059 P-M1 (after 20261222080000: a downgrade, not a refusal): with the switch off, Owner an auto_accepted insert is stored as pending (rows:1)');" },
  { old: "select is(pg_temp.as_upd('a2', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), '42501', 'STORY-059 P-M1: with the switch off, Caregiver cannot insert an auto_accepted value (42501)');",
    neu: "select is(pg_temp.as_upd('a2', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), 'rows:1', 'STORY-059 P-M1 (after 20261222080000: a downgrade, not a refusal): with the switch off, Caregiver an auto_accepted insert is stored as pending (rows:1)');" },
  { old: "select is(pg_temp.as_upd('a3', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c3', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), '42501', 'STORY-059 P-M1: with the switch off, Member (own profile) cannot insert an auto_accepted value (42501)');",
    neu: "select is(pg_temp.as_upd('a3', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c3', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), 'rows:1', 'STORY-059 P-M1 (after 20261222080000: a downgrade, not a refusal): with the switch off, Member (own profile) an auto_accepted insert is stored as pending (rows:1)');" }
];
let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(e.old, () => e.neu);
}
if (check) { process.stdout.write(`ok: ${edits.length} old lines found exactly once\n`); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file} (${edits.length} edits)\n`);
