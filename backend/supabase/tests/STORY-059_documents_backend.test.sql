-- Backend self-check for PR S4-3: the role matrix on documents, document_pages and lab_values (STORY-059 cells 1-8, 18, 20, 21; STORY-058 cells 1-11 and
-- 14-16 on the new tables; STORY-092 AC3), plus the delete paths. The qa-lead's acceptance files are separate (STORY-059_rls_upload_edit and
-- STORY-058_rls_view); this file pins what migration 20261220185000_slice4_documents.sql promises. Shared fixture, synthetic data only.
-- Profiles by suffix: c1 P_O, c2 P_C, c3 P_M, c4 P_V, c7 P_X, c8 P_Y (consent withdrawn), c9 P_K (child waiting), ca P_K2 (child approved); c5 P_O2 (other family).
begin;
select plan(59);
\ir fixtures/rls_fixture.psql

-- one seed document per profile (inserted as the test superuser: no signed-in caller, so the trigger keeps the given values), one page, one pending value
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status)
select ('00000000-0000-0000-0000-0000000003' || s)::uuid, ('00000000-0000-0000-0000-0000000000' || s)::uuid,
       case s when 'c5' then '00000000-0000-0000-0000-0000000000a5' else '00000000-0000-0000-0000-0000000000a2' end::uuid,
       repeat('a', 64), repeat('b', 64), 'application/pdf', 1000, 'uploading'
  from unnest(array['c1', 'c2', 'c3', 'c4', 'c7', 'c8', 'c9', 'ca', 'c5']) s;
insert into public.document_pages (document_id, page_no, text) select id, 1, 'synthetic page text' from public.documents;
insert into public.lab_values (document_id, profile_id, page_no, raw_text, marker_code) select id, profile_id, 1, 'synthetic row', 'SYN' from public.documents;

-- Which profiles can the account insert into? Returns 'allowed suffixes|distinct error codes of the refusals'.
create function pg_temp.try_one(p_table text, p_actor uuid, p_sfx text, p_n int) returns text language plpgsql as $$
declare
  v_profile uuid := ('00000000-0000-0000-0000-0000000000' || p_sfx)::uuid;
  v_doc uuid := ('00000000-0000-0000-0000-0000000003' || p_sfx)::uuid;
  v_sql text;
  v_state text;
begin
  v_sql := case p_table
    when 'documents' then format('insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes) values (%L, repeat(''a'', 64), repeat(''b'', 64), ''application/pdf'', 5)', v_profile)
    when 'document_pages' then format('insert into public.document_pages (document_id, page_no, text) values (%L, %s, ''synthetic'')', v_doc, p_n)
    else null
  end;
  perform pg_temp.act(p_actor);
  begin
    if p_table = 'lab_values' then
      -- a value goes only into the caller's own upload in progress (security review M3): the caller first starts a document for the profile
      insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes) values (v_profile, repeat('a', 64), repeat('b', 64), 'application/pdf', 5) returning id into v_doc;
      execute format('insert into public.lab_values (profile_id, document_id, page_no, raw_text) values (%L, %L, 1, ''synthetic'')', v_profile, v_doc);
    else
      execute v_sql;
    end if;
    v_state := null; exception when others then get stacked diagnostics v_state = returned_sqlstate; end;
  reset role;
  return coalesce(v_state, 'ok');
end $$;
create function pg_temp.matrix(p_table text, p_actor uuid, p_n int) returns text language sql as $$
  select coalesce(string_agg(sfx, ',' order by sfx) filter (where r = 'ok'), '') || '|' || coalesce(string_agg(distinct r, ',') filter (where r <> 'ok'), '')
    from (select sfx, pg_temp.try_one(p_table, p_actor, sfx, p_n) as r from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c7', 'c8', 'c9', 'ca']) sfx) x
$$;

-- ---------- cells 1-8, 18: upload, per role, per table. Owner and caregiver: every profile of the family that has live consent; member: own; viewer: none; nobody: G2.
-- P_Y (consent withdrawn) and P_K (child waiting for approval) are refused to everyone, the owner and creator included (STORY-092 AC3, CONSENT 4.1).
select is(pg_temp.matrix('documents', '00000000-0000-0000-0000-0000000000a1', 2), 'c1,c2,c3,c4,c7,ca|42501', 'STORY-059 cells 1, 2, 18 owner uploads a document for every consenting profile of G1 and none else');
select is(pg_temp.matrix('documents', '00000000-0000-0000-0000-0000000000a2', 3), 'c1,c2,c3,c4,c7,ca|42501', 'STORY-059 cells 3, 4, 18 caregiver, same');
select is(pg_temp.matrix('documents', '00000000-0000-0000-0000-0000000000a3', 4), 'c3|42501', 'STORY-059 cells 5, 6, 18 member uploads for the own profile only');
select is(pg_temp.matrix('documents', '00000000-0000-0000-0000-0000000000a4', 5), '|42501', 'STORY-059 cells 7, 8, 18 viewer uploads for nobody');
select is(pg_temp.matrix('document_pages', '00000000-0000-0000-0000-0000000000a1', 2), 'c1,c2,c3,c4,c7,ca|42501', 'STORY-059 cells 1, 2, 18 owner adds pages, document_pages');
select is(pg_temp.matrix('document_pages', '00000000-0000-0000-0000-0000000000a2', 3), 'c1,c2,c3,c4,c7,ca|42501', 'STORY-059 cells 3, 4, 18 caregiver, document_pages');
select is(pg_temp.matrix('document_pages', '00000000-0000-0000-0000-0000000000a3', 4), 'c3|42501', 'STORY-059 cells 5, 6, 18 member, document_pages');
select is(pg_temp.matrix('document_pages', '00000000-0000-0000-0000-0000000000a4', 5), '|42501', 'STORY-059 cells 7, 8, 18 viewer, document_pages');
select is(pg_temp.matrix('lab_values', '00000000-0000-0000-0000-0000000000a1', 2), 'c1,c2,c3,c4,c7,ca|42501', 'STORY-059 cells 1, 2, 18 owner adds values, lab_values');
select is(pg_temp.matrix('lab_values', '00000000-0000-0000-0000-0000000000a2', 3), 'c1,c2,c3,c4,c7,ca|42501', 'STORY-059 cells 3, 4, 18 caregiver, lab_values');
select is(pg_temp.matrix('lab_values', '00000000-0000-0000-0000-0000000000a3', 4), 'c3|42501', 'STORY-059 cells 5, 6, 18 member, lab_values');
select is(pg_temp.matrix('lab_values', '00000000-0000-0000-0000-0000000000a4', 5), '|42501', 'STORY-059 cells 7, 8, 18 viewer, lab_values');
-- the other family's owner and member can write for their own family and nothing of G1 (cell 18, from the other side)
select is(pg_temp.matrix('documents', '00000000-0000-0000-0000-0000000000a5', 6), 'c5|42501', 'STORY-059 cell 18 the other family''s owner reaches only P_O2');
select is(pg_temp.matrix('documents', '00000000-0000-0000-0000-0000000000a6', 7), '|42501', 'STORY-059 cell 18 the other family''s member cannot upload for P_O2 or any G1 profile');

-- ---------- a refused write is refused with 42501 and leaves nothing: no row, no page, no value, no log entry
select is((select count(*)::int from public.activity_log where action = 'upload' and actor_account_id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-070 AC1 a viewer''s refused upload left no entry');
select is((select count(distinct profile_id)::int from public.documents where uploaded_by = '00000000-0000-0000-0000-0000000000a3'), 1, 'STORY-059 the member''s uploads exist for one profile only');
select is((select count(*)::int from public.activity_log where action = 'upload' and actor_account_id = '00000000-0000-0000-0000-0000000000a1'), 12, 'STORY-070 AC1 one entry per accepted document insert (owner: six profiles in the documents matrix, six more documents started by the values matrix)');
select is((select count(*)::int from public.activity_log where action = 'upload' and (profile_id is null or document_id is null or group_id is null)), 0, 'STORY-070 AC1 every upload entry names its profile, document and group');

-- ---------- what a client may not put in a row
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select is(pg_temp.state('insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes, status) values (''00000000-0000-0000-0000-0000000000c7'', repeat(''a'', 64), repeat(''b'', 64), ''application/pdf'', 5, ''ready'')'), '42501', 'ADR-004 2.5 a client cannot insert a document that is already ready');
select is(pg_temp.state('insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes, deleted_at) values (''00000000-0000-0000-0000-0000000000c7'', repeat(''a'', 64), repeat(''b'', 64), ''application/pdf'', 5, now())'), '42501', 'STORY-060 a client cannot insert a document already in the trash');
select is(pg_temp.state('insert into public.lab_values (profile_id, raw_text, verification_status) values (''00000000-0000-0000-0000-0000000000c7'', ''x'', ''confirmed'')'), '42501', 'STORY-060 a value cannot be inserted as confirmed');
select is(pg_temp.state('insert into public.lab_values (profile_id, raw_text, verification_status, verified_by) values (''00000000-0000-0000-0000-0000000000c7'', ''x'', ''pending'', ''00000000-0000-0000-0000-0000000000a1'')'), '42501', 'STORY-060 a value cannot be inserted with a verifier');
select is(pg_temp.state('insert into public.lab_values (profile_id, raw_text, source_deleted) values (''00000000-0000-0000-0000-0000000000c7'', ''x'', true)'), '42501', 'REQ-032 a value cannot be inserted as "source deleted"');
select is(pg_temp.state('insert into public.lab_values (profile_id, document_id, raw_text) values (''00000000-0000-0000-0000-0000000000c1'', ''00000000-0000-0000-0000-0000000003c7'', ''x'')'), '42501', 'a value cannot name a document of another profile');
select is(pg_temp.state('insert into public.lab_values (profile_id, raw_text, origin, verification_status) values (''00000000-0000-0000-0000-0000000000c7'', ''x'', ''manual'', ''pending'')'), '42501', 'STORY-060 a value typed by hand is refused until the confirm flow exists');
select is(pg_temp.state('insert into public.document_pages (document_id, page_no, text) values (''00000000-0000-0000-0000-0000000003ff'', 9, ''x'')'), '42501', 'a page for a document that does not exist is refused like any other, not with an error that says it is missing');
reset role;

-- ---------- STORY-058 cells 1-4: reading. The visible set is P_O, P_C, P_M, P_V, P_X, P_K2; the owner and the creator also read P_Y and P_K.
create function pg_temp.seen(p_table text, p_actor uuid) returns text language plpgsql as $$
declare r text;
begin
  perform pg_temp.act(p_actor);
  execute format($f$select coalesce(string_agg(distinct right(%s::text, 2), ',' order by right(%s::text, 2)), '') from public.%I$f$,
                 case p_table when 'document_pages' then 'document_id' else 'profile_id' end, case p_table when 'document_pages' then 'document_id' else 'profile_id' end, p_table) into r;
  reset role;
  return r;
exception when others then reset role; raise;
end $$;
-- document_pages are keyed by document id, whose last two characters are the profile's suffix (seed ids above), so one string compares all three tables
select is(pg_temp.seen('documents', '00000000-0000-0000-0000-0000000000a1'), 'c1,c2,c3,c4,c7,c8,c9,ca', 'STORY-058 cell 1 owner reads documents of the visible set plus P_Y and P_K');
select is(pg_temp.seen('documents', '00000000-0000-0000-0000-0000000000a2'), 'c1,c2,c3,c4,c7,c8,c9,ca', 'STORY-058 cell 2 caregiver (creator of P_Y and P_K) reads the same');
select is(pg_temp.seen('documents', '00000000-0000-0000-0000-0000000000a3'), 'c1,c2,c3,c4,c7,ca', 'STORY-058 cell 3 member reads exactly the visible set, others'' documents included');
select is(pg_temp.seen('documents', '00000000-0000-0000-0000-0000000000a4'), 'c1,c2,c3,c4,c7,ca', 'STORY-058 cell 4 viewer reads exactly the visible set');
select is(pg_temp.seen('document_pages', '00000000-0000-0000-0000-0000000000a1'), 'c1,c2,c3,c4,c7,c8,c9,ca', 'STORY-058 cell 1 owner reads pages of the same documents');
select is(pg_temp.seen('document_pages', '00000000-0000-0000-0000-0000000000a3'), 'c1,c2,c3,c4,c7,ca', 'STORY-058 cell 3 member reads pages of the visible set only');
select is(pg_temp.seen('lab_values', '00000000-0000-0000-0000-0000000000a2'), 'c1,c2,c3,c4,c7,c8,c9,ca', 'STORY-058 cell 2 caregiver reads the values of the same profiles');
select is(pg_temp.seen('lab_values', '00000000-0000-0000-0000-0000000000a4'), 'c1,c2,c3,c4,c7,ca', 'STORY-058 cell 4 viewer reads the values of the visible set');
-- cells 6-10: the other family
select is(pg_temp.seen('documents', '00000000-0000-0000-0000-0000000000a5'), 'c5', 'STORY-058 cell 10 the other family''s owner reads only its own document, none of G1''s');
select is(pg_temp.seen('document_pages', '00000000-0000-0000-0000-0000000000a6'), 'c5', 'STORY-058 cell 10 the other family''s member reads only its own pages');
select is(pg_temp.seen('lab_values', '00000000-0000-0000-0000-0000000000a6'), 'c5', 'STORY-058 cell 10 nor G1''s values');
-- cell 11: anonymous
select is(has_table_privilege('anon', 'public.document_pages', 'SELECT') or has_table_privilege('anon', 'public.lab_values', 'SELECT')
          or has_table_privilege('anon', 'public.document_pages', 'INSERT') or has_table_privilege('anon', 'public.lab_values', 'INSERT'), false, 'STORY-058 cell 11 anon holds no privilege on the new tables');
set local role anon;
select throws_ok($$select * from public.documents$$, '42501', null, 'STORY-058 cell 11 an anonymous select of documents is refused');
select throws_ok($$select * from public.lab_values$$, '42501', null, 'STORY-058 cell 11 an anonymous select of lab_values is refused');
reset role;

-- ---------- cells 14-16: a hidden profile hides its rows; restoring consent shows them again
select is(pg_temp.seen('documents', '00000000-0000-0000-0000-0000000000a3'), 'c1,c2,c3,c4,c7,ca', 'STORY-058 cell 14 before: the member does not see P_Y''s or P_K''s documents');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method)
  values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c8', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral');
select is(pg_temp.seen('documents', '00000000-0000-0000-0000-0000000000a3'), 'c1,c2,c3,c4,c7,c8,ca', 'STORY-058 cell 16 after P_Y gets a live consent record the member sees its documents');
select is(pg_temp.seen('lab_values', '00000000-0000-0000-0000-0000000000a4'), 'c1,c2,c3,c4,c7,c8,ca', 'STORY-058 cell 16 and the viewer sees its values');
select is(pg_temp.matrix('documents', '00000000-0000-0000-0000-0000000000a2', 8), 'c1,c2,c3,c4,c7,c8,ca|42501', 'STORY-092 CONSENT 4.1: with the consent restored the caregiver can upload for P_Y again');

-- ---------- STORY-092 AC3: a child needs a live parental consent AND the owner's approval
select is(pg_temp.try_one('documents', '00000000-0000-0000-0000-0000000000a1', 'c9', 0), '42501', 'STORY-092 AC3 the owner cannot add a document for a child who is waiting for approval');
select is(pg_temp.try_one('documents', '00000000-0000-0000-0000-0000000000a2', 'c9', 0), '42501', 'STORY-092 AC3 nor the caregiver who created the child');
update public.profiles set approved_at = '2026-12-10 10:00:00+00', approved_by = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000c9';
select is(pg_temp.try_one('documents', '00000000-0000-0000-0000-0000000000a2', 'c9', 0), 'ok', 'STORY-092 AC3 once the owner has approved the child the caregiver can');
select is(pg_temp.try_one('documents', '00000000-0000-0000-0000-0000000000a3', 'c9', 0), '42501', 'STORY-092 AC3 a member still cannot (not the own profile)');
update public.consent_records set withdrawn_at = now() where subject_profile_id = '00000000-0000-0000-0000-0000000000c9' and kind = 'parental';
select is(pg_temp.try_one('documents', '00000000-0000-0000-0000-0000000000a1', 'c9', 0), '42501', 'STORY-092 AC3 after the parental consent is withdrawn nobody can add a document');
select is(pg_temp.seen('documents', '00000000-0000-0000-0000-0000000000a3'), 'c1,c2,c3,c4,c7,c8,ca', 'STORY-058 cell 15 and the child''s documents are hidden from the member again');

-- ---------- STORY-059 cell 21: a role change takes effect at the next statement
update public.memberships set role = 'viewer' where account_id = '00000000-0000-0000-0000-0000000000a2';
select is(pg_temp.try_one('documents', '00000000-0000-0000-0000-0000000000a2', 'c7', 0), '42501', 'STORY-059 cell 21 a caregiver changed to viewer can no longer upload');
update public.memberships set role = 'caregiver' where account_id = '00000000-0000-0000-0000-0000000000a2';
-- consent withdrawn by the uploader's own account: the account sees nothing and writes nothing
update public.consent_records set withdrawn_at = now() where account_id = '00000000-0000-0000-0000-0000000000a3' and kind = 'family_visibility';
select is(pg_temp.try_one('documents', '00000000-0000-0000-0000-0000000000a3', 'c3', 0), '42501', 'STORY-091 a member who withdrew consent can no longer upload for the own profile');
select is(pg_temp.seen('documents', '00000000-0000-0000-0000-0000000000a3'), '', 'STORY-091 nor read anything');
select is(pg_temp.try_one('documents', '00000000-0000-0000-0000-0000000000a1', 'c3', 0), '42501', 'STORY-091 and the owner cannot add a document to the profile of a member who withdrew consent');

-- ---------- delete paths (ADR-003 addendum, slice 4)
select is(pg_temp.state('delete from public.profiles where id = ''00000000-0000-0000-0000-0000000000c7'''), '23503', 'a profile that has documents cannot be deleted (restrict): the purge flows delete the files and rows first');
-- deleting an account blanks the uploader but not the document or the entry, which keeps only ids
delete from public.activity_log where actor_account_id = '00000000-0000-0000-0000-0000000000a4';
update public.documents set uploaded_by = '00000000-0000-0000-0000-0000000000a4' where id = '00000000-0000-0000-0000-0000000003c4';
delete from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a4';
update public.profiles set account_id = null where account_id = '00000000-0000-0000-0000-0000000000a4';
delete from public.accounts where id = '00000000-0000-0000-0000-0000000000a4';
select is((select uploaded_by from public.documents where id = '00000000-0000-0000-0000-0000000003c4'), null, 'STORY-057 edge: a deleted uploader leaves the document with a null uploader ("former member")');
-- deleting a document: pages go with it, values stay without a source, the activity entry stays
update public.lab_values set source_deleted = true, page_no = null where document_id = '00000000-0000-0000-0000-0000000003c7';
delete from public.documents where id = '00000000-0000-0000-0000-0000000003c7';
select is((select count(*)::int from public.document_pages where document_id = '00000000-0000-0000-0000-0000000003c7'), 0, 'ADR-003 deleting a document deletes its pages');
select is((select count(*)::int from public.lab_values where profile_id = '00000000-0000-0000-0000-0000000000c7' and document_id is null and raw_text = 'synthetic row'), 1, 'REQ-032 a value outlives its document, with document_id null');
select is((select count(*)::int from public.activity_log where action = 'upload' and document_id = '00000000-0000-0000-0000-0000000003c7'), 1, 'STORY-070 an upload entry outlives its document (no foreign key to it)');

select * from finish();
rollback;
