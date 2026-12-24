#!/usr/bin/env node
// Amendment to PROTECTED pgTAP tests (qa-lead, 23 Dec 2026; CORRECTIONS_TEST_PLAN section 4, v1 part). The migration 20261222108000_change_history (ADR-012; OD-037 to OD-039) changes rules these
// tests were written against. No assertion is removed or loosened; each change below names the decision. Test count of every file is unchanged.
//   R1 STORY-114/ADR-012: a value in the charts changes only through correct_reading, with a reason. A direct PATCH is refused `reason_required`.
//   R2 STORY-113 AC3: no role sets a value back to `pending` (trigger lab_values_never_back_to_pending, also for owner SQL). Test RESETS switch it off around their one statement; rolled back.
//   R3 ADR-012 "Reports too": the first change of a report's details needs no reason, a later one does; the edit guard keeps documents.details_checked_at, also for owner SQL. Resets take the mark away.
//   R4 ADR-012 3: new column lab_values.version goes up by one with every change a person makes.
//   R5 security condition 1: the service role writes no reason-protected column.
//   R6 team lead, 23 Dec 2026: in v1 a charted value is not set to `rejected` by a direct write.
//   node docs/testing/s5-protected-amendments/amend-s113-v1-corrections-pgtap.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s113-v1-corrections-pgtap.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const T = 'backend/supabase/tests/';
const edits = [];
const e = (file, oldText, newText, count = 1) => edits.push({ file: T + file, oldText, newText, count });

// ---------- fixtures/edit_confirm.psql (the matrix helpers of STORY-008, 014, 059, 060, 070)
const F = 'fixtures/edit_confirm.psql';
// R3: the reset takes the mark away, so each cell again tests a first check
e(F, `-- owner SQL: the metadata of a document and the state of its value
create function pg_temp.seed_doc(p_doc text) returns void language plpgsql as $f$
begin
  perform pg_temp.own();
  update public.documents set doc_type = 'other', doc_date = null, lab_or_hospital = null, doctor = null where id = pg_temp.id(p_doc);
end $f$;`, `-- owner SQL: the metadata of a document and the state of its value
-- ADR-012: the edit guard keeps details_checked_at as stored, also for the table owner; the mark is taken away with the guard off for this one statement (rolled back with the test)
create function pg_temp.unmark(p_doc text) returns void language plpgsql as $f$
begin
  perform pg_temp.own();
  alter table public.documents disable trigger documents_a_edit_guard;
  update public.documents set details_checked_at = null where id = pg_temp.id(p_doc);
  alter table public.documents enable trigger documents_a_edit_guard;
end $f$;
create function pg_temp.seed_doc(p_doc text) returns void language plpgsql as $f$
begin
  perform pg_temp.unmark(p_doc);
  update public.documents set doc_type = 'other', doc_date = null, lab_or_hospital = null, doctor = null where id = pg_temp.id(p_doc);
end $f$;`);
// R2
e(F, `  perform pg_temp.own();
  update public.lab_values set
    verification_status = p_status,`, `  perform pg_temp.own();
  alter table public.lab_values disable trigger lab_values_never_back_to_pending; -- STORY-113 AC3: a test reset, not a rule under test
  update public.lab_values set
    verification_status = p_status,`);
e(F, `   where id = pg_temp.vid(p_doc);
end $f$;`, `   where id = pg_temp.vid(p_doc);
  alter table public.lab_values enable trigger lab_values_never_back_to_pending;
end $f$;`);
// R3: the server writes the mark with the first change of details
e(F, `declare r text; b jsonb; a jsonb; k text[] := array['doc_type', 'doc_date', 'lab_or_hospital', 'doctor'];`, `declare r text; b jsonb; a jsonb; k text[] := array['doc_type', 'doc_date', 'lab_or_hospital', 'doctor', 'details_checked_at'];`);
e(F, `and a->>'doctor' = 'Dr Canary Edit' and (a - k) = (b - k)) then`, `and a->>'doctor' = 'Dr Canary Edit' and (a->>'details_checked_at')::timestamptz = now() and (a - k) = (b - k)) then`);
// R1, R4: a charted value is edited through correct_reading; the direct PATCH of every actor is tried first and must change nothing
e(F, `-- STORY-059: the actor edits the value fields of a confirmed value (status stays confirmed); the audit columns follow the actor
create function pg_temp.edit_val_cell(p_actor text, p_doc text) returns text language plpgsql as $f$
declare r text; b jsonb; a jsonb; k text[] := array['value_original', 'unit_original', 'value_normalised', 'unit_normalised', 'marker_code', 'verified_by', 'verified_at'];
begin
  perform pg_temp.reset_rl(); perform pg_temp.seed_val(p_doc, 'confirmed');
  b := pg_temp.valrow(p_doc);
  r := pg_temp.try_upd(p_actor, 'lab_values', pg_temp.vid(p_doc), $$value_original = '190', unit_original = 'mg/dL', value_normalised = 190, unit_normalised = 'mg/dL', marker_code = 'LDL'$$);
  a := pg_temp.valrow(p_doc);
  if r = 'allowed' and not (a->>'value_original' = '190' and a->>'marker_code' = 'LDL' and a->>'verification_status' = 'confirmed' and (a->>'value_normalised')::numeric = 190
                            and a->>'verified_by' = pg_temp.id(p_actor)::text and (a - k) = (b - k)) then
    r := 'odd:stored result differs from the edit, or another column changed';
  end if;`, `-- STORY-059: the actor edits the value fields of a confirmed value (status stays confirmed); the audit columns follow the actor.
-- ADR-012: the edit goes through correct_reading with a reason. The same actor's direct PATCH is tried first: it changes nothing for anyone, and where the actor may edit it says why.
create function pg_temp.edit_val_cell(p_actor text, p_doc text) returns text language plpgsql as $f$
declare r text; p text; n bigint; b jsonb; a jsonb; k text[] := array['value_original', 'unit_original', 'value_normalised', 'unit_normalised', 'marker_code', 'verified_by', 'verified_at', 'version'];
begin
  perform pg_temp.reset_rl(); perform pg_temp.seed_val(p_doc, 'confirmed');
  b := pg_temp.valrow(p_doc);
  n := (select count(*) from public.change_history);
  p := pg_temp.upd_msg(p_actor, format('update public.lab_values set value_original = %L, value_normalised = 190, marker_code = %L where id = %L', '190', 'LDL', pg_temp.vid(p_doc)));
  if pg_temp.valrow(p_doc) is distinct from b then return 'odd:a direct PATCH changed a charted value'; end if;
  r := pg_temp.upd_msg(p_actor, format('select public.correct_reading(%L::uuid, %s, %L, %L, 190, %L, %L, %L, null)', pg_temp.vid(p_doc), b->>'version', '190', 'mg/dL', 'mg/dL', 'LDL', 'read_wrong'));
  a := pg_temp.valrow(p_doc);
  if r = 'rows:1' and a is distinct from b and p = 'P0001|reason_required' then r := 'allowed';
  elsif r like '42501|%' and r not like '42501|permission denied%' and a is not distinct from b
        and (p = 'rows:0' or (p like '42501|%' and p not like '42501|permission denied%')) then r := 'denied';
  else r := 'odd:patch ' || p || ', correct ' || r || ':unchanged=' || (a is not distinct from b)::text;
  end if;
  if r = 'allowed' and not (a->>'value_original' = '190' and a->>'marker_code' = 'LDL' and a->>'verification_status' = 'confirmed' and (a->>'value_normalised')::numeric = 190
                            and a->>'verified_by' = pg_temp.id(p_actor)::text and (a->>'version')::int = (b->>'version')::int + 1 and (a - k) = (b - k)
                            and (select count(*) from public.change_history) = n + 1
                            and exists (select 1 from public.change_history h where h.lab_value_id = pg_temp.vid(p_doc) and h.actor_account_id = pg_temp.id(p_actor) and h.reason_code = 'read_wrong')) then
    r := 'odd:stored result differs from the edit, another column changed, or no history entry';
  end if;
  if r = 'denied' and (select count(*) from public.change_history) <> n then r := 'odd:a refused edit wrote a history entry'; end if;`);
// R4
e(F, `declare r text; b jsonb; a jsonb; k text[] := array['verification_status', 'verified_by', 'verified_at'];`, `declare r text; b jsonb; a jsonb; k text[] := array['verification_status', 'verified_by', 'verified_at', 'version'];`);
e(F, `and (a->>'verified_at')::timestamptz = now() and (a - k) = (b - k)) then`, `and (a->>'verified_at')::timestamptz = now() and (a->>'version')::int = (b->>'version')::int + 1 and (a - k) = (b - k)) then`);
// R3: type_cell
e(F, `declare r text; b jsonb; a jsonb; k text[] := array['doc_type'];`, `declare r text; b jsonb; a jsonb; k text[] := array['doc_type', 'details_checked_at'];`);
e(F, `if r = 'allowed' and not (a->>'doc_type' = 'bill' and (a - k) = (b - k)) then`, `if r = 'allowed' and not (a->>'doc_type' = 'bill' and (a->>'details_checked_at')::timestamptz = now() and (a - k) = (b - k)) then`);

// ---------- STORY-008: nine types in turn, each as a first check (R3)
e('STORY-008_document_type_rls.test.sql', `select pg_temp.seed_doc('d1'); select pg_temp.reset_rl();
`, `select pg_temp.seed_doc('d1'); select pg_temp.reset_rl();
create function pg_temp.first_check(p_type text) returns text language plpgsql as $f$
begin perform pg_temp.unmark('d1'); return pg_temp.try_upd('a1', 'documents', pg_temp.id('d1'), format('doc_type = %L', p_type)); end $f$;
`);
e('STORY-008_document_type_rls.test.sql', `string_agg(pg_temp.try_upd('a1', 'documents', pg_temp.id('d1'), format('doc_type = %L', t)), ',' order by o)`, `string_agg(pg_temp.first_check(t), ',' order by o)`);

// ---------- STORY-013: the reset of g3 to pending (R2)
e('STORY-013_chart_eligibility.test.sql', `update public.lab_values set verification_status = 'pending', verified_by = null, verified_at = null where id = '00000000-0000-0000-0000-00000000c0a3';`, `alter table public.lab_values disable trigger lab_values_never_back_to_pending; -- STORY-113 AC3: a test reset
update public.lab_values set verification_status = 'pending', verified_by = null, verified_at = null where id = '00000000-0000-0000-0000-00000000c0a3';
alter table public.lab_values enable trigger lab_values_never_back_to_pending;`);

// ---------- STORY-059 edit hardening
const H = 'STORY-059_edit_hardening.test.sql';
// R3: the mark is in the column grant only so that a write reaches the guard; the same assertion proves that a write of it alone is refused
e(H, `column_name <> 'deleted_at'), 'doc_date,doc_type,doctor,lab_or_hospital', 'STORY-059 hardening: the only documents columns a client may update, besides deleted_at, are the four metadata fields');`, `column_name <> 'deleted_at') || ' ' || pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'details_checked_at = now()'), 'details_checked_at,doc_date,doc_type,doctor,lab_or_hospital 42501|not_allowed|unchanged=true', 'STORY-059 hardening: the only documents columns a client may update, besides deleted_at, are the four metadata fields; details_checked_at is the server''s (a write of it alone is refused)');`);
// R6
e(H, `select is(pg_temp.trans('auto_accepted', 'verification_status = ''rejected'''), 'rows:1|changed=true', 'STORY-060 transitions: auto_accepted to rejected (status only) is allowed');`, `select ok(pg_temp.trans('auto_accepted', 'verification_status = ''rejected''') in ('42501|invalid_transition|unchanged=true', 'P0001|reason_required|unchanged=true'), 'STORY-113 v1 transitions: auto_accepted to rejected (status only) is refused, row unchanged');`);
// R1: the two corrections of a charted value
e(H, `-- ---------- value columns: only a save that ends \`confirmed\` may change them`, `-- ADR-012: a charted value is changed through correct_reading; the direct PATCH says why it is refused
create function pg_temp.fix(p_from text, p_set text) returns text language plpgsql as $f$
declare p text; r text; b jsonb;
begin
  p := pg_temp.trans(p_from, p_set);
  b := pg_temp.valrow('d3');
  r := pg_temp.upd_msg('a1', format('select public.correct_reading(%L::uuid, %s, %L, %L, 191, %L, %L, %L, null)', pg_temp.vid('d3'), b->>'version', '191', 'mg/dL', 'mg/dL', 'CHOL', 'read_wrong'));
  return p || ' then ' || r || '|changed=' || (pg_temp.valrow('d3') is distinct from b)::text || '|' || (pg_temp.valrow('d3')->>'value_original') || '|' || (pg_temp.valrow('d3')->>'verification_status');
end $f$;
-- ---------- value columns: only a save that ends \`confirmed\` may change them`);
e(H, `select is(pg_temp.trans('auto_accepted', 'value_original = ''191'', value_normalised = 191, verification_status = ''confirmed'''), 'rows:1|changed=true',`, `select is(pg_temp.fix('auto_accepted', 'value_original = ''191'', value_normalised = 191, verification_status = ''confirmed'''), 'P0001|reason_required|unchanged=true then rows:1|changed=true|191|confirmed',`);
e(H, `select is(pg_temp.trans('confirmed', 'value_original = ''191'', value_normalised = 191, verification_status = ''confirmed'''), 'rows:1|changed=true',`, `select is(pg_temp.fix('confirmed', 'value_original = ''191'', value_normalised = 191, verification_status = ''confirmed'''), 'P0001|reason_required|unchanged=true then rows:1|changed=true|191|confirmed',`);
e(H, `select is(pg_temp.trans('confirmed', $$value_original = '191'$$), 'rows:1|changed=true',`, `select is(pg_temp.fix('confirmed', $$value_original = '191'$$), 'P0001|reason_required|unchanged=true then rows:1|changed=true|191|confirmed',`);
e(H, `select pg_temp.as_upd('a2', $$update public.lab_values set value_original = '182', value_normalised = 182 where id = '00000000-0000-0000-0000-0000000000e3'$$);`, `select pg_temp.as_upd('a2', $$select public.correct_reading(v.id, v.version, '182', 'mg/dL', 182, 'mg/dL', 'CHOL', 'read_wrong', null) from public.lab_values v where v.id = '00000000-0000-0000-0000-0000000000e3'$$);`);
// R3: the rate limit is shared by edits, confirms and corrections; 1,500 edits of one report's details would now stop at the second (reason_required), so the hammer corrects one value
e(H, `  perform pg_temp.reset_rl(); perform pg_temp.seed_doc(p_doc);
  perform pg_temp.act(pg_temp.id(p_actor));
  for i in 1..p_n loop
    begin
      execute format('update public.documents set doc_type = %L where id = %L', case when i % 2 = 1 then 'bill' else 'other' end, pg_temp.id(p_doc));`, `  perform pg_temp.reset_rl(); perform pg_temp.seed_val(p_doc, 'confirmed');
  perform pg_temp.act(pg_temp.id(p_actor));
  for i in 1..p_n loop
    begin
      execute format('select public.correct_reading(v.id, v.version, %L, %L, %s, %L, %L, %L, null) from public.lab_values v where v.id = %L',
                     case when i % 2 = 1 then '181' else '182' end, 'mg/dL', case when i % 2 = 1 then 181 else 182 end, 'mg/dL', 'CHOL', 'read_wrong', pg_temp.vid(p_doc));`);
e(H, `select pg_temp.seed_doc('d1');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d1'), $$doc_type = 'bill'$$), 'P0001|rate_limited|unchanged=true',`, `select pg_temp.seed_doc('d1'); select pg_temp.seed_val('d1', 'pending');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d1'), $$doc_type = 'bill'$$), 'P0001|rate_limited|unchanged=true',`);
// R2: 100 confirmed values back to pending, for the same 100 in one PATCH
e(H, `update public.lab_values set verification_status = 'pending', verified_by = null, verified_at = null where document_id = pg_temp.id('d3'); select pg_temp.reset_rl();`, `alter table public.lab_values disable trigger lab_values_never_back_to_pending; -- STORY-113 AC3: a test reset
update public.lab_values set verification_status = 'pending', verified_by = null, verified_at = null where document_id = pg_temp.id('d3'); select pg_temp.reset_rl();
alter table public.lab_values enable trigger lab_values_never_back_to_pending;`);
// R3: clearing the date and changing the type are tested as before; why a second change needs a reason is STORY-113_report_details_reason
e(H, `select is(pg_temp.as_upd('a1', $$update public.documents set doc_date = null where id`, `select pg_temp.unmark('d3');
select is(pg_temp.as_upd('a1', $$update public.documents set doc_date = null where id`);
e(H, `select is(pg_temp.as_upd('a1', $$update public.documents set doc_type = 'bill' where id = '00000000-0000-0000-0000-0000000000d3'$$) || '|' ||`, `select pg_temp.unmark('d3');
select is(pg_temp.as_upd('a1', $$update public.documents set doc_type = 'bill' where id = '00000000-0000-0000-0000-0000000000d3'$$) || '|' ||`);
// R5 (with R2): what the service role could do before is now refused; the table's own column check is still asserted, with owner SQL
e(H, `-- ---------- the service role is not held to the client rules (leave and handover move rows): the guards and log triggers do nothing without a signed-in caller`, `-- ---------- the service role: leave and handover move rows, and no trigger logs anything without a signed-in caller; it writes no reason-protected column (ADR-012)
create function pg_temp.owner_state(q text) returns text language plpgsql as $f$ declare s text; begin perform pg_temp.own(); execute q; return 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; return s; end $f$;`);
e(H, `returning verification_status$$), 'pending', 'STORY-059 service role: a rejected value goes back to pending (a transition a client may not make) with no guard in the way');`, `returning verification_status$$) like 'err:42501:%' and (select verification_status from public.lab_values where id = pg_temp.vid('d4')) = 'rejected', true, 'STORY-113 AC3 service role: a rejected value does not go back to pending (42501), it stays rejected');`);
e(H, `returning 1$$) like 'err:23514%', true, 'STORY-059 service role: the table''s own column checks still hold for it (a 300-character lab fails the check, 23514)');`, `returning 1$$) like 'err:42501:%' and pg_temp.owner_state($$update public.documents set lab_or_hospital = repeat('z', 300) where id = '00000000-0000-0000-0000-0000000000d4'$$) = '23514', true, 'STORY-059, STORY-113 the service role writes no lab name (42501), and the table''s own column check still refuses 300 characters (23514)');`);
e(H, `returning doc_type$$), 'bill', 'STORY-059 service role: it can edit the type');`, `returning doc_type$$) like 'err:42501:%', true, 'STORY-113 service role: it writes no document type (security condition 1)');`);

// ---------- STORY-070: the one edit of a confirmed value (R1); the reason carries the canary word too, so the AC8 rule covers it
e('STORY-070_edit_confirm_log.test.sql', `select is(pg_temp.as_upd('a1', $$update public.lab_values set value_original = 'CANARY-VAL', unit_original = 'CANARY-UNIT', value_normalised = 1234.5678, unit_normalised = 'CANARY-NORM', marker_code = 'CANARY-MARKER' where id = '00000000-0000-0000-0000-0000000000e3'$$), 'rows:1', 'STORY-070 AC4 setup: the owner edits the value fields of a confirmed value');`, `select is(pg_temp.as_upd('a1', $$select public.correct_reading(v.id, v.version, 'CANARY-VAL', 'CANARY-UNIT', 1234.5678, 'CANARY-NORM', 'CANARY-MARKER', 'other', 'CANARY-reason') from public.lab_values v where v.id = '00000000-0000-0000-0000-0000000000e3'$$), 'rows:1', 'STORY-070 AC4 setup: the owner edits the value fields of a confirmed value');`);

// ---------- STORY-060 policy combination: the grant list (R3), with the same proof that the mark alone is refused
e('STORY-060_policy_combination.test.sql', `privilege_type = 'UPDATE'), 'deleted_at,doc_date,doc_type,doctor,lab_or_hospital', 'STORY-060 grants: clients may update exactly deleted_at, doc_date, doc_type, doctor and lab_or_hospital on documents');`, `privilege_type = 'UPDATE') || ' ' || pg_temp.upd_msg('a1', $$update public.documents set details_checked_at = now() where id = '00000000-0000-0000-0000-0000000000d3'$$), 'deleted_at,details_checked_at,doc_date,doc_type,doctor,lab_or_hospital 42501|not_allowed', 'STORY-060 grants: clients may update exactly deleted_at, doc_date, doc_type, doctor and lab_or_hospital on documents; details_checked_at is the server''s (a write of it alone is refused)');`);

const out = new Map();
const problems = [];
for (const x of edits) {
  const text = out.get(x.file) ?? readFileSync(resolve(root, x.file), 'utf8');
  const n = text.split(x.oldText).length - 1;
  if (n !== x.count) problems.push(`${x.file}: expected ${x.count}, found ${n}: ${x.oldText.slice(0, 80)}`);
  out.set(x.file, text.split(x.oldText).join(x.newText));
}
if (problems.length > 0) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} replacements in ${out.size} files\n`); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
