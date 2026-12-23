-- STORY-059 hardening of the edit and confirm paths (slice 5, PR S5-A10): column-list grants, transitions, server-set columns, field rules, the rate limit, document state, hidden profiles,
-- error texts, the date trigger, the P-M1 switch and the shape of the new functions. New file: STORY-059_documents_hardening.test.sql is protected.
-- Contract: docs/testing/s5/S5-A10.md and docs/security/S5-A10-plan.md sections 2 and 3. Every refusal is checked for its SQLSTATE AND its fixed word.
begin;
select plan(193);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

-- like pg_temp.try_upd but returns 'SQLSTATE|message|unchanged=true/false' (or 'rows:N|unchanged=...')
create function pg_temp.try_upd_msg(p_actor text, p_table text, p_id uuid, p_set text) returns text language plpgsql as $f$
declare b jsonb := pg_temp.snap(p_table, p_id); r text;
begin
  r := pg_temp.upd_msg(p_actor, format('update public.%I set %s where id = %L', p_table, p_set, p_id));
  return r || '|unchanged=' || (pg_temp.snap(p_table, p_id) is not distinct from b)::text;
end $f$;
-- the whole error text of a refusal: SQLSTATE|message|detail|hint
create function pg_temp.upd_all(p_account text, q text) returns text language plpgsql as $f$
declare s text; m text; d text; h text;
begin perform pg_temp.act(pg_temp.id(p_account)); execute q; reset role; perform set_config('request.jwt.claims', '', true); return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text, d = pg_exception_detail, h = pg_exception_hint; reset role; perform set_config('request.jwt.claims', '', true);
  return s || '|' || m || '|' || coalesce(d, '') || '|' || coalesce(h, ''); end $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin perform pg_temp.own(); set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; return 'err:' || s || ':' || m; end $f$;
-- ---------- every column that is not in the grant: an owner's UPDATE (set to its own value) is refused with 42501 and the row is unchanged
select pg_temp.reset_rl();
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'id = id'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.id is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'profile_id = profile_id'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.profile_id is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'uploaded_by = uploaded_by'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.uploaded_by is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'status = status'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.status is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'deleted_by = deleted_by'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.deleted_by is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'replaced_by = replaced_by'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.replaced_by is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'object_key = object_key'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.object_key is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'storage_provider = storage_provider'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.storage_provider is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'sha256 = sha256'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.sha256 is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'source_sha256 = source_sha256'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.source_sha256 is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'size_bytes = size_bytes'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.size_bytes is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'mime_type = mime_type'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.mime_type is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'page_count = page_count'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.page_count is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'removed_page_count = removed_page_count'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.removed_page_count is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'encryption_version = encryption_version'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.encryption_version is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'created_at = created_at'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.created_at is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'is_handwritten = is_handwritten'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.is_handwritten is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'labels = labels'), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: documents.labels is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'id = id'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.id is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'document_id = document_id'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.document_id is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'profile_id = profile_id'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.profile_id is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'page_no = page_no'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.page_no is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'bbox = bbox'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.bbox is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'raw_text = raw_text'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.raw_text is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'ref_range_text = ref_range_text'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.ref_range_text is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'ref_low = ref_low'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.ref_low is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'ref_high = ref_high'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.ref_high is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'flag = flag'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.flag is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'confidence = confidence'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.confidence is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'origin = origin'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.origin is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'verified_by = verified_by'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.verified_by is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'verified_at = verified_at'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.verified_at is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'taken_on = taken_on'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.taken_on is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'source_deleted = source_deleted'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.source_deleted is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d3'), 'source_summary = source_summary'), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening: lab_values.source_summary is not writable by a client (even by an owner, even set to its own value): 42501, row unchanged');
select is((select string_agg(column_name, ',' order by column_name) from information_schema.column_privileges where grantee = 'authenticated' and table_schema = 'public' and table_name = 'documents' and privilege_type = 'UPDATE' and column_name <> 'deleted_at') || ' ' || pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), 'details_checked_at = now()'), 'details_checked_at,doc_date,doc_type,doctor,lab_or_hospital 42501|not_allowed|unchanged=true', 'STORY-059 hardening: the only documents columns a client may update, besides deleted_at, are the four metadata fields; details_checked_at is the server''s (a write of it alone is refused)');
select is((select string_agg(column_name, ',' order by column_name) from information_schema.column_privileges where grantee = 'authenticated' and table_schema = 'public' and table_name = 'lab_values' and privilege_type = 'UPDATE'), 'marker_code,unit_normalised,unit_original,value_normalised,value_original,verification_status', 'STORY-059 hardening: the only lab_values columns a client may update are the five value fields and verification_status');
select is((select count(*)::int from information_schema.column_privileges where grantee in ('anon', 'public') and table_schema = 'public' and table_name in ('documents', 'lab_values') and privilege_type = 'UPDATE'), 0, 'STORY-059 hardening: the anonymous role holds no UPDATE privilege on either table');
-- ---------- STORY-059 cell 20 regression: moving a document or a value to another profile is still denied
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d1'), $$profile_id = '00000000-0000-0000-0000-0000000000c2'$$), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening cell 20: O cannot move a document to another profile');
select is(pg_temp.try_upd_msg('a1', 'lab_values', pg_temp.vid('d1'), $$profile_id = '00000000-0000-0000-0000-0000000000c2'$$), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening cell 20: O cannot move a value to another profile');
select is(pg_temp.try_upd_msg('a2', 'documents', pg_temp.id('d1'), $$profile_id = '00000000-0000-0000-0000-0000000000c2'$$), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening cell 20: C cannot move a document to another profile');
select is(pg_temp.try_upd_msg('a2', 'lab_values', pg_temp.vid('d1'), $$profile_id = '00000000-0000-0000-0000-0000000000c2'$$), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening cell 20: C cannot move a value to another profile');
select is(pg_temp.try_upd_msg('a3', 'documents', pg_temp.id('d1'), $$profile_id = '00000000-0000-0000-0000-0000000000c2'$$), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening cell 20: M cannot move a document to another profile');
select is(pg_temp.try_upd_msg('a3', 'lab_values', pg_temp.vid('d1'), $$profile_id = '00000000-0000-0000-0000-0000000000c2'$$), '42501|permission denied for table lab_values|unchanged=true', 'STORY-059 hardening cell 20: M cannot move a value to another profile');
-- ---------- labels and is_handwritten are system facts, set at insert only (team lead, 21 Dec 2026)
update public.documents set labels = array['not_optimised'], is_handwritten = true where id = pg_temp.id('d3');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), $$labels = '{}'$$), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: a client cannot clear the label ''Not optimised'' (42501)');
select is(pg_temp.try_upd_msg('a2', 'documents', pg_temp.id('d3'), $$is_handwritten = false$$), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: a client cannot flip is_handwritten (42501)');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d3'), $$doc_type = 'bill', labels = '{}'$$), '42501|permission denied for table documents|unchanged=true', 'STORY-059 hardening: an edit that also names labels is refused as a whole, nothing is stored');
select is((select labels::text || '|' || is_handwritten::text from public.documents where id = pg_temp.id('d3')), '{not_optimised}|true', 'STORY-059 hardening: the stored labels and handwritten flag are unchanged');
update public.documents set labels = '{}', is_handwritten = false where id = pg_temp.id('d3');
create function pg_temp.trans(p_from text, p_set text) returns text language plpgsql as $f$
declare r text; b jsonb; a jsonb;
begin
  perform pg_temp.reset_rl(); perform pg_temp.seed_val('d3', p_from); b := pg_temp.valrow('d3');
  r := pg_temp.upd_msg('a1', format('update public.lab_values set %s where id = %L', p_set, pg_temp.vid('d3')));
  a := pg_temp.valrow('d3');
  return r || '|' || case when r like 'rows:%' then 'changed=' || (a is distinct from b)::text else 'unchanged=' || (a is not distinct from b)::text end;
end $f$;
-- ---------- every (from, to) pair of the four statuses, status only, by the owner: four are allowed, twelve are refused with the fixed word and leave the row unchanged
select is(pg_temp.trans('pending', 'verification_status = ''pending'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: pending to pending (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('pending', 'verification_status = ''auto_accepted'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: pending to auto_accepted (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('pending', 'verification_status = ''confirmed'''), 'rows:1|changed=true', 'STORY-060 transitions: pending to confirmed (status only) is allowed');
select is(pg_temp.trans('pending', 'verification_status = ''rejected'''), 'rows:1|changed=true', 'STORY-060 transitions: pending to rejected (status only) is allowed');
select is(pg_temp.trans('auto_accepted', 'verification_status = ''pending'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: auto_accepted to pending (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('auto_accepted', 'verification_status = ''auto_accepted'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: auto_accepted to auto_accepted (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('auto_accepted', 'verification_status = ''confirmed'''), 'rows:1|changed=true', 'STORY-060 transitions: auto_accepted to confirmed (status only) is allowed');
select ok(pg_temp.trans('auto_accepted', 'verification_status = ''rejected''') in ('42501|invalid_transition|unchanged=true', 'P0001|reason_required|unchanged=true'), 'STORY-113 v1 transitions: auto_accepted to rejected (status only) is refused, row unchanged');
select is(pg_temp.trans('confirmed', 'verification_status = ''pending'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: confirmed to pending (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('confirmed', 'verification_status = ''auto_accepted'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: confirmed to auto_accepted (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('confirmed', 'verification_status = ''confirmed'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: confirmed to confirmed (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('confirmed', 'verification_status = ''rejected'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: confirmed to rejected (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('rejected', 'verification_status = ''pending'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: rejected to pending (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('rejected', 'verification_status = ''auto_accepted'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: rejected to auto_accepted (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('rejected', 'verification_status = ''confirmed'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: rejected to confirmed (status only) is refused: 42501 invalid_transition, row unchanged');
select is(pg_temp.trans('rejected', 'verification_status = ''rejected'''), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: rejected to rejected (status only) is refused: 42501 invalid_transition, row unchanged');
-- ADR-012: a charted value is changed through correct_reading; the direct PATCH says why it is refused
create function pg_temp.fix(p_from text, p_set text) returns text language plpgsql as $f$
declare p text; r text; b jsonb;
begin
  p := pg_temp.trans(p_from, p_set);
  b := pg_temp.valrow('d3');
  r := pg_temp.upd_msg('a1', format('select public.correct_reading(%L::uuid, %s, %L, %L, 191, %L, %L, %L, null)', pg_temp.vid('d3'), b->>'version', '191', 'mg/dL', 'mg/dL', 'CHOL', 'read_wrong'));
  return p || ' then ' || r || '|changed=' || (pg_temp.valrow('d3') is distinct from b)::text || '|' || (pg_temp.valrow('d3')->>'value_original') || '|' || (pg_temp.valrow('d3')->>'verification_status');
end $f$;
-- ---------- value columns: only a save that ends `confirmed` may change them
select is(pg_temp.trans('pending', 'value_original = ''191'', value_normalised = 191, verification_status = ''confirmed'''), 'rows:1|changed=true', 'STORY-014 AC2 transitions: from pending to confirmed with a value change: a save that confirms may change the value');
select is(pg_temp.fix('auto_accepted', 'value_original = ''191'', value_normalised = 191, verification_status = ''confirmed'''), 'P0001|reason_required|unchanged=true then rows:1|changed=true|191|confirmed', 'STORY-014 AC2 transitions: from auto_accepted to confirmed with a value change: a save that confirms an auto-accepted value may change it');
select is(pg_temp.fix('confirmed', 'value_original = ''191'', value_normalised = 191, verification_status = ''confirmed'''), 'P0001|reason_required|unchanged=true then rows:1|changed=true|191|confirmed', 'STORY-014 AC2 transitions: from confirmed to confirmed with a value change: an edit of a confirmed value (status stays confirmed, a column differs) is allowed');
select is(pg_temp.trans('pending', 'value_original = ''191'', value_normalised = 191, verification_status = ''pending'''), '42501|invalid_transition|unchanged=true', 'STORY-014 AC2 transitions: from pending to pending with a value change: a value change that leaves the status pending is refused');
select is(pg_temp.trans('auto_accepted', 'value_original = ''191'', value_normalised = 191, verification_status = ''auto_accepted'''), '42501|invalid_transition|unchanged=true', 'STORY-014 AC2 transitions: from auto_accepted to auto_accepted with a value change: a value change that leaves the status auto_accepted is refused');
select is(pg_temp.trans('pending', 'value_original = ''191'', value_normalised = 191, verification_status = ''rejected'''), '42501|invalid_transition|unchanged=true', 'STORY-014 AC2 transitions: from pending to rejected with a value change: a rejection may not change the value');
select is(pg_temp.trans('auto_accepted', 'value_original = ''191'', value_normalised = 191, verification_status = ''rejected'''), '42501|invalid_transition|unchanged=true', 'STORY-014 AC2 transitions: from auto_accepted to rejected with a value change: a rejection of an auto-accepted value may not change the value');
select is(pg_temp.trans('confirmed', 'value_original = ''191'', value_normalised = 191, verification_status = ''rejected'''), '42501|invalid_transition|unchanged=true', 'STORY-014 AC2 transitions: from confirmed to rejected with a value change: confirmed to rejected with a value change is refused');
select is(pg_temp.trans('confirmed', 'value_original = ''191'', value_normalised = 191, verification_status = ''pending'''), '42501|invalid_transition|unchanged=true', 'STORY-014 AC2 transitions: from confirmed to pending with a value change: confirmed back to pending with a value change is refused');
select is(pg_temp.trans('rejected', 'value_original = ''191'', value_normalised = 191, verification_status = ''rejected'''), '42501|invalid_transition|unchanged=true', 'STORY-014 AC2 transitions: from rejected to rejected with a value change: a rejected value cannot be edited');
select is(pg_temp.trans('rejected', 'value_original = ''191'', value_normalised = 191, verification_status = ''confirmed'''), '42501|invalid_transition|unchanged=true', 'STORY-014 AC2 transitions: from rejected to confirmed with a value change: a rejected value cannot be confirmed with an edit');
select is(pg_temp.trans('confirmed', $$value_original = '180', verification_status = 'confirmed'$$), '42501|invalid_transition|unchanged=true', 'STORY-060 transitions: confirmed to confirmed with every column the same is refused (no silent no-op that re-stamps who and when and writes a log entry)');
select is(pg_temp.trans('pending', $$value_original = '191'$$), '42501|invalid_transition|unchanged=true', 'STORY-014 AC2 transitions: a value-column change with no status in the statement, on a pending value, is refused');
select is(pg_temp.fix('confirmed', $$value_original = '191'$$), 'P0001|reason_required|unchanged=true then rows:1|changed=true|191|confirmed', 'STORY-014 AC2 transitions: the same on a confirmed value is an edit and is allowed (the status stays confirmed)');
select pg_temp.reset_rl(); select pg_temp.seed_val('d3', 'confirmed'); update public.lab_values set confidence = 0.42, origin = 'gemini_nano' where id = pg_temp.vid('d3');
select pg_temp.as_upd('a2', $$select public.correct_reading(v.id, v.version, '182', 'mg/dL', 182, 'mg/dL', 'CHOL', 'read_wrong', null) from public.lab_values v where v.id = '00000000-0000-0000-0000-0000000000e3'$$);
select is((select raw_text || '|' || origin || '|' || confidence::text || '|' || verification_status || '|' || value_original || '|' || verified_by::text from public.lab_values where id = pg_temp.vid('d3')), 'Synthetic value|gemini_nano|0.42|confirmed|182|00000000-0000-0000-0000-0000000000a2', 'STORY-014 AC2 an edit stores 182, keeps what was read (raw_text), the origin and the confidence, leaves the status confirmed, and the editor becomes verified_by');
update public.lab_values set origin = 'parser', confidence = null where id = pg_temp.vid('d3'); select pg_temp.seed_val('d3', 'pending');
-- ---------- a value labelled source_deleted is refused even when the document row is still there
update public.lab_values set source_deleted = true where id = pg_temp.vid('d3');
select is(pg_temp.upd_msg('a1', $$update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501|not_allowed', 'STORY-060 source: a confirm of a value labelled source_deleted is refused (42501 not_allowed)');
select is(pg_temp.upd_msg('a1', $$update public.lab_values set value_original = '5', verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501|not_allowed', 'STORY-060 source: and an edit');
select pg_temp.seed_val('d3', 'pending');
create function pg_temp.hammer(p_actor text, p_doc text, p_n int) returns int language plpgsql as $f$
declare i int; m text;
begin
  perform pg_temp.reset_rl(); perform pg_temp.seed_val(p_doc, 'confirmed');
  perform pg_temp.act(pg_temp.id(p_actor));
  for i in 1..p_n loop
    begin
      execute format('select public.correct_reading(v.id, v.version, %L, %L, %s, %L, %L, %L, null) from public.lab_values v where v.id = %L',
                     case when i % 2 = 1 then '181' else '182' end, 'mg/dL', case when i % 2 = 1 then 181 else 182 end, 'mg/dL', 'CHOL', 'read_wrong', pg_temp.vid(p_doc));
    exception when others then
      get stacked diagnostics m = message_text; reset role; perform set_config('request.jwt.claims', '', true);
      if m = 'rate_limited' then return i; end if; return -i;
    end;
  end loop;
  reset role; perform set_config('request.jwt.claims', '', true); return 0;
end $f$;
select set_config('s5a10.first_refused', pg_temp.hammer('a1', 'd1', 1500)::text, true);
select is(current_setting('s5a10.first_refused')::int > 100, true, 'STORY-059 rate limit: the limit is at least 100 edits an hour (one reviewer confirming one big report value by value is not locked out; the largest synthetic golden fixture has 13 values, real panels up to about 70)');
select is(current_setting('s5a10.first_refused')::int between 101 and 1001, true, 'STORY-059 rate limit: and there is a limit, at most 1,000 an hour: an edit up to the 1,001st is refused with the fixed word rate_limited');
select pg_temp.seed_doc('d1'); select pg_temp.seed_val('d1', 'pending');
select is(pg_temp.try_upd_msg('a1', 'documents', pg_temp.id('d1'), $$doc_type = 'bill'$$), 'P0001|rate_limited|unchanged=true', 'STORY-059 rate limit: the next edit by the same account is refused with exactly `rate_limited` (P0001) and the document is unchanged');
select is(pg_temp.upd_msg('a1', $$update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e3'$$), 'P0001|rate_limited', 'STORY-059 rate limit: a confirm by the same account is refused too (edits and confirms share one limit)');
select is(pg_temp.upd_all('a1', $$update public.documents set lab_or_hospital = 'CANARY-lab' where id = '00000000-0000-0000-0000-0000000000d1'$$), 'P0001|rate_limited||', 'STORY-059 error text: the rate_limited refusal carries the fixed word only: no detail, no hint, no value');
select is(pg_temp.try_trash('a1', 'd3'), 'allowed', 'STORY-059 rate limit: a trash by the same account is not counted in it (it has its own limit)');
select pg_temp.owner_untrash('d3');
select is(pg_temp.try_upd_msg('a2', 'documents', pg_temp.id('d4'), $$doc_type = 'bill'$$), 'rows:1|unchanged=false', 'STORY-059 rate limit: another account has its own count');
select pg_temp.seed_doc('d4'); select pg_temp.reset_rl(); select pg_temp.owner_trash('d4', now() - interval '1 day', 'a1');
select set_config('s5a10.refused', (select count(*) from generate_series(1, 700) g where pg_temp.upd_msg('a2', $$update public.documents set doc_type = 'bill' where id = '00000000-0000-0000-0000-0000000000d4'$$) = '42501|not_allowed')::text, true);
select is(current_setting('s5a10.refused'), '700', 'STORY-059 rate limit: 700 refused attempts (an edit of a trashed document) are refused with not_allowed every time, never with rate_limited');
select pg_temp.owner_untrash('d4');
select is(pg_temp.try_upd_msg('a2', 'documents', pg_temp.id('d4'), $$doc_type = 'bill'$$), 'rows:1|unchanged=false', 'STORY-059 rate limit: refused attempts do not count: the same account''s next valid edit is allowed');
select pg_temp.seed_doc('d4'); select pg_temp.reset_rl(); select pg_temp.seed_val('d3', 'pending'); insert into public.lab_values (document_id, profile_id, page_no, raw_text) select pg_temp.id('d3'), pg_temp.id('c7'), 1, 'Synthetic value' from generate_series(1, 99);
select is((select count(*)::int from public.lab_values v where v.document_id = pg_temp.id('d3') and pg_temp.as_upd('a1', format('update public.lab_values set verification_status = %L where id = %L', 'confirmed', v.id)) = 'rows:1'), 100, 'STORY-059 rate limit: one reviewer confirms 100 values of one report one by one in one sitting without being locked out');
alter table public.lab_values disable trigger lab_values_never_back_to_pending; -- STORY-113 AC3: a test reset
update public.lab_values set verification_status = 'pending', verified_by = null, verified_at = null where document_id = pg_temp.id('d3'); select pg_temp.reset_rl();
alter table public.lab_values enable trigger lab_values_never_back_to_pending;
select is(pg_temp.as_upd('a1', $$update public.lab_values set verification_status = 'confirmed' where document_id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:100', 'STORY-059 rate limit: and the same 100 in one PATCH');
delete from public.lab_values where document_id = pg_temp.id('d3') and id <> pg_temp.vid('d3'); select pg_temp.seed_val('d3', 'pending'); select pg_temp.reset_rl();
-- ---------- hidden profiles: P_Y (adult, consent withdrawn) and P_K (child waiting for approval) are visible to O and C but not writable
select is(pg_temp.edit_doc_cell('a1', 'd7'), 'denied', 'STORY-059 hidden: Owner cannot edit a document of P_Y (consent not live): refused, row unchanged');
select is(pg_temp.confirm_cell('a1', 'd7'), 'denied', 'STORY-060 hidden: Owner cannot confirm a value of P_Y (consent not live): refused, row unchanged');
select is(pg_temp.edit_doc_cell('a1', 'd8'), 'denied', 'STORY-059 hidden: Owner cannot edit a document of P_K (consent not live): refused, row unchanged');
select is(pg_temp.confirm_cell('a1', 'd8'), 'denied', 'STORY-060 hidden: Owner cannot confirm a value of P_K (consent not live): refused, row unchanged');
select is(pg_temp.edit_doc_cell('a2', 'd7'), 'denied', 'STORY-059 hidden: Caregiver cannot edit a document of P_Y (consent not live): refused, row unchanged');
select is(pg_temp.confirm_cell('a2', 'd7'), 'denied', 'STORY-060 hidden: Caregiver cannot confirm a value of P_Y (consent not live): refused, row unchanged');
select is(pg_temp.edit_doc_cell('a2', 'd8'), 'denied', 'STORY-059 hidden: Caregiver cannot edit a document of P_K (consent not live): refused, row unchanged');
select is(pg_temp.confirm_cell('a2', 'd8'), 'denied', 'STORY-060 hidden: Caregiver cannot confirm a value of P_K (consent not live): refused, row unchanged');
update public.consent_records set withdrawn_at = null where subject_profile_id = pg_temp.id('c8') and kind = 'managed_adult'; update public.profiles set approved_at = now(), approved_by = pg_temp.id('a1') where id = pg_temp.id('c9');
select is(pg_temp.edit_doc_cell('a1', 'd7'), 'allowed', 'STORY-059 hidden: after a live consent is restored, Owner edits a document of P_Y');
select is(pg_temp.edit_doc_cell('a1', 'd8'), 'allowed', 'STORY-059 hidden: after a live consent is restored, Owner edits a document of P_K');
select is(pg_temp.edit_doc_cell('a2', 'd7'), 'allowed', 'STORY-059 hidden: after a live consent is restored, Caregiver edits a document of P_Y');
select is(pg_temp.edit_doc_cell('a2', 'd8'), 'allowed', 'STORY-059 hidden: after a live consent is restored, Caregiver edits a document of P_K');
select is(pg_temp.confirm_cell('a1', 'd7'), 'allowed', 'STORY-060 hidden: and confirms a value of P_Y');
select is(pg_temp.confirm_cell('a2', 'd8'), 'allowed', 'STORY-060 hidden: and the caregiver a value of P_K');
create function pg_temp.field(p_field text, p_value text) returns text language plpgsql as $f$
declare r text; s text;
begin
  perform pg_temp.reset_rl(); perform pg_temp.seed_doc('d3'); perform pg_temp.own();
  update public.documents set lab_or_hospital = 'Seed Lab', doctor = 'Seed Doc' where id = pg_temp.id('d3');
  r := pg_temp.upd_msg('a1', format('update public.documents set %I = %L where id = %L', p_field, p_value, pg_temp.id('d3')));
  s := coalesce(pg_temp.docrow('d3')->>p_field, '<null>');
  return r || '|' || s;
end $f$;
-- ---------- field rules, both sides of each boundary (the guard speaks before any constraint)
select is((pg_temp.field('doc_date', '1899-12-31')), 'P0001|invalid_doc_date|<null>', 'STORY-059 field rules: doc_date 1899-12-31 is refused (invalid_doc_date)');
select is((pg_temp.field('doc_date', '1900-01-01')), 'rows:1|1900-01-01', 'STORY-059 field rules: doc_date 1900-01-01 is allowed');
select is((pg_temp.field('doc_date', (current_date + 1)::text) = 'rows:1|' || (current_date + 1)::text), true, 'STORY-059 field rules: tomorrow is allowed (a report dated in another time zone)');
select is((pg_temp.field('doc_date', (current_date + 2)::text)), 'P0001|invalid_doc_date|<null>', 'STORY-059 field rules: the day after tomorrow is refused');
select is((pg_temp.field('lab_or_hospital', repeat('a', 200)) = 'rows:1|' || repeat('a', 200)), true, 'STORY-059 field rules: a lab of 200 characters is allowed');
select is((pg_temp.field('lab_or_hospital', repeat('a', 201))), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab of 201 characters is refused (invalid_lab) and the stored lab is unchanged');
select is((pg_temp.field('doctor', repeat('a', 200)) = 'rows:1|' || repeat('a', 200)), true, 'STORY-059 field rules: a doctor of 200 characters is allowed');
select is((pg_temp.field('doctor', repeat('a', 201))), 'P0001|invalid_doctor|Seed Doc', 'STORY-059 field rules: a doctor of 201 characters is refused (invalid_doctor)');
select is((pg_temp.field('lab_or_hospital', '  ' || repeat('a', 200) || '     ') = 'rows:1|' || repeat('a', 200)), true, 'STORY-059 field rules: the length counts after trimming (200 characters with spaces around are allowed, stored trimmed)');
select is((pg_temp.field('lab_or_hospital', 'Bad' || chr(8238) || 'Lab')), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab holding U+202E (right-to-left override) is refused (invalid_lab), nothing stored');
select is((pg_temp.field('lab_or_hospital', 'Bad' || chr(8234) || 'Lab')), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab holding U+202A is refused (invalid_lab), nothing stored');
select is((pg_temp.field('lab_or_hospital', 'Bad' || chr(8294) || 'Lab')), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab holding U+2066 is refused (invalid_lab), nothing stored');
select is((pg_temp.field('lab_or_hospital', 'Bad' || chr(8297) || 'Lab')), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab holding U+2069 is refused (invalid_lab), nothing stored');
select is((pg_temp.field('lab_or_hospital', 'Bad' || chr(10) || 'Lab')), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab holding a newline is refused (invalid_lab), nothing stored');
select is((pg_temp.field('lab_or_hospital', 'Bad' || chr(9) || 'Lab')), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab holding a tab is refused (invalid_lab), nothing stored');
select is((pg_temp.field('lab_or_hospital', 'Bad' || chr(1) || 'Lab')), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab holding a NUL-adjacent control U+0001 is refused (invalid_lab), nothing stored');
select is((pg_temp.field('lab_or_hospital', 'Bad' || chr(127) || 'Lab')), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab holding U+007F is refused (invalid_lab), nothing stored');
select is((pg_temp.field('lab_or_hospital', 'Bad' || chr(133) || 'Lab')), 'P0001|invalid_lab|Seed Lab', 'STORY-059 field rules: a lab holding a C1 control U+0085 is refused (invalid_lab), nothing stored');
select is((pg_temp.field('doctor', 'Dr' || chr(8238) || 'Name')), 'P0001|invalid_doctor|Seed Doc', 'STORY-059 field rules: a doctor holding U+202E is refused (invalid_doctor)');
select is((pg_temp.field('doctor', 'Dr' || chr(10) || 'Name')), 'P0001|invalid_doctor|Seed Doc', 'STORY-059 field rules: a doctor holding a newline is refused (invalid_doctor)');
select is((pg_temp.field('doctor', 'Dr' || chr(8295) || 'Name')), 'P0001|invalid_doctor|Seed Doc', 'STORY-059 field rules: a doctor holding U+2067 is refused (invalid_doctor)');
select is((pg_temp.field('lab_or_hospital', 'Normal Lab, Pune')), 'rows:1|Normal Lab, Pune', 'STORY-059 field rules: ''Normal Lab, Pune'' is allowed');
select is((pg_temp.field('lab_or_hospital', '')), 'rows:1|<null>', 'STORY-059 field rules: an empty lab becomes null');
select is((pg_temp.field('doctor', '   ')), 'rows:1|<null>', 'STORY-059 field rules: a doctor of spaces becomes null');
select is((pg_temp.field('doctor', '  Dr Rao  ')), 'rows:1|Dr Rao', 'STORY-059 field rules: a doctor is stored trimmed');
select is((pg_temp.field('lab_or_hospital', 'Cafe' || chr(769)) = 'rows:1|Caf' || chr(233) || '' and length(pg_temp.docrow('d3')->>'lab_or_hospital') = 4), true, 'STORY-059 field rules: ''e'' plus a combining accent is stored as the composed character (NFC): the stored lab has 4 characters');
select is((pg_temp.field('doc_type', 'CANARY-doc_type')), 'P0001|invalid_doc_type|other', 'STORY-059 field rules: a type outside the nine is refused (invalid_doc_type), nothing stored');
-- ---------- no health text in any error: the whole text of each refusal is the fixed word
select pg_temp.reset_rl(); select pg_temp.seed_doc('d3'); select pg_temp.seed_val('d3', 'pending');
select is(pg_temp.upd_all('a1', $$update public.documents set doc_type = 'CANARY-doc_type' where id = '00000000-0000-0000-0000-0000000000d3'$$), 'P0001|invalid_doc_type||', 'STORY-059 error text: invalid_doc_type, nothing else (no detail, no hint, no value)');
select is(pg_temp.upd_all('a1', $$update public.documents set doc_date = '1000-01-01' where id = '00000000-0000-0000-0000-0000000000d3'$$), 'P0001|invalid_doc_date||', 'STORY-059 error text: invalid_doc_date, nothing else');
select is(pg_temp.upd_all('a1', format($$update public.documents set lab_or_hospital = %L where id = '00000000-0000-0000-0000-0000000000d3'$$, 'CANARY-lab' || chr(8238))), 'P0001|invalid_lab||', 'STORY-059 error text: invalid_lab, nothing else');
select is(pg_temp.upd_all('a1', format($$update public.documents set doctor = %L where id = '00000000-0000-0000-0000-0000000000d3'$$, 'CANARY-doctor' || chr(10))), 'P0001|invalid_doctor||', 'STORY-059 error text: invalid_doctor, nothing else');
select is(pg_temp.upd_all('a1', format($$update public.lab_values set value_original = %L, verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e3'$$, 'CANARY-value' || repeat('x', 101))), 'P0001|invalid_value||', 'STORY-059 error text: invalid_value, nothing else (a 113-character value is caught by the guard before the column check)');
select is(pg_temp.upd_all('a1', $$update public.lab_values set value_original = 'CANARY-value' where id = '00000000-0000-0000-0000-0000000000e3'$$), '42501|invalid_transition||', 'STORY-059 error text: invalid_transition, nothing else');
select pg_temp.owner_trash('d3', now() - interval '1 day', 'a1');
select is(pg_temp.upd_all('a1', $$update public.documents set lab_or_hospital = 'CANARY-lab' where id = '00000000-0000-0000-0000-0000000000d3'$$), '42501|not_allowed||', 'STORY-059 error text: not_allowed, nothing else');
select pg_temp.owner_untrash('d3');
-- invalid_value: both sides of each bound, and the numbers that are not numbers (a value save that ends confirmed)
create function pg_temp.valsave(p_set text) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.reset_rl(); perform pg_temp.seed_val('d3', 'pending');
  r := pg_temp.upd_msg('a1', format('update public.lab_values set %s, verification_status = %L where id = %L', p_set, 'confirmed', pg_temp.vid('d3')));
  return r || '|' || (select verification_status from public.lab_values where id = pg_temp.vid('d3'));
end $f$;
select is(pg_temp.valsave('value_normalised = ' || quote_literal('NaN')), 'P0001|invalid_value|pending', 'STORY-059 value rules: NaN is refused (invalid_value), the value stays pending');
select is(pg_temp.valsave('value_normalised = ' || quote_literal('Infinity')), 'P0001|invalid_value|pending', 'STORY-059 value rules: Infinity is refused');
select is(pg_temp.valsave('value_normalised = ' || quote_literal('-Infinity')), 'P0001|invalid_value|pending', 'STORY-059 value rules: -Infinity is refused');
select is(pg_temp.valsave('value_normalised = 182.5'), 'rows:1|confirmed', 'STORY-059 value rules: a finite number is allowed');
select is(pg_temp.valsave('value_original = repeat(' || quote_literal('9') || ', 100)'), 'rows:1|confirmed', 'STORY-059 value rules: value_original of 100 characters is allowed');
select is(pg_temp.valsave('value_original = repeat(' || quote_literal('9') || ', 101)'), 'P0001|invalid_value|pending', 'STORY-059 value rules: 101 characters is refused');
select is(pg_temp.valsave('marker_code = repeat(' || quote_literal('m') || ', 100)'), 'rows:1|confirmed', 'STORY-059 value rules: marker_code of 100 characters is allowed');
select is(pg_temp.valsave('marker_code = repeat(' || quote_literal('m') || ', 101)'), 'P0001|invalid_value|pending', 'STORY-059 value rules: marker_code of 101 characters is refused');
select is(pg_temp.valsave('unit_original = repeat(' || quote_literal('u') || ', 50)'), 'rows:1|confirmed', 'STORY-059 value rules: unit_original of 50 characters is allowed');
select is(pg_temp.valsave('unit_original = repeat(' || quote_literal('u') || ', 51)'), 'P0001|invalid_value|pending', 'STORY-059 value rules: 51 characters is refused');
select is(pg_temp.valsave('unit_normalised = repeat(' || quote_literal('u') || ', 51)'), 'P0001|invalid_value|pending', 'STORY-059 value rules: unit_normalised of 51 characters is refused');
select pg_temp.seed_val('d3', 'pending');
-- ---------- the date trigger: taken_on follows doc_date in the same statement, with the one `edit` entry
select pg_temp.reset_rl(); select pg_temp.seed_doc('d3'); select pg_temp.seed_val('d3', 'pending'); select pg_temp.seed_val('d4', 'pending'); insert into public.lab_values (document_id, profile_id, page_no, raw_text) values (pg_temp.id('d3'), pg_temp.id('c7'), 1, 'Synthetic value'); delete from public.activity_log;
select is(pg_temp.as_upd('a1', $$update public.documents set doc_date = '2026-02-03' where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-059 date: the owner changes the date of D_X_C');
select is((select string_agg(coalesce(taken_on::text, 'null'), ',') from public.lab_values where document_id = pg_temp.id('d3')), '2026-02-03,2026-02-03', 'STORY-059 date: both values of the document now carry taken_on 2026-02-03 (a trend on the wrong year is the harm)');
select is((select taken_on::text from public.lab_values where id = pg_temp.vid('d4')), null, 'STORY-059 date: a value of another document is not touched');
select is((select count(*)::int from public.activity_log), 1, 'STORY-059 date: exactly one entry for the statement (an `edit`), none for the values it moved');
select is((select action from public.activity_log), 'edit', 'STORY-059 date: and it is an `edit`');
select pg_temp.unmark('d3');
select is(pg_temp.as_upd('a1', $$update public.documents set doc_date = null where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-059 date: clearing the date');
select is((select count(*)::int from public.lab_values where document_id = pg_temp.id('d3') and taken_on is null), 2, 'STORY-059 date: clears taken_on of its values (they follow)');
select pg_temp.unmark('d3');
select is(pg_temp.as_upd('a1', $$update public.documents set doc_type = 'bill' where id = '00000000-0000-0000-0000-0000000000d3'$$) || '|' || (select count(*)::int from public.lab_values where document_id = pg_temp.id('d3') and taken_on is not null), 'rows:1|0', 'STORY-059 date: an edit that does not touch the date does not touch taken_on');
-- ---------- P-M1: the server switch for auto_accepted values
select pg_temp.seed_doc('d3'); update public.documents set status = 'uploading' where id in (pg_temp.id('d3'), pg_temp.id('d1'), pg_temp.id('d5'));
select is(pg_temp.svc('select auto_accept_enabled::text from app.settings'), 'false', 'STORY-059 P-M1: after migration 20261222080000 the stored switch is off');
update app.settings set auto_accept_enabled = false; -- this block tests the off state, so it starts there
select is(pg_temp.svc('select auto_accept_enabled::text from app.settings'), 'false', 'STORY-059 P-M1: the switch reads off once the service role has turned it off');
select is((select count(*)::int from app.settings), 1, 'STORY-059 P-M1: app.settings holds one row');
create function pg_temp.ins_status(p_actor text, q text, p_id uuid) returns text language plpgsql as $f$ declare r text; begin r := pg_temp.as_upd(p_actor, q); return r || '|' || coalesce((select verification_status from public.lab_values where id = p_id), 'none'); end $f$;
select is(pg_temp.ins_status('a1', $$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-00000000a1a1', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'auto_accepted')$$, '00000000-0000-0000-0000-00000000a1a1'), 'rows:1|pending', 'STORY-059 P-M1 (after 20261222080000: a downgrade, not a refusal): with the switch off, Owner auto_accepted insert is stored as pending, never as auto_accepted');
select is(pg_temp.ins_status('a2', $$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-00000000a1a2', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'auto_accepted')$$, '00000000-0000-0000-0000-00000000a1a2'), 'rows:1|pending', 'STORY-059 P-M1 (after 20261222080000: a downgrade, not a refusal): with the switch off, Caregiver auto_accepted insert is stored as pending, never as auto_accepted');
select is(pg_temp.ins_status('a3', $$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-00000000a1a3', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c3', 1, 'Synthetic value', 'parser', 'auto_accepted')$$, '00000000-0000-0000-0000-00000000a1a3'), 'rows:1|pending', 'STORY-059 P-M1 (after 20261222080000: a downgrade, not a refusal): with the switch off, Member (own profile) auto_accepted insert is stored as pending, never as auto_accepted');
select is(pg_temp.as_upd('a4', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000c4', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), '42501', 'STORY-059 P-M1: with the switch off, Viewer cannot insert an auto_accepted value (42501)');
select is(pg_temp.as_upd('a1', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'pending')$$), 'rows:1', 'STORY-059 P-M1: with the switch off, a pending insert is allowed');
select is(pg_temp.as_upd('a3', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c3', 1, 'Synthetic value', 'gemini_nano', 'pending')$$), 'rows:1', 'STORY-059 P-M1: a pending Gemini Nano suggestion is allowed');
select is(pg_temp.upd_msg('a1', 'select * from app.settings') like '42501|%', true, 'STORY-059 P-M1: an owner cannot read app.settings (42501)');
select is(pg_temp.upd_msg('a1', 'update app.settings set auto_accept_enabled = true') like '42501|%', true, 'STORY-059 P-M1: an owner cannot update app.settings (42501)');
select is(pg_temp.upd_msg('a1', 'insert into app.settings (singleton) values (false)') like '42501|%', true, 'STORY-059 P-M1: an owner cannot insert app.settings (42501)');
select is(pg_temp.upd_msg('a1', 'delete from app.settings') like '42501|%', true, 'STORY-059 P-M1: an owner cannot delete app.settings (42501)');
select is(pg_temp.anon_state('select * from app.settings'), '42501', 'STORY-059 P-M1: the anonymous role cannot read app.settings');
select is((select has_function_privilege('authenticated', to_regprocedure('app.auto_accept_enabled()'), 'EXECUTE') and not has_function_privilege('anon', to_regprocedure('app.auto_accept_enabled()'), 'EXECUTE') and not has_function_privilege('public', to_regprocedure('app.auto_accept_enabled()'), 'EXECUTE')), true, 'STORY-059 P-M1: app.auto_accept_enabled() is executable by authenticated and by neither anon nor public');
select is(pg_temp.svc('update app.settings set auto_accept_enabled = true returning auto_accept_enabled::text'), 'true', 'STORY-059 P-M1: the service role turns the switch on');
select is(pg_temp.svc('insert into app.settings (singleton) values (false) returning 1::text') like 'err:%', true, 'STORY-059 P-M1: and cannot add a second row (service role: select and update only)');
select is(pg_temp.as_upd('a1', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), 'rows:1', 'STORY-059 P-M1: with the switch on, the owner''s parser auto_accepted insert into an `uploading` document is allowed');
select is(pg_temp.as_upd('a3', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c3', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), 'rows:1', 'STORY-059 P-M1: and the member''s, on the own profile');
select is(pg_temp.as_upd('a3', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), '42501', 'STORY-059 P-M1: and not for another person''s profile (the role matrix still applies)');
select is(pg_temp.as_upd('a4', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000c4', 1, 'Synthetic value', 'parser', 'auto_accepted')$$), '42501', 'STORY-059 P-M1: nor for a viewer');
select is(pg_temp.as_upd('a1', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'gemini_nano', 'auto_accepted')$$), '42501', 'STORY-059 P-M1: an on-device AI suggestion is never auto_accepted, switch or no switch (REQ-010)');
select is(pg_temp.as_upd('a1', $$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic value', 'parser', 'confirmed')$$), '42501', 'STORY-059 P-M1: and a confirmed or rejected value is never inserted by a client');
select is(pg_temp.upd_msg('a1', 'update app.settings set auto_accept_enabled = false') like '42501|%', true, 'STORY-059 P-M1: with the switch on, a client still cannot turn it off or on');
-- ---------- the service role: leave and handover move rows, and no trigger logs anything without a signed-in caller; it writes no reason-protected column (ADR-012)
create function pg_temp.owner_state(q text) returns text language plpgsql as $f$ declare s text; begin perform pg_temp.own(); execute q; return 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; return s; end $f$;
select pg_temp.reset_rl(); select pg_temp.seed_val('d4', 'rejected'); update public.documents set status = 'ready'; delete from public.activity_log;
select is(pg_temp.svc($$update public.lab_values set verification_status = 'pending' where id = '00000000-0000-0000-0000-0000000000e4' returning verification_status$$) like 'err:42501:%' and (select verification_status from public.lab_values where id = pg_temp.vid('d4')) = 'rejected', true, 'STORY-113 AC3 service role: a rejected value does not go back to pending (42501), it stays rejected');
select is(pg_temp.svc($$update public.documents set doc_type = 'bill', lab_or_hospital = repeat('z', 300) where id = '00000000-0000-0000-0000-0000000000d4' returning 1$$) like 'err:42501:%' and pg_temp.owner_state($$update public.documents set lab_or_hospital = repeat('z', 300) where id = '00000000-0000-0000-0000-0000000000d4'$$) = '23514', true, 'STORY-059, STORY-113 the service role writes no lab name (42501), and the table''s own column check still refuses 300 characters (23514)');
select is(pg_temp.svc($$update public.documents set doc_type = 'bill' where id = '00000000-0000-0000-0000-0000000000d4' returning doc_type$$) like 'err:42501:%', true, 'STORY-113 service role: it writes no document type (security condition 1)');
select is((select count(*)::int from public.activity_log), 0, 'STORY-059 service role: and none of this writes an `edit` or a `confirm` entry');
-- ---------- shape of the new functions
select is((select bool_and(p.prosecdef) from pg_proc p where p.oid in (to_regproc('app.documents_edit_guard'), to_regproc('app.lab_values_review_guard'), to_regprocedure('app.auto_accept_enabled()')) ), true, 'STORY-059 shape: the two guards and the switch reader are SECURITY DEFINER as designed');
select is((select count(*)::int from pg_proc p where p.oid in (to_regproc('app.documents_edit_guard'), to_regproc('app.lab_values_review_guard'), to_regprocedure('app.auto_accept_enabled()'))), 3, 'STORY-059 shape: all three exist');
select is((select count(*)::int from pg_trigger t join pg_proc p on p.oid = t.tgfoid where t.tgrelid in ('public.documents'::regclass, 'public.lab_values'::regclass) and not t.tgisinternal and not coalesce(p.proconfig @> array['search_path=""'], false)), 0, 'STORY-059 shape: every trigger function on documents and lab_values has search_path set to empty');
select is((select count(*)::int from pg_trigger t join pg_proc p on p.oid = t.tgfoid where t.tgrelid in ('public.documents'::regclass, 'public.lab_values'::regclass) and not t.tgisinternal and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE') or has_function_privilege('public', p.oid, 'EXECUTE'))), 0, 'STORY-059 shape: no trigger function on documents or lab_values is executable by anon, authenticated or public');
select is((select count(*)::int from pg_trigger t where t.tgrelid = 'public.lab_values'::regclass and not t.tgisinternal and t.tgfoid = to_regproc('app.lab_values_review_guard') and (t.tgtype & 2) = 2 and (t.tgtype & 16) = 16), 1, 'STORY-059 shape: the review guard is a BEFORE UPDATE trigger on lab_values');
select is((select count(*)::int from pg_trigger t join pg_proc p on p.oid = t.tgfoid where t.tgrelid in ('public.documents'::regclass, 'public.lab_values'::regclass) and not t.tgisinternal and (t.tgtype & 16) = 16 and (t.tgtype & 2) = 0 and not p.prosecdef), 0, 'STORY-059 shape: every AFTER UPDATE trigger function (the log and the date effects) is SECURITY DEFINER, because clients cannot write the log');

select * from finish();
rollback;
