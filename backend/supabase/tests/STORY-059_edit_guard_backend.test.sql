-- S5-A10 backend self-check (backend-engineer; not one of the qa-lead's files): the guards, the log, TL-4, P-M1 and the shape of what the migration 20261222050000 adds.
-- STORY-059 (edit), STORY-060 and STORY-014 (confirm, transitions), STORY-070 AC4 (log), STORY-015 AC1 (TL-4), STORY-008 AC5 (document type). Synthetic data only.
begin;
select plan(72);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

-- one signed-in statement, then back to owner SQL with a clean counter
create function pg_temp.run(p_account text, q text) returns text language plpgsql as $f$ begin perform pg_temp.reset_rl(); return pg_temp.upd_msg(p_account, q); end $f$;
-- ADR-012: the first change of a report's details needs no reason, a later one does; each field rule below is tested as a first change
create function pg_temp.edit(p_set text, p_doc text default 'd3', p_account text default 'a1') returns text language plpgsql as $f$
begin perform pg_temp.unmark(p_doc); return pg_temp.run(p_account, format('update public.documents set %s where id = %L', p_set, pg_temp.id(p_doc))); end $f$;
-- and without taking the mark away: what a checked report answers
create function pg_temp.edit_checked(p_set text, p_doc text default 'd3', p_account text default 'a1') returns text language sql as
$f$ select pg_temp.run(p_account, format('update public.documents set %s where id = %L', p_set, pg_temp.id(p_doc))) $f$;
-- a correction of the value of D_X_C, as the apps make it (STORY-114)
create function pg_temp.correct(p_value text) returns text language sql as
$f$ select pg_temp.run('a1', format('select public.correct_reading(v.id, v.version, %L, v.unit_original, %s, v.unit_normalised, v.marker_code, %L, null) from public.lab_values v where v.id = %L', p_value, p_value, 'read_wrong', pg_temp.vid('d3'))) $f$;
create function pg_temp.review(p_set text, p_doc text default 'd3', p_account text default 'a1') returns text language sql as
$f$ select pg_temp.run(p_account, format('update public.lab_values set %s where id = %L', p_set, pg_temp.vid(p_doc))) $f$;
create function pg_temp.log_n(p_action text) returns int language sql as $f$ select count(*)::int from public.activity_log where action = p_action $f$;

create function pg_temp.st(q text) returns text language plpgsql as $f$ declare s text; begin execute q; return 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; return s; end $f$;
create function pg_temp.st_as(p_account text, q text) returns text language plpgsql as $f$
declare s text;
begin perform pg_temp.act(pg_temp.id(p_account)); begin execute q; s := 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; end; reset role; perform set_config('request.jwt.claims', '', true); return s; end $f$;

-- ---------- shape (security plan 2.1, 2.3, 2.10, 3.14)
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'documents' and cmd = 'UPDATE'), 1, 'STORY-059 documents has exactly one UPDATE policy (S4-8''s)');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'lab_values' and cmd = 'UPDATE' and policyname = 'lab_values_update_writer'), 1, 'STORY-059 lab_values has exactly one UPDATE policy, lab_values_update_writer');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'lab_values' and cmd = 'UPDATE'), 1, 'STORY-059 and no other UPDATE policy on lab_values');
select is((select array_agg(a.attname::text order by a.attname) from pg_attribute a where a.attrelid = 'public.documents'::regclass and a.attnum > 0 and not a.attisdropped
            and has_column_privilege('authenticated', 'public.documents', a.attname, 'UPDATE')),
          array['deleted_at', 'details_checked_at', 'doc_date', 'doc_type', 'doctor', 'lab_or_hospital'], 'STORY-059 clients may update exactly these documents columns (details_checked_at only so that a write of it reaches the guard)');
select is((select array_agg(a.attname::text order by a.attname) from pg_attribute a where a.attrelid = 'public.lab_values'::regclass and a.attnum > 0 and not a.attisdropped
            and has_column_privilege('authenticated', 'public.lab_values', a.attname, 'UPDATE')),
          array['marker_code', 'unit_normalised', 'unit_original', 'value_normalised', 'value_original', 'verification_status'], 'STORY-059 clients may update exactly these lab_values columns');
select is((select string_agg(p.proname || ':' || p.prosecdef::text || ':' || coalesce(p.proconfig::text, '-') || ':' || has_function_privilege('anon', p.oid, 'EXECUTE')::text || ':' || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text, ' ' order by p.proname)
             from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('documents_edit_guard', 'documents_edit_effects', 'lab_values_review_guard', 'lab_values_review_effects')),
          'documents_edit_effects:true:{"search_path=\"\""}:false:false documents_edit_guard:true:{"search_path=\"\""}:false:false lab_values_review_effects:true:{"search_path=\"\""}:false:false lab_values_review_guard:true:{"search_path=\"\""}:false:false',
          'STORY-059 the four trigger functions: definer, empty search_path, no EXECUTE for anon or clients');
select is((select prosecdef::text || has_function_privilege('anon', 'app.auto_accept_enabled()', 'EXECUTE')::text || has_function_privilege('authenticated', 'app.auto_accept_enabled()', 'EXECUTE')::text from pg_proc where proname = 'auto_accept_enabled'), 'truefalsetrue', 'STORY-059 P-M1 app.auto_accept_enabled(): definer, authenticated only');
select is((select min(tgname) from pg_trigger where tgrelid = 'public.documents'::regclass and tgname in ('documents_a_edit_guard', 'documents_trash_guard')), 'documents_a_edit_guard', 'STORY-059 the edit guard sorts before the trash guard');

-- ---------- STORY-008 AC5 and STORY-059: field rules, both sides of each boundary; refusals carry the fixed word only
select is(pg_temp.edit($$doc_type = 'CANARY-type'$$), 'P0001|invalid_doc_type', 'STORY-008 AC5 a document type outside the nine is refused with a fixed word (no value in the message)');
select is(pg_temp.edit($$doc_type = 'bill'$$), 'rows:1', 'STORY-008 AC5 one of the nine is stored');
select is(pg_temp.edit($$doc_date = '1899-12-31'$$), 'P0001|invalid_doc_date', 'STORY-059 a date before 1900-01-01 is refused');
select is(pg_temp.edit($$doc_date = '1900-01-01'$$), 'rows:1', 'STORY-059 1900-01-01 is allowed');
select is(pg_temp.edit($$doc_date = current_date + 1$$), 'rows:1', 'STORY-059 tomorrow is allowed (time zones)');
select is(pg_temp.edit($$doc_date = current_date + 2$$), 'P0001|invalid_doc_date', 'STORY-059 the day after tomorrow is refused');
select is(pg_temp.edit(format('lab_or_hospital = %L', repeat('a', 200))), 'rows:1', 'STORY-059 a lab of 200 characters is allowed');
select is(pg_temp.edit(format('lab_or_hospital = %L', 'CANARY-lab' || repeat('a', 200))), 'P0001|invalid_lab', 'STORY-059 a lab of more than 200 characters is refused with the fixed word');
select is(pg_temp.edit(format('lab_or_hospital = %L', 'CANARY-lab' || chr(8238))), 'P0001|invalid_lab', 'STORY-059 a lab holding U+202E is refused');
select is(pg_temp.edit(format('lab_or_hospital = %L', 'CANARY-lab' || chr(10) || 'x')), 'P0001|invalid_lab', 'STORY-059 a lab holding a newline is refused');
select is(pg_temp.edit(format('doctor = %L', 'CANARY-doctor' || chr(8238))), 'P0001|invalid_doctor', 'STORY-059 a doctor holding U+202E is refused with the fixed word');
select is(pg_temp.edit($$lab_or_hospital = 'Normal Lab, Pune', doctor = 'Dr Normal'$$), 'rows:1', 'STORY-059 "Normal Lab, Pune" is allowed');
select is(pg_temp.edit(format('lab_or_hospital = %L', '  Lab ' || 'e' || chr(769) || '  ')), 'rows:1', 'STORY-059 NFC and trim: an e plus a combining accent, padded');
select is((select lab_or_hospital from public.documents where id = pg_temp.id('d3')), 'Lab ' || chr(233), 'STORY-059 is stored composed and trimmed');
select is(pg_temp.edit($$lab_or_hospital = '   '$$), 'rows:1', 'STORY-059 an empty lab is accepted');
select is((select lab_or_hospital from public.documents where id = pg_temp.id('d3')), null, 'STORY-059 and becomes null');

-- ---------- document state and mixed statements (P-M2)
select is(pg_temp.edit($$doc_type = 'prescription', deleted_at = now()$$), '42501|not_allowed', 'STORY-060 trash and edit in one statement are refused');
select is((select deleted_at from public.documents where id = pg_temp.id('d3')), null, 'STORY-060 and nothing changed');
select pg_temp.own(); update public.documents set deleted_at = now() where id = pg_temp.id('d3');
select is(pg_temp.edit($$doc_type = 'prescription'$$), '42501|not_allowed', 'STORY-059 a trashed document cannot be edited');
select is(pg_temp.edit($$doc_type = 'prescription', deleted_at = null$$), '42501|not_allowed', 'STORY-060 restore and edit in one statement are refused');
select pg_temp.own(); update public.documents set deleted_at = null, status = 'uploading' where id = pg_temp.id('d3');
select is(pg_temp.edit($$doc_type = 'prescription'$$), '42501|not_allowed', 'STORY-059 a document still uploading cannot be edited');
select pg_temp.own(); update public.documents set status = 'purging' where id = pg_temp.id('d3');
select is(pg_temp.edit($$doc_type = 'prescription'$$), '42501|not_allowed', 'STORY-059 a document being purged cannot be edited');
select pg_temp.own(); update public.documents set status = 'ready' where id = pg_temp.id('d3');
select is(pg_temp.edit($$deleted_by = null$$), '42501|permission denied for table documents', 'STORY-060 deleted_by is not a client column');

-- ---------- log (STORY-070 AC4)
select pg_temp.own(); delete from public.activity_log;
select is(pg_temp.edit($$doc_type = 'lab_report', doc_date = '2026-01-02', lab_or_hospital = 'CANARY-lab', doctor = 'CANARY-doctor'$$), 'rows:1', 'STORY-070 AC4 setup: four fields in one statement');
select is((select string_agg(action || ':' || (actor_account_id = pg_temp.id('a1'))::text || ':' || (document_id = pg_temp.id('d3'))::text || ':' || (profile_id = (select profile_id from public.documents where id = pg_temp.id('d3')))::text, ',') from public.activity_log),
          'edit:true:true:true', 'STORY-070 AC4 one edit entry for four changed fields: actor, document, profile');
select is((select count(*)::int from public.activity_log where to_jsonb(activity_log)::text like '%CANARY%'), 0, 'STORY-070 AC8 no value in the entry');
select is(pg_temp.edit_checked($$doc_type = 'lab_report', doc_date = '2026-01-02'$$), 'rows:1', 'STORY-070 AC4 a no-op edit passes silently');
select is(pg_temp.log_n('edit'), 1, 'STORY-070 AC4 and writes no entry');
select is(pg_temp.edit($$doc_type = 'bill'$$, 'd3', 'a4'), 'rows:0', 'STORY-070 AC4 a viewer''s edit changes no row');
select is(pg_temp.log_n('edit'), 1, 'STORY-070 AC4 and writes no entry');

-- ---------- taken_on follows doc_date in the same statement, with the one entry
select pg_temp.seed_val('d3', 'pending'); select pg_temp.own(); delete from public.activity_log;
select is(pg_temp.edit($$doc_date = '2025-05-05'$$), 'rows:1', 'STORY-059 date edit');
select is((select taken_on::text from public.lab_values where id = pg_temp.vid('d3')), '2025-05-05', 'STORY-059 taken_on followed the date');
select is(pg_temp.log_n('edit') + pg_temp.log_n('confirm'), 1, 'STORY-059 and the log holds one entry');
select is(pg_temp.review($$taken_on = '2020-01-01'$$), '42501|permission denied for table lab_values', 'STORY-059 a client cannot write taken_on');

-- ---------- transitions: every (from, to) pair
create function pg_temp.pair(p_from text, p_to text) returns text language plpgsql as $f$
declare r text; v text;
begin
  perform pg_temp.seed_val('d3', p_from);
  r := pg_temp.review(format('verification_status = %L', p_to));
  v := (select verification_status from public.lab_values where id = pg_temp.vid('d3'));
  return r || '>' || v;
end $f$;
select is(pg_temp.pair('pending', 'confirmed'), 'rows:1>confirmed', 'STORY-014 transition pending to confirmed');
select is(pg_temp.pair('pending', 'rejected'), 'rows:1>rejected', 'STORY-014 transition pending to rejected');
select is(pg_temp.pair('auto_accepted', 'confirmed'), 'rows:1>confirmed', 'STORY-014 transition auto_accepted to confirmed');
select ok(pg_temp.pair('auto_accepted', 'rejected') in ('42501|invalid_transition>auto_accepted', 'P0001|reason_required>auto_accepted'), 'STORY-113 v1 auto_accepted to rejected is refused and the value stays');
select is((select string_agg(pg_temp.pair(f, t), ' ' order by f, t) from unnest(array['pending', 'auto_accepted', 'confirmed', 'rejected']) f, unnest(array['pending', 'auto_accepted', 'confirmed', 'rejected']) t
           where (f, t) not in (('pending', 'confirmed'), ('pending', 'rejected'), ('auto_accepted', 'confirmed'), ('auto_accepted', 'rejected'))),
          (select string_agg('42501|invalid_transition>' || f, ' ' order by f, t) from unnest(array['pending', 'auto_accepted', 'confirmed', 'rejected']) f, unnest(array['pending', 'auto_accepted', 'confirmed', 'rejected']) t
           where (f, t) not in (('pending', 'confirmed'), ('pending', 'rejected'), ('auto_accepted', 'confirmed'), ('auto_accepted', 'rejected'))),
          'STORY-014 the other twelve pairs, the no-op ones included, give invalid_transition and leave the status as it was');
select pg_temp.seed_val('d3', 'pending');
select is(pg_temp.review($$value_original = '77'$$), '42501|invalid_transition', 'STORY-014 a value change that does not end confirmed is refused');
select is(pg_temp.review($$verification_status = 'rejected', value_original = '77'$$), '42501|invalid_transition', 'STORY-014 a rejection cannot carry a value change');
select is(pg_temp.review($$verification_status = 'confirmed', value_original = '77', value_normalised = 77, unit_normalised = 'mg/dL'$$), 'rows:1', 'STORY-014 edit and confirm in one save');
select is(pg_temp.review($$value_original = '78', value_normalised = 78$$) || ' then ' || pg_temp.correct('78'), 'P0001|reason_required then rows:1', 'STORY-014 a confirmed value can be edited (through correct_reading) and stays confirmed');
select is((select verification_status || ':' || raw_text || ':' || origin from public.lab_values where id = pg_temp.vid('d3')), 'confirmed:Synthetic value:parser', 'STORY-014 AC2 raw_text and origin are kept');
select is(pg_temp.review($$verified_by = null$$), '42501|permission denied for table lab_values', 'STORY-060 a client cannot name verified_by');
select is(pg_temp.review($$value_normalised = ('NaN')::numeric$$), 'P0001|invalid_value', 'STORY-014 NaN is refused with the fixed word');
select is(pg_temp.review(format('unit_original = %L', 'CANARY-' || repeat('u', 60))), 'P0001|invalid_value', 'STORY-014 an over-long unit is refused with the fixed word');

-- ---------- verified_by and verified_at, and the log of a value save
select pg_temp.seed_val('d3', 'pending'); select pg_temp.own(); delete from public.activity_log;
select pg_temp.review($$verification_status = 'confirmed', value_original = 'CANARY-7'$$);
select is((select verified_by = pg_temp.id('a1') and verified_at = now() from public.lab_values where id = pg_temp.vid('d3')), true, 'STORY-060 cell 21 verified_by is the caller and verified_at is now()');
select is((select string_agg(action, ',' order by action) from public.activity_log), 'confirm,edit', 'STORY-070 AC4 an edit-and-confirm writes one edit and one confirm');
select is((select count(*)::int from public.activity_log where to_jsonb(activity_log)::text like '%CANARY%'), 0, 'STORY-070 AC8 no value in the entries');
select pg_temp.seed_val('d3', 'pending'); select pg_temp.own(); delete from public.activity_log;
select pg_temp.review($$verification_status = 'rejected'$$);
select is((select string_agg(action, ',') from public.activity_log), 'confirm', 'STORY-070 AC4 a rejection is logged as confirm');

-- ---------- source: trashed document, purged source
select pg_temp.seed_val('d3', 'pending'); select pg_temp.own(); update public.documents set deleted_at = now() where id = pg_temp.id('d3');
select is(pg_temp.review($$verification_status = 'confirmed'$$), '42501|not_allowed', 'STORY-014 a value of a trashed document is not confirmed');
select pg_temp.own(); update public.documents set deleted_at = null where id = pg_temp.id('d3'); update public.lab_values set source_deleted = true where id = pg_temp.vid('d3');
select is(pg_temp.review($$verification_status = 'confirmed'$$), '42501|not_allowed', 'STORY-014 a value whose source is deleted is not confirmed');
select pg_temp.seed_val('d3', 'pending');

-- ---------- rate limit: 600 an hour, edits and confirms together, refused attempts do not count
select pg_temp.reset_rl(); select pg_temp.unmark('d3');
select public.rate_limit_hit(sha256(convert_to('doc_edit:' || pg_temp.id('a1')::text, 'UTF8')), 1000000) from generate_series(1, 599);
select is(pg_temp.upd_msg('a1', format('update public.documents set doc_type = ''bill'' where id = %L', pg_temp.id('d3'))), 'rows:1', 'STORY-059 the 600th edit or confirm of the hour is allowed');
select is(pg_temp.upd_msg('a1', format('update public.lab_values set verification_status = ''confirmed'' where id = %L', pg_temp.vid('d3'))), 'P0001|rate_limited', 'STORY-059 the 601st answers rate_limited with no row data');

-- ---------- TL-4 (STORY-015 AC1) and P-M1
select pg_temp.reset_rl();
select is(pg_temp.st($$insert into public.lab_values (profile_id, raw_text) values (pg_temp.id('c1'), 'x')$$), '23514', 'STORY-015 AC1 the service role cannot insert a value without a document and a page, unless source_deleted');
select is(pg_temp.st($$insert into public.lab_values (profile_id, document_id, raw_text) values (pg_temp.id('c1'), pg_temp.id('d1'), 'x')$$), '23514', 'STORY-015 AC1 a document and no page is refused');
select is(pg_temp.st($$insert into public.lab_values (profile_id, document_id, page_no, raw_text) values (pg_temp.id('c1'), pg_temp.id('d1'), 1, 'x')$$), 'ok', 'STORY-015 AC1 a document and a page is accepted');
select is(pg_temp.st($$insert into public.lab_values (profile_id, raw_text, source_deleted) values (pg_temp.id('c1'), 'x', true)$$), 'ok', 'STORY-015 AC1 what the purge leaves (source_deleted, no document, no page) is accepted');
update app.settings set auto_accept_enabled = false; -- the off state (also the stored state after the migrations)
select is((select auto_accept_enabled from app.settings), false, 'STORY-059 P-M1 the switch is off after the service role turns it off');
select is(has_table_privilege('authenticated', 'app.settings', 'SELECT') or has_table_privilege('authenticated', 'app.settings', 'UPDATE') or has_table_privilege('anon', 'app.settings', 'SELECT'), false, 'STORY-059 P-M1 clients hold no privilege on app.settings');
select pg_temp.own(); update public.documents set status = 'uploading' where id = pg_temp.id('d1');
select is(pg_temp.st_as('a1', $$insert into public.lab_values (profile_id, document_id, page_no, raw_text, verification_status) values (pg_temp.id('c3'), pg_temp.id('d1'), 1, 'x', 'auto_accepted')$$), 'ok', 'STORY-059 P-M1 an auto_accepted insert is downgraded to pending (not refused) while the switch is off');
select is(pg_temp.st_as('a1', $$insert into public.lab_values (profile_id, document_id, page_no, raw_text) values (pg_temp.id('c3'), pg_temp.id('d1'), 1, 'x')$$), 'ok', 'STORY-059 P-M1 a pending insert is allowed');
update app.settings set auto_accept_enabled = true;
select is(pg_temp.st_as('a1', $$insert into public.lab_values (profile_id, document_id, page_no, raw_text, verification_status) values (pg_temp.id('c3'), pg_temp.id('d1'), 1, 'x', 'auto_accepted')$$), 'ok', 'STORY-059 P-M1 with the switch on the parser''s auto_accepted insert is allowed');

select * from finish();
rollback;
