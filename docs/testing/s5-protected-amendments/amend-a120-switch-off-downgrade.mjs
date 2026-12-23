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
const FN = "create function pg_temp.ins_status(p_actor text, q text, p_id uuid) returns text language plpgsql as $f$ declare r text; begin r := pg_temp.as_upd(p_actor, q); return r || '|' || coalesce((select verification_status from public.lab_values where id = p_id), 'none'); end $f$;\n";
// each case now names the new row's id, runs the insert, and reads the stored status back in a separate statement (a scalar subquery in the same SELECT would not see the row): the expectation is 'rows:1|pending'
const cases = [
  { who: 'a1', doc: 'd3', prof: 'c7', id: '00000000-0000-0000-0000-00000000a1a1', label: 'Owner', lbl: 'Owner' },
  { who: 'a2', doc: 'd3', prof: 'c7', id: '00000000-0000-0000-0000-00000000a1a2', label: 'Caregiver', lbl: 'Caregiver' },
  { who: 'a3', doc: 'd1', prof: 'c3', id: '00000000-0000-0000-0000-00000000a1a3', label: 'Member (own profile)', lbl: 'Member (own profile)' },
];
const edits = cases.map((c, i) => ({
  old: `select is(pg_temp.as_upd('${c.who}', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000${c.doc}', '00000000-0000-0000-0000-0000000000${c.prof}', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), '42501', 'STORY-059 P-M1: with the switch off, ${c.lbl} cannot insert an auto_accepted value (42501)');`,
  neu: (i === 0 ? FN : '') + `select is(pg_temp.ins_status('${c.who}', $$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, origin, verification_status) values ('${c.id}', '00000000-0000-0000-0000-0000000000${c.doc}', '00000000-0000-0000-0000-0000000000${c.prof}', 1, 'Synthetic value', 'parser', 'auto_accepted')$$, '${c.id}'), 'rows:1|pending', 'STORY-059 P-M1 (after 20261222080000: a downgrade, not a refusal): with the switch off, ${c.lbl} auto_accepted insert is stored as pending, never as auto_accepted');`,
}));

let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(e.old, () => e.neu);
}
if (check) { process.stdout.write(`ok: ${edits.length} old lines found exactly once\n`); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file} (${edits.length} edits)\n`);
