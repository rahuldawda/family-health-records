-- STORY-070 AC4 (slice 5, PR S5-A10; TL-1 = A): an edit of document metadata or of a value writes one `edit` entry, and a value confirmed or rejected writes one `confirm` entry
-- (a rejection is a `confirm`, team lead decision of 21 Dec 2026), in the same statement, ids and the action word only. Also the log rules AC7 (clients cannot write the log) and AC8 (no health
-- text in an entry) for the two new actions, and AC11 (the other family sees none). New file: STORY-070_activity_log.test.sql is protected.
-- Contract: docs/testing/s5/S5-A10.md "STORY-070 AC4" and docs/security/S5-A10-plan.md 2.6 and cases 10 and 15. The edit and confirm rules themselves are in the STORY-059 and STORY-060 files.
begin;
select plan(48);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

-- one line per entry about a document: action, actor, group, profile, document, and whether every other column is null and the time is the statement's
create function pg_temp.entry_line(p_action text, p_doc text) returns text language sql as $f$
  select coalesce(string_agg(format('%s|%s|%s|%s|%s|%s|%s', action, actor_account_id, group_id, profile_id, document_id,
         (target_account_id is null and invite_id is null and old_role is null and new_role is null and consent_record_id is null), at = now()), ';' order by id), 'none')
    from public.activity_log where action = p_action and document_id = pg_temp.id(p_doc) $f$;
create function pg_temp.total() returns int language sql as $f$ select count(*)::int from public.activity_log $f$;
create function pg_temp.fresh() returns void language plpgsql as $f$ begin perform pg_temp.own(); delete from public.activity_log; perform pg_temp.reset_rl(); end $f$;

-- ---------- the edit of document metadata: one `edit`, actor, profile, group, document, time
select pg_temp.fresh();
select pg_temp.seed_doc('d3');
select is(pg_temp.as_upd('a1', $$update public.documents set doc_type = 'prescription' where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-070 AC4 setup: the owner changes the type of D_X_C');
select is(pg_temp.entry_line('edit', 'd3'), 'edit|' || pg_temp.id('a1') || '|' || pg_temp.id('b1') || '|' || pg_temp.id('c7') || '|' || pg_temp.id('d3') || '|t|t', 'STORY-070 AC4 an edit of the type writes exactly one `edit` entry: actor the owner, family G1, profile P_X, document D_X_C, time of the statement, no other id set');
select is(pg_temp.total(), 1, 'STORY-070 AC4 and nothing else was written (no confirm, no second entry)');

-- ---------- one statement changing type, date, lab and doctor: one entry, not four
select pg_temp.fresh(); select pg_temp.seed_doc('d4');
select is(pg_temp.as_upd('a2', $$update public.documents set doc_type = 'bill', doc_date = '2026-02-03', lab_or_hospital = 'Canary Lab Name', doctor = 'Dr Canary Edit' where id = '00000000-0000-0000-0000-0000000000d4'$$), 'rows:1', 'STORY-070 AC4 setup: the caregiver changes four fields of D_X_O in one statement');
select is(pg_temp.entry_line('edit', 'd4'), 'edit|' || pg_temp.id('a2') || '|' || pg_temp.id('b1') || '|' || pg_temp.id('c7') || '|' || pg_temp.id('d4') || '|t|t', 'STORY-070 AC4 one entry for the statement, by the caregiver');
select is(pg_temp.total(), 1, 'STORY-070 AC4 not one entry per column');

-- ---------- one statement over two documents is one entry per document
select pg_temp.fresh(); select pg_temp.seed_doc('d1'); select pg_temp.seed_doc('d2');
select is(pg_temp.as_upd('a1', $$update public.documents set doc_type = 'vaccination' where id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2')$$), 'rows:2', 'STORY-070 AC4 setup: one statement changes the type of two documents');
select is(pg_temp.total(), 2, 'STORY-070 AC4 two entries, one per document');
select is((select count(distinct document_id)::int from public.activity_log where action = 'edit'), 2, 'STORY-070 AC4 each names its own document');

-- ---------- a no-op update (the same values) writes none
select pg_temp.fresh(); select pg_temp.seed_doc('d1');
select pg_temp.as_upd('a1', $$update public.documents set doc_type = 'other' where id = '00000000-0000-0000-0000-0000000000d1'$$);
select is(pg_temp.total(), 0, 'STORY-070 AC4 an update of a document that sets the values it already has writes no entry');

-- ---------- the value: edit, confirm, reject, and a save that does both
select pg_temp.fresh(); select pg_temp.seed_val('d3', 'confirmed');
select is(pg_temp.as_upd('a1', $$select public.correct_reading(v.id, v.version, 'CANARY-VAL', 'CANARY-UNIT', 1234.5678, 'CANARY-NORM', 'CANARY-MARKER', 'other', 'CANARY-reason') from public.lab_values v where v.id = '00000000-0000-0000-0000-0000000000e3'$$), 'rows:1', 'STORY-070 AC4 setup: the owner edits the value fields of a confirmed value');
select is(pg_temp.entry_line('edit', 'd3'), 'edit|' || pg_temp.id('a1') || '|' || pg_temp.id('b1') || '|' || pg_temp.id('c7') || '|' || pg_temp.id('d3') || '|t|t', 'STORY-070 AC4 an edit of a value writes one `edit` entry naming the document and the profile (the value has no id column in the log)');
select is(pg_temp.entries('confirm', 'd3'), 0, 'STORY-070 AC4 an edit that leaves the status `confirmed` writes no `confirm`');
select is(pg_temp.total(), 1, 'STORY-070 AC4 and nothing else');

select pg_temp.fresh(); select pg_temp.seed_val('d4', 'pending');
select is(pg_temp.as_upd('a2', $$update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e4'$$), 'rows:1', 'STORY-070 AC4 setup: the caregiver confirms a pending value');
select is(pg_temp.entry_line('confirm', 'd4'), 'confirm|' || pg_temp.id('a2') || '|' || pg_temp.id('b1') || '|' || pg_temp.id('c7') || '|' || pg_temp.id('d4') || '|t|t', 'STORY-070 AC4 a confirm writes one `confirm` entry: actor, family, profile, document, time');
select is(pg_temp.total(), 1, 'STORY-070 AC4 and no `edit` entry (no value column changed)');

select pg_temp.fresh(); select pg_temp.seed_val('d1', 'pending');
select is(pg_temp.as_upd('a3', $$update public.lab_values set verification_status = 'rejected' where id = '00000000-0000-0000-0000-0000000000e1'$$), 'rows:1', 'STORY-070 AC4 setup: the member rejects a pending value on the own profile');
select is(pg_temp.entry_line('confirm', 'd1'), 'confirm|' || pg_temp.id('a3') || '|' || pg_temp.id('b1') || '|' || pg_temp.id('c3') || '|' || pg_temp.id('d1') || '|t|t', 'STORY-070 AC4 a rejection is logged as `confirm` (STORY-070 AC4: "confirmed or rejected"), by the member');
select is(pg_temp.total(), 1, 'STORY-070 AC4 and nothing else');

select pg_temp.fresh(); select pg_temp.seed_val('d3', 'pending');
select is(pg_temp.as_upd('a1', $$update public.lab_values set value_original = 'CANARY-VAL', value_normalised = 1234.5678, unit_normalised = 'CANARY-NORM', verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e3'$$), 'rows:1', 'STORY-070 AC4 setup: the owner changes the value and confirms it in one save ("No, change it", Save)');
select is(pg_temp.entries('edit', 'd3') || '/' || pg_temp.entries('confirm', 'd3'), '1/1', 'STORY-070 AC4 a save that edits and confirms writes both entries, one each');
select is(pg_temp.total(), 2, 'STORY-070 AC4 and no more than those two');

-- ---------- ten values confirmed in one PATCH write ten entries
select pg_temp.fresh(); select pg_temp.seed_val('d3', 'pending');
insert into public.lab_values (document_id, profile_id, page_no, raw_text) select pg_temp.id('d3'), pg_temp.id('c7'), 1, 'Synthetic value' from generate_series(1, 9);
select is((select count(*)::int from public.lab_values where document_id = pg_temp.id('d3') and verification_status = 'pending'), 10, 'STORY-070 AC4 setup: D_X_C has ten pending values');
select is(pg_temp.as_upd('a1', $$update public.lab_values set verification_status = 'confirmed' where document_id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:10', 'STORY-070 AC4 setup: the owner confirms all ten in one statement');
select is(pg_temp.entries('confirm', 'd3'), 10, 'STORY-070 AC4 ten `confirm` entries, one per value (not one for many rows)');
select is(pg_temp.total(), 10, 'STORY-070 AC4 and nothing else');

-- ---------- AC8 for the new actions: ids, the action word and the time; no health text anywhere in an entry
select pg_temp.fresh(); select pg_temp.seed_doc('d4'); select pg_temp.seed_val('d4', 'pending');
select pg_temp.as_upd('a1', $$update public.documents set doc_type = 'prescription', doc_date = '2026-03-04', lab_or_hospital = 'Canary Lab Name', doctor = 'Dr Canary Edit' where id = '00000000-0000-0000-0000-0000000000d4'$$);
select pg_temp.as_upd('a1', $$update public.lab_values set value_original = 'CANARY-VAL', unit_original = 'CANARY-UNIT', value_normalised = 1234.5678, unit_normalised = 'CANARY-NORM', marker_code = 'CANARY-MARKER', verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e4'$$);
select is((select count(*)::int from public.activity_log), 3, 'STORY-070 AC8 setup: the entries of a document edit, a value edit and a confirm exist');
select is((select count(*)::int from public.activity_log a where to_jsonb(a)::text ~* '(canary|prescription|mg/dl|chol|xavier|xtra|olive|synthetic)'
    or (to_jsonb(a) - array['id', 'at', 'group_id', 'actor_account_id', 'target_account_id', 'profile_id', 'document_id', 'invite_id', 'consent_record_id'])::text ~ '1234'), 0, 'STORY-070 AC8 no entry holds the new or the old values, the marker code, the lab, the doctor, the profile name or the raw text (every column of every entry is searched)');
select is((select count(*)::int from public.activity_log a where not (target_account_id is null and invite_id is null and old_role is null and new_role is null and consent_record_id is null)), 0, 'STORY-070 AC8 every column other than group, actor, action, time, profile and document is null for an edit or a confirm');
select is((select count(*)::int from public.activity_log a where group_id is null or actor_account_id is null or profile_id is null or document_id is null), 0, 'STORY-070 AC8 and the ids that belong are all set');

-- ---------- a refused attempt writes nothing
select pg_temp.fresh();
select is(pg_temp.edit_doc_cell('a4', 'd5') || '/' || pg_temp.edit_doc_cell('a3', 'd3') || '/' || pg_temp.edit_doc_cell('a1', 'd6'), 'denied/denied/denied', 'STORY-070 AC4 setup: a viewer, a member on P_X and an owner of another family are refused when they edit a document');
select is(pg_temp.edit_val_cell('a4', 'd5') || '/' || pg_temp.confirm_cell('a3', 'd3') || '/' || pg_temp.confirm_cell('a1', 'd6'), 'denied/denied/denied', 'STORY-070 AC4 setup: and when they edit or confirm a value');
select is(pg_temp.total(), 0, 'STORY-070 AC4 no entry was written for any refused attempt');

-- ---------- a source that cannot be checked (trashed document, purged source) cannot be edited or confirmed, and nothing is logged for the attempt
select pg_temp.fresh(); select pg_temp.seed_val('d3', 'pending'); select pg_temp.owner_trash('d3', now(), 'a1'); delete from public.activity_log;
select is(pg_temp.upd_msg('a1', $$update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501|not_allowed', 'STORY-070 AC4 a confirm of a value of a trashed document is refused');
select is(pg_temp.upd_msg('a1', $$update public.documents set doc_type = 'bill' where id = '00000000-0000-0000-0000-0000000000d3'$$), '42501|not_allowed', 'STORY-070 AC4 an edit of a trashed document is refused');
select pg_temp.owner_untrash('d3'); select pg_temp.fresh(); select pg_temp.seed_val('d3', 'confirmed');
update public.lab_values set source_deleted = true, document_id = null, page_no = null where id = pg_temp.vid('d3');
select is(pg_temp.upd_msg('a1', $$update public.lab_values set value_original = 'CANARY-VAL' where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501|not_allowed', 'STORY-070 AC4 an edit of a value whose source was purged (source_deleted, no document) is refused');
select is(pg_temp.total(), 0, 'STORY-070 AC4 so no entry has a null document id from these paths');

-- ---------- the log write and the action are one transaction: if the entry cannot be written, the edit fails (ADR-003: no unlogged edits)
select pg_temp.fresh(); select pg_temp.seed_doc('d1'); select pg_temp.seed_val('d1', 'pending');
alter table public.activity_log add constraint s5a10_no_edit_entries check (action <> 'edit') not valid;
select isnt(pg_temp.as_upd('a1', $$update public.documents set doc_type = 'bill' where id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1', 'STORY-070 AC4 if the `edit` entry cannot be written the document edit fails');
select is(pg_temp.docrow('d1')->>'doc_type', 'other', 'STORY-070 AC4 and the document is unchanged');
alter table public.activity_log drop constraint s5a10_no_edit_entries;
alter table public.activity_log add constraint s5a10_no_confirm_entries check (action <> 'confirm') not valid;
select isnt(pg_temp.as_upd('a1', $$update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e1'$$), 'rows:1', 'STORY-070 AC4 if the `confirm` entry cannot be written the confirm fails');
select is(pg_temp.valrow('d1')->>'verification_status', 'pending', 'STORY-070 AC4 and the value is still pending');
alter table public.activity_log drop constraint s5a10_no_confirm_entries;

-- ---------- AC7 regression: the new grants did not open the log
select is(pg_temp.as_upd('a1', $$insert into public.activity_log (group_id, actor_account_id, action) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'edit')$$), '42501', 'STORY-070 AC7 the owner cannot insert an `edit` entry directly');
select is(pg_temp.as_upd('a2', $$update public.activity_log set action = 'view'$$), '42501', 'STORY-070 AC7 the caregiver cannot update the log');
select is(pg_temp.as_upd('a3', $$delete from public.activity_log$$), '42501', 'STORY-070 AC7 the member cannot delete from the log');
select is(pg_temp.as_upd('a4', $$insert into public.activity_log (group_id, action) values ('00000000-0000-0000-0000-0000000000b1', 'confirm')$$), '42501', 'STORY-070 AC7 the viewer cannot insert a `confirm` entry');

-- ---------- AC11: the family sees the new entries, the other family none
select pg_temp.fresh(); select pg_temp.seed_val('d3', 'pending'); select pg_temp.seed_doc('d3');
select pg_temp.as_upd('a1', $$update public.documents set doc_type = 'bill' where id = '00000000-0000-0000-0000-0000000000d3'$$);
select pg_temp.as_upd('a1', $$update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e3'$$);
create function pg_temp.seen_by(p_account text) returns int language plpgsql as $f$
declare n int; begin perform pg_temp.act(pg_temp.id(p_account)); select count(*)::int into n from public.activity_log where action in ('edit', 'confirm'); reset role; perform set_config('request.jwt.claims', '', true); return n; end $f$;
select is(pg_temp.seen_by('a1') || '/' || pg_temp.seen_by('a2') || '/' || pg_temp.seen_by('a3') || '/' || pg_temp.seen_by('a4'), '2/2/2/2', 'STORY-070 AC11 all four members of G1 read both new entries');
select is(pg_temp.seen_by('a5') || '/' || pg_temp.seen_by('a6'), '0/0', 'STORY-070 AC11 the members of G2 read none');

select * from finish();
rollback;
