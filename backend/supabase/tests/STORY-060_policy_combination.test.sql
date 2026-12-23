-- STORY-060, plan row S5-A10 "how these policies combine with S4-8's trash and restore policies" (slice 5, PR S5-A10).
-- Permissive policies are OR-ed per row and column grants are per column, so the edit rules must not widen what trash and restore allow (security plan, P-M2). The edit rules are a column-list grant
-- plus one guard trigger (documents_edit_guard); the trash and restore rules stay in S4-8's guard. This file proves the two do not open a path through each other. New file: the S4-8 files
-- (STORY-060_rls_trash, STORY-061_rls_restore, STORY-082_purge_claim) are protected, are run unchanged with the new migration, and are named in the PR's command list.
begin;
select plan(52);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

-- ---------- the policies: one UPDATE policy per table, and the S4-8 one is unchanged
select is((select string_agg(policyname || ':' || permissive, ',' order by policyname) from pg_policies where schemaname = 'public' and tablename = 'documents' and cmd in ('UPDATE', 'ALL')), 'documents_update_trash_restore:PERMISSIVE', 'STORY-060 policies: documents has exactly one UPDATE policy, the S4-8 one (a second permissive policy would widen the OR)');
select is((select string_agg(policyname || ':' || permissive, ',' order by policyname) from pg_policies where schemaname = 'public' and tablename = 'lab_values' and cmd in ('UPDATE', 'ALL')), 'lab_values_update_writer:PERMISSIVE', 'STORY-060 policies: lab_values has exactly one UPDATE policy, lab_values_update_writer');
select is((select qual from pg_policies where tablename = 'documents' and policyname = 'documents_update_trash_restore') = (select qual from pg_policies where tablename = 'lab_values' and policyname = 'lab_values_update_writer') and (select with_check from pg_policies where tablename = 'documents' and policyname = 'documents_update_trash_restore') = (select with_check from pg_policies where tablename = 'lab_values' and policyname = 'lab_values_update_writer'), true, 'STORY-060 policies: both UPDATE policies have the same using and with check expression (app.can_write_profile(profile_id)), nothing wider');
select is((select qual ~ 'can_write_profile' and with_check ~ 'can_write_profile' and qual !~* '\mor\M' and with_check !~* '\mor\M' from pg_policies where tablename = 'documents' and policyname = 'documents_update_trash_restore'), true, 'STORY-060 policies: and that expression is can_write_profile alone, with no OR');
select is((select roles::text from pg_policies where tablename = 'lab_values' and policyname = 'lab_values_update_writer'), '{authenticated}', 'STORY-060 policies: lab_values_update_writer is for authenticated only');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('documents', 'lab_values') and cmd in ('DELETE', 'ALL')), 0, 'STORY-060 policies: neither table has a DELETE policy');

-- ---------- trigger order: the edit guard sorts before the trash guard (BEFORE triggers fire in name order)
select is((select t.tgname::text collate "C" < (select t2.tgname::text from pg_trigger t2 where t2.tgrelid = 'public.documents'::regclass and t2.tgfoid = to_regproc('app.documents_trash_guard') and not t2.tgisinternal) collate "C"
             from pg_trigger t where t.tgrelid = 'public.documents'::regclass and t.tgfoid = to_regproc('app.documents_edit_guard') and not t.tgisinternal), true, 'STORY-060 order: the edit guard trigger sorts before documents_trash_guard');
select is((select (t.tgtype & 2) = 2 and (t.tgtype & 16) = 16 and (t.tgtype & 1) = 1 from pg_trigger t where t.tgrelid = 'public.documents'::regclass and t.tgfoid = to_regproc('app.documents_edit_guard') and not t.tgisinternal), true, 'STORY-060 order: it is a BEFORE UPDATE trigger, for each row');

-- ---------- S4-8 regression with the edit grants in place: trash and restore by role (the S4-8 files hold the full matrix; these are the cells the edit rule could change)
select is(pg_temp.try_trash('a1', 'd3'), 'allowed', 'STORY-060 combination: the owner still trashes a document of P_X');
select is(pg_temp.try_trash('a3', 'd1'), 'allowed', 'STORY-060 combination: the member still trashes a document of the own profile');
select is(pg_temp.try_trash('a3', 'd3'), 'denied', 'STORY-060 combination: the member still cannot trash a document of P_X');
select is(pg_temp.try_trash('a4', 'd5'), 'denied', 'STORY-060 combination: a viewer sets deleted_at on a visible document: denied (the edit rule does not admit a viewer)');
select is(pg_temp.try_trash('a4', 'd1'), 'denied', 'STORY-060 combination: nor on the member''s document');
select is(pg_temp.try_trash('a5', 'd3'), 'denied', 'STORY-060 combination: nor the owner of another family on a document of G1');
select is(pg_temp.try_trash('a1', 'd6'), 'denied', 'STORY-060 combination: nor the owner of G1 on a document of G2');
select pg_temp.owner_trash('d2', now() - interval '1 day', 'a2');
select is(pg_temp.try_restore('a3', 'd2'), 'denied', 'STORY-060 combination: the member of P_M cannot restore a trashed document of the own profile uploaded by C (restore is own uploads only), though the same member may edit that profile''s other documents');
select is(pg_temp.try_restore('a1', 'd2'), 'allowed', 'STORY-060 combination: the owner restores that document (any document)');
select pg_temp.owner_trash('d4', now() - interval '1 day', 'a1');
select is(pg_temp.try_restore('a2', 'd4'), 'denied', 'STORY-060 combination: a caregiver cannot restore the owner''s upload (STORY-061: own uploads)');
select pg_temp.owner_untrash('d4'); select pg_temp.owner_trash('d3', now() - interval '1 day', 'a1');
select is(pg_temp.try_restore('a2', 'd3'), 'allowed', 'STORY-060 combination: a caregiver restores a document they uploaded');
select pg_temp.owner_untrash('d1'); select pg_temp.owner_trash('d1', now() - interval '1 day', 'a3');
select is(pg_temp.try_restore('a3', 'd1'), 'allowed', 'STORY-060 combination: the member restores their own upload');
select pg_temp.owner_trash('d5', now() - interval '1 day', 'a1');
select is(pg_temp.try_restore('a4', 'd5'), 'denied', 'STORY-060 combination: a viewer cannot restore (the viewer''s own profile)');
select pg_temp.owner_untrash('d5');

-- ---------- trash and edit never travel together: one statement that changes deleted_at and a metadata column is refused for every role, and nothing changes
create function pg_temp.mixed(p_actor text, p_doc text, p_set text, p_trashed boolean) returns text language plpgsql as $f$
declare b jsonb; r text; a jsonb;
begin
  perform pg_temp.reset_rl(); perform pg_temp.seed_doc(p_doc); perform pg_temp.owner_untrash(p_doc);
  if p_trashed then perform pg_temp.owner_trash(p_doc, now() - interval '1 day', 'a1'); end if;
  b := pg_temp.docrow(p_doc);
  r := pg_temp.upd_msg(p_actor, format('update public.documents set %s where id = %L', p_set, pg_temp.id(p_doc)));
  a := pg_temp.docrow(p_doc);
  perform pg_temp.owner_untrash(p_doc); perform pg_temp.seed_doc(p_doc);
  return r || '|unchanged=' || (a is not distinct from b)::text;
end $f$;
select is(pg_temp.mixed('a1', 'd3', $$deleted_at = now(), doc_type = 'bill'$$, false), '42501|not_allowed|unchanged=true', 'STORY-060 combination: the owner trashing and editing the type in one statement is refused (42501 not_allowed), nothing changes');
select is(pg_temp.mixed('a2', 'd4', $$deleted_at = now(), doctor = 'Dr Canary Edit'$$, false), '42501|not_allowed|unchanged=true', 'STORY-060 combination: nor the caregiver, with the doctor');
select is(pg_temp.mixed('a3', 'd1', $$deleted_at = now(), lab_or_hospital = 'Canary Lab Name'$$, false), '42501|not_allowed|unchanged=true', 'STORY-060 combination: nor the member, on the own profile, with the lab');
select is(pg_temp.mixed('a3', 'd1', $$deleted_at = now(), doc_date = '2026-01-01'$$, false), '42501|not_allowed|unchanged=true', 'STORY-060 combination: nor with the date');
select is(pg_temp.mixed('a1', 'd3', $$deleted_at = null, doc_type = 'bill'$$, true), '42501|not_allowed|unchanged=true', 'STORY-060 combination: restoring and editing in one statement is refused too, even for the owner, and the document stays in the trash');
select is(pg_temp.mixed('a2', 'd3', $$deleted_at = null, doctor = 'Dr Canary Edit'$$, true), '42501|not_allowed|unchanged=true', 'STORY-060 combination: nor the caregiver who uploaded it');
select is(pg_temp.mixed('a3', 'd2', $$deleted_at = null, doc_type = 'bill'$$, true), '42501|not_allowed|unchanged=true', 'STORY-060 combination: nor a member restoring someone else''s upload and editing it in the same statement (the smuggled edit)');
select is(pg_temp.mixed('a1', 'd3', $$deleted_at = now(), deleted_by = '00000000-0000-0000-0000-0000000000a5'$$, false) like '%|unchanged=true' and pg_temp.mixed('a1', 'd3', $$deleted_at = now(), deleted_by = '00000000-0000-0000-0000-0000000000a5'$$, false) like '42501|%', true, 'STORY-060 combination: a trash that also sends deleted_by of someone else is refused (clients cannot write deleted_by)');
select is(pg_temp.try_trash('a1', 'd3'), 'allowed', 'STORY-060 combination: trash alone is allowed');
select pg_temp.seed_doc('d3'); select pg_temp.owner_untrash('d3');
select is(pg_temp.edit_doc_cell('a1', 'd3'), 'allowed', 'STORY-060 combination: edit alone is allowed');

-- the trash still stamps who and when, whatever the edit rule: deleted_by is the caller and deleted_at is now()
select pg_temp.reset_rl(); select pg_temp.as_upd('a3', $$update public.documents set deleted_at = now() - interval '9 years' where id = '00000000-0000-0000-0000-0000000000d1'$$);
select is((select deleted_by::text || '|' || (deleted_at = now())::text from public.documents where id = pg_temp.id('d1')), pg_temp.id('a3')::text || '|true', 'STORY-060 combination: a trash by a member stores the caller and now(), not a back-dated value');
select pg_temp.owner_untrash('d1');

-- ---------- a document that cannot be checked cannot be edited: trashed, purging, uploading (documents and their values)
create function pg_temp.edit_state(p_actor text, p_doc text, p_state text) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.reset_rl(); perform pg_temp.owner_untrash(p_doc); perform pg_temp.seed_doc(p_doc);
  update public.documents set status = 'ready' where id = pg_temp.id(p_doc);
  if p_state = 'trashed' then perform pg_temp.owner_trash(p_doc, now() - interval '1 day', 'a1');
  elsif p_state = 'purging' then perform pg_temp.owner_trash(p_doc, now() - interval '40 days', 'a1'); update public.documents set status = 'purging' where id = pg_temp.id(p_doc);
  elsif p_state = 'uploading' then update public.documents set status = 'uploading' where id = pg_temp.id(p_doc);
  end if;
  r := pg_temp.upd_msg(p_actor, format('update public.documents set doc_type = %L where id = %L', 'bill', pg_temp.id(p_doc)));
  perform pg_temp.owner_untrash(p_doc); update public.documents set status = 'ready' where id = pg_temp.id(p_doc);
  return r || '|' || (select doc_type from public.documents where id = pg_temp.id(p_doc));
end $f$;
create function pg_temp.confirm_state(p_actor text, p_doc text, p_state text) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.reset_rl(); perform pg_temp.owner_untrash(p_doc); perform pg_temp.seed_val(p_doc, 'pending');
  update public.documents set status = 'ready' where id = pg_temp.id(p_doc);
  if p_state = 'trashed' then perform pg_temp.owner_trash(p_doc, now() - interval '1 day', 'a1');
  elsif p_state = 'purging' then perform pg_temp.owner_trash(p_doc, now() - interval '40 days', 'a1'); update public.documents set status = 'purging' where id = pg_temp.id(p_doc);
  elsif p_state = 'uploading' then update public.documents set status = 'uploading' where id = pg_temp.id(p_doc);
  end if;
  r := pg_temp.upd_msg(p_actor, format('update public.lab_values set verification_status = %L where id = %L', 'confirmed', pg_temp.vid(p_doc)));
  perform pg_temp.owner_untrash(p_doc); update public.documents set status = 'ready' where id = pg_temp.id(p_doc);
  return r || '|' || (select verification_status from public.lab_values where id = pg_temp.vid(p_doc));
end $f$;
select is(pg_temp.edit_state('a1', 'd3', 'ready'), 'rows:1|bill', 'STORY-060 states: control: the owner edits a ready document that is not in the trash');
select is(pg_temp.edit_state('a1', 'd3', 'trashed'), '42501|not_allowed|other', 'STORY-060 states: the owner cannot edit a document in the trash (42501 not_allowed), and the type is unchanged');
select is(pg_temp.edit_state('a2', 'd4', 'trashed'), '42501|not_allowed|other', 'STORY-060 states: nor the caregiver');
select is(pg_temp.edit_state('a3', 'd1', 'trashed'), '42501|not_allowed|other', 'STORY-060 states: nor the member, on the own profile');
select is(pg_temp.edit_state('a1', 'd3', 'purging'), '42501|not_allowed|other', 'STORY-060 states: nobody edits a document the purge job has claimed (`purging`)');
select is(pg_temp.edit_state('a3', 'd1', 'purging'), '42501|not_allowed|other', 'STORY-060 states: not even the member on the own profile');
select is(pg_temp.edit_state('a1', 'd3', 'uploading'), '42501|not_allowed|other', 'STORY-060 states: nor a document that is still `uploading`');
select is(pg_temp.edit_state('a2', 'd4', 'uploading'), '42501|not_allowed|other', 'STORY-060 states: nor for the caregiver');
select is(pg_temp.confirm_state('a1', 'd3', 'ready'), 'rows:1|confirmed', 'STORY-060 states: control: the owner confirms a value of a ready document');
select is(pg_temp.confirm_state('a1', 'd3', 'trashed'), '42501|not_allowed|pending', 'STORY-060 states: a value of a trashed document cannot be confirmed (42501 not_allowed), and stays pending');
select is(pg_temp.confirm_state('a3', 'd1', 'trashed'), '42501|not_allowed|pending', 'STORY-060 states: nor by the member on the own profile');
select is(pg_temp.confirm_state('a1', 'd3', 'purging'), '42501|not_allowed|pending', 'STORY-060 states: nor a value of a document being purged');
select is(pg_temp.confirm_state('a1', 'd3', 'uploading'), '42501|not_allowed|pending', 'STORY-060 states: nor a value of a document still uploading (it is checked once the upload is done)');
select is(pg_temp.confirm_state('a2', 'd4', 'uploading'), '42501|not_allowed|pending', 'STORY-060 states: nor for the caregiver');

-- ---------- a value whose source is gone cannot be edited or confirmed: no document to check against
select pg_temp.seed_val('d3', 'confirmed');
update public.lab_values set source_deleted = true, document_id = null, page_no = null where id = pg_temp.vid('d3');
select is(pg_temp.upd_msg('a1', $$update public.lab_values set value_original = '190' where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501|not_allowed', 'STORY-060 states: an edit of a value whose source was purged (source_deleted, no document) is refused');
select is(pg_temp.upd_msg('a1', $$update public.lab_values set verification_status = 'rejected' where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501|not_allowed', 'STORY-060 states: nor can it be rejected');
select is((select verification_status || '|' || value_original from public.lab_values where id = pg_temp.vid('d3')), 'confirmed|180', 'STORY-060 states: and it is unchanged');
-- the same for a value whose document is trashed but whose label is source_deleted false (owner SQL): the trash and the label are two facts, the guard looks at the document
select pg_temp.seed_val('d4', 'pending'); select pg_temp.owner_trash('d4', now() - interval '1 day', 'a1');
update public.lab_values set source_deleted = false where id = pg_temp.vid('d4');
select is(pg_temp.upd_msg('a1', $$update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e4'$$), '42501|not_allowed', 'STORY-060 states: a value of a trashed document is refused whatever its source_deleted label says');
select pg_temp.owner_untrash('d4');

-- ---------- the edit grants are only the listed columns: the trash columns stay as S4-8 left them
select is((select string_agg(column_name, ',' order by column_name) from information_schema.column_privileges where grantee = 'authenticated' and table_schema = 'public' and table_name = 'documents' and privilege_type = 'UPDATE') || ' ' || pg_temp.upd_msg('a1', $$update public.documents set details_checked_at = now() where id = '00000000-0000-0000-0000-0000000000d3'$$), 'deleted_at,details_checked_at,doc_date,doc_type,doctor,lab_or_hospital 42501|not_allowed', 'STORY-060 grants: clients may update exactly deleted_at, doc_date, doc_type, doctor and lab_or_hospital on documents; details_checked_at is the server''s (a write of it alone is refused)');
select is((select string_agg(column_name, ',' order by column_name) from information_schema.column_privileges where grantee = 'authenticated' and table_schema = 'public' and table_name = 'lab_values' and privilege_type = 'UPDATE'), 'marker_code,unit_normalised,unit_original,value_normalised,value_original,verification_status', 'STORY-060 grants: and exactly the six value columns on lab_values');

select * from finish();
rollback;
