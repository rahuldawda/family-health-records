-- Backend self-check for PR S4-3 (STORY-057 AC1-4, STORY-070 AC1, the table guards). The qa-lead's acceptance files for the same stories are separate
-- (STORY-057_document_uploader_profile, STORY-070_activity_log); this file pins what the migration 20261220185000_slice4_documents.sql promises.
-- Uses the shared fixture (synthetic data only). Run with `supabase test db`.
begin;
select plan(42);
\ir fixtures/rls_fixture.psql

create function pg_temp.doc_sql(p_profile uuid, p_extra_cols text default '', p_extra_vals text default '', p_mime text default 'application/pdf',
                                 p_size bigint default 1000, p_provider text default 'r2', p_sha text default null) returns text language sql as $$
  select format('insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes, storage_provider%s) values (%L, %L, %L, %L, %s, %L%s)',
                p_extra_cols, p_profile, coalesce(p_sha, repeat('a', 64)), repeat('b', 64), p_mime, p_size, p_provider, p_extra_vals) $$;

-- ---------- the tables exist with the columns the ADR names
select has_table('public', 'documents', 'STORY-057 documents exists');
select has_table('public', 'document_pages', 'STORY-057 document_pages exists');
select has_table('public', 'lab_values', 'STORY-057 lab_values exists');
select columns_are('public', 'documents', array['id', 'profile_id', 'uploaded_by', 'doc_type', 'doc_date', 'lab_or_hospital', 'doctor', 'labels', 'sha256',
  'source_sha256', 'mime_type', 'size_bytes', 'page_count', 'removed_page_count', 'storage_provider', 'object_key', 'status', 'encryption_version',
  'is_handwritten', 'created_at', 'deleted_at', 'deleted_by', 'replaced_by', 'details_checked_at'], 'STORY-057 the documents column list is pinned (a new column is a decision)');
select columns_are('public', 'document_pages', array['document_id', 'page_no', 'text', 'text_source', 'ocr_confidence'], 'STORY-057 the document_pages column list is pinned');
select columns_are('public', 'lab_values', array['id', 'document_id', 'profile_id', 'page_no', 'bbox', 'raw_text', 'marker_code', 'value_original',
  'unit_original', 'value_normalised', 'unit_normalised', 'ref_range_text', 'ref_low', 'ref_high', 'flag', 'confidence', 'origin', 'verification_status',
  'verified_by', 'verified_at', 'taken_on', 'source_deleted', 'source_summary', 'version', 'own_test_name', 'printed_name', 'printed_heading', 'wait_reason', 'printed_sample'], 'STORY-057 the lab_values column list is pinned');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relname in ('documents', 'document_pages', 'lab_values') and c.relrowsecurity and c.relforcerowsecurity), 3,
          'STORY-058 cell 13 RLS is enabled and forced on all three new tables');

-- ---------- AC1: no document without a profile
select is(pg_temp.state('insert into public.documents (sha256, source_sha256, mime_type, size_bytes) values (''' || repeat('a', 64) || ''', ''' || repeat('b', 64) || ''', ''application/pdf'', 1)'),
          '23502', 'STORY-057 AC1 an insert without profile_id is rejected (NOT NULL)');

-- ---------- AC2: the uploader is the caller, whatever the client sends
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes)
  values ('00000000-0000-0000-0000-0000000002d1', '00000000-0000-0000-0000-0000000000c7', repeat('a', 64), repeat('b', 64), 'application/pdf', 1000);
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes)
  values ('00000000-0000-0000-0000-0000000002d2', '00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000a2', repeat('a', 64), repeat('b', 64), 'application/pdf', 1000);
reset role;
select is((select uploaded_by from public.documents where id = '00000000-0000-0000-0000-0000000002d1'), '00000000-0000-0000-0000-0000000000a1'::uuid,
          'STORY-057 AC2 an insert without uploaded_by stores the calling account');
select is((select uploaded_by from public.documents where id = '00000000-0000-0000-0000-0000000002d2'), '00000000-0000-0000-0000-0000000000a1'::uuid,
          'STORY-057 AC2 an insert that names another account stores the calling account');
select is((select created_at from public.documents where id = '00000000-0000-0000-0000-0000000002d1') > now() - interval '1 minute', true,
          'STORY-057 the server sets created_at');
-- a signed-in caller cannot back-date created_at (the 24-hour expiry of uploading rows depends on it)
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes, created_at)
  values ('00000000-0000-0000-0000-0000000002d3', '00000000-0000-0000-0000-0000000000c7', repeat('a', 64), repeat('b', 64), 'application/pdf', 1000, '2020-01-01');
reset role;
select is((select created_at > now() - interval '1 minute' from public.documents where id = '00000000-0000-0000-0000-0000000002d3'), true,
          'STORY-057 a client-sent created_at is replaced by the server clock');

-- ---------- AC3: no client can move a document or change its uploader
select is(has_column_privilege('authenticated', 'public.documents', 'profile_id', 'UPDATE'), false, 'STORY-057 AC3 authenticated has no UPDATE on documents.profile_id');
select is(has_column_privilege('authenticated', 'public.documents', 'uploaded_by', 'UPDATE'), false, 'STORY-057 AC3 authenticated has no UPDATE on documents.uploaded_by');
select is(has_table_privilege('authenticated', 'public.documents', 'UPDATE'), false, 'STORY-057 AC3 authenticated has no table-level UPDATE on documents');
select is(has_table_privilege('anon', 'public.documents', 'SELECT') or has_table_privilege('anon', 'public.documents', 'INSERT'), false, 'STORY-058 cell 11 anon has no privilege on documents');
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select is(pg_temp.state('update public.documents set profile_id = ''00000000-0000-0000-0000-0000000000c1'' where id = ''00000000-0000-0000-0000-0000000002d1'''), '42501',
          'STORY-057 AC3 the owner cannot move a document to another profile');
select is(pg_temp.state('update public.documents set uploaded_by = ''00000000-0000-0000-0000-0000000000a2'' where id = ''00000000-0000-0000-0000-0000000002d1'''), '42501',
          'STORY-057 AC3 the owner cannot change the uploader');
reset role;
-- ADR-012 (security condition 1): column by column, not the whole table; what leave, handover and the purge move stays, the reason-protected columns do not
select is((select string_agg(c, ',' order by c) from unnest(array['profile_id', 'uploaded_by', 'deleted_at', 'status', 'doc_type', 'doc_date', 'lab_or_hospital', 'doctor', 'details_checked_at']) c
            where has_column_privilege('service_role', 'public.documents', c, 'UPDATE')), 'deleted_at,profile_id,status,uploaded_by', 'STORY-057 AC3, STORY-113 the service role (leave and handover flows) can update documents, but not the report''s details');
select is(has_table_privilege('service_role', 'public.documents', 'DELETE') or has_table_privilege('authenticated', 'public.documents', 'DELETE')
          or has_table_privilege('service_role', 'public.documents', 'TRUNCATE'), false, 'STORY-057 nobody holds DELETE or TRUNCATE on documents (the purge is a definer function)');
select is(has_table_privilege('service_role', 'public.lab_values', 'DELETE') or has_table_privilege('authenticated', 'public.lab_values', 'DELETE')
          or has_table_privilege('authenticated', 'public.lab_values', 'UPDATE'), false, 'STORY-057 no client UPDATE or DELETE on lab_values in this PR');

-- ---------- AC4: encryption_version
select is((select encryption_version from public.documents where id = '00000000-0000-0000-0000-0000000002d1'), 0::smallint, 'STORY-057 AC4 an insert without encryption_version stores 0');
select is((select is_nullable from information_schema.columns where table_name = 'documents' and column_name = 'encryption_version'), 'NO', 'STORY-057 AC4 encryption_version is NOT NULL');
select is(pg_temp.state(pg_temp.doc_sql('00000000-0000-0000-0000-0000000000c7', ', encryption_version', ', -1')), '23514', 'STORY-057 AC4 a negative encryption_version is rejected');
select is(pg_temp.state(pg_temp.doc_sql('00000000-0000-0000-0000-0000000000c7', ', encryption_version', ', 1')), '23514', 'STORY-057 AC4 an encryption_version the MVP does not know (1) is rejected');

-- ---------- other column rules
select is(pg_temp.state(pg_temp.doc_sql('00000000-0000-0000-0000-0000000000c7', p_mime => 'text/html')), '23514', 'ADR-004 2.3 a type other than PDF, JPEG, PNG or WebP is rejected');
select is(pg_temp.state(pg_temp.doc_sql('00000000-0000-0000-0000-0000000000c7', p_sha => 'not-a-hash')), '23514', 'REQ-006 a malformed sha256 is rejected');
select is(pg_temp.state(pg_temp.doc_sql('00000000-0000-0000-0000-0000000000c7', p_size => 0)), '23514', 'a zero-byte document is rejected');
select is(pg_temp.state(pg_temp.doc_sql('00000000-0000-0000-0000-0000000000c7', p_provider => 's3')), '23514', 'ADR-004 3 a storage provider other than r2 or b2 is rejected');
select is(pg_temp.state('insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes, doc_type) values (''00000000-0000-0000-0000-0000000000c7'', '''
          || repeat('a', 64) || ''', ''' || repeat('b', 64) || ''', ''application/pdf'', 1, ''selfie'')'), '23514', 'REQ-005 a document type outside the list is rejected');
select set_config('request.jwt.claims', '', true);
select is(pg_temp.state('insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes, object_key) select profile_id, sha256, source_sha256, mime_type, size_bytes, object_key from public.documents limit 1'),
          '23505', 'ADR-004 6 object_key is unique (checked as the service role, which keeps the key it is given)');
select is(pg_temp.state('insert into public.lab_values (profile_id, raw_text, bbox) values (''00000000-0000-0000-0000-0000000000c7'', ''x'', ''{0.1,0.2,0.3}'')'), '23514', 'REQ-008 a source box needs four numbers');
select is(pg_temp.state('insert into public.lab_values (profile_id, raw_text, bbox) values (''00000000-0000-0000-0000-0000000000c7'', ''x'', ''{0.1,0.2,0.3,1.5}'')'), '23514', 'REQ-008 a source box is normalised to 0..1');
select is(pg_temp.state('insert into public.lab_values (profile_id, raw_text, confidence) values (''00000000-0000-0000-0000-0000000000c7'', ''x'', 1.5)'), '23514', 'REQ-008 confidence is in [0,1]');

-- ---------- STORY-070 AC1: one upload entry per insert, ids and the action word only
select is((select count(*)::int from public.activity_log where document_id = '00000000-0000-0000-0000-0000000002d1'), 1, 'STORY-070 AC1 one entry for one document insert');
select results_eq($$select action, actor_account_id, profile_id, group_id, target_account_id, invite_id, old_role, new_role from public.activity_log where document_id = '00000000-0000-0000-0000-0000000002d1'$$,
  $$values ('upload'::text, '00000000-0000-0000-0000-0000000000a1'::uuid, '00000000-0000-0000-0000-0000000000c7'::uuid, '00000000-0000-0000-0000-0000000000b1'::uuid,
            null::uuid, null::uuid, null::text, null::text)$$, 'STORY-070 AC1 the entry holds actor, profile, group and the action word, nothing else');
select is((select at > now() - interval '1 minute' from public.activity_log where document_id = '00000000-0000-0000-0000-0000000002d1'), true, 'STORY-070 AC1 the entry has a timestamp');
-- the entry is written by the insert itself: an insert the policy refuses leaves no entry
select pg_temp.act('00000000-0000-0000-0000-0000000000a4');
select is(pg_temp.state(pg_temp.doc_sql('00000000-0000-0000-0000-0000000000c4')), '42501', 'STORY-059 cell 7 a viewer cannot insert a document');
reset role;
select is((select count(*)::int from public.activity_log where action = 'upload' and actor_account_id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-070 AC1 a refused insert leaves no entry');

-- ---------- function privileges: anon executes none of the new functions; clients execute only the three the policies call, never a trigger function
select is((select count(*)::int from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
            where n.nspname = 'app' and pr.proname in ('can_write_profile', 'can_write_document', 'document_is_of_profile', 'documents_before_insert', 'documents_log_upload')
              and (has_function_privilege('anon', pr.oid, 'EXECUTE') or has_function_privilege('public', pr.oid, 'EXECUTE'))), 0, 'the new functions are not executable by anon or public');
select is((select count(*)::int from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
            where n.nspname = 'app' and pr.proname in ('documents_before_insert', 'documents_log_upload') and has_function_privilege('authenticated', pr.oid, 'EXECUTE')), 0,
          'the two trigger functions are not executable by clients');
select is((select count(*)::int from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
            where n.nspname = 'app' and pr.proname in ('can_write_profile', 'can_write_document', 'document_is_of_profile') and pr.prosecdef and pr.proconfig = array['search_path=""']), 3,
          'the three policy helpers are SECURITY DEFINER with an empty search_path');

select * from finish();
rollback;
