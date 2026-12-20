-- STORY-057 AC1-AC4: every document records its uploader (set by the server), its profile (required, immovable by a client) and encryption_version.
-- Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-3. Uses the shared fixture and the documents fixture (synthetic people only).
-- Columns the tests rely on, all others nullable or defaulted: documents(id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, encryption_version).
-- "Rejected" for a client update means: it raises 42501 (no UPDATE privilege) or affects 0 rows, and the row is unchanged (STORY-057 AC3 says "rejected",
-- STORY-059 says "affects 0 rows": both are accepted, the row staying the same is what is checked).
begin;
select plan(23);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

-- runs q as the account (RLS and privileges apply); 'ok' or the SQLSTATE
create function pg_temp.as_try(p_account uuid, q text) returns text language plpgsql as $$
declare s text;
begin perform pg_temp.act(p_account); execute q; reset role; return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $$;
-- runs an update as the account; 'rows:N' or the SQLSTATE
create function pg_temp.as_upd(p_account uuid, q text) returns text language plpgsql as $$
declare n int; s text;
begin perform pg_temp.act(p_account); execute q; get diagnostics n = row_count; reset role; return 'rows:' || n;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $$;
create function pg_temp.ins(p_id text, p_profile text, p_extra_cols text default '', p_extra_vals text default '') returns text language sql as $$
  select format($f$insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes%s) values ('%s', '%s', repeat('a', 64), repeat('b', 64), 'application/pdf', 10%s)$f$, p_extra_cols, p_id, p_profile, p_extra_vals) $$;

-- ---------- AC1 a document needs a profile
select col_not_null('public', 'documents', 'profile_id', 'STORY-057 AC1 documents.profile_id is NOT NULL');
select throws_ok($$insert into public.documents (sha256, source_sha256, mime_type, size_bytes) values (repeat('a', 64), repeat('b', 64), 'application/pdf', 10)$$, '23502', null, 'STORY-057 AC1 an insert without profile_id is rejected (not_null_violation)');
select isnt(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.documents (sha256, source_sha256, mime_type, size_bytes) values (repeat('a', 64), repeat('b', 64), 'application/pdf', 10)$$), 'ok', 'STORY-057 AC1 and the owner cannot save one without a profile either');
select is((select count(*)::int from public.documents), 9, 'STORY-057 AC1 nothing was saved by those attempts (the nine fixture documents)');

-- ---------- AC2 the uploader is the caller, set by the server
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a2', pg_temp.ins('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c7')), 'ok', 'STORY-057 AC2 a caregiver uploads for P_X without naming an uploader');
select is((select uploaded_by from public.documents where id = '00000000-0000-0000-0000-0000000000f1'), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-057 AC2 the stored uploaded_by is the calling account');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a2', pg_temp.ins('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000c7', ', uploaded_by', ', ''00000000-0000-0000-0000-0000000000a1''')) in ('ok', '42501', '23514', 'P0001'), true, 'STORY-057 AC2 a spoofed uploaded_by (the owner''s id) is overwritten or rejected');
select is(coalesce((select uploaded_by from public.documents where id = '00000000-0000-0000-0000-0000000000f2'), '00000000-0000-0000-0000-0000000000a2'::uuid), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-057 AC2 and if it was saved, it says the caregiver, never the owner');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a2', pg_temp.ins('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000c7', ', uploaded_by', ', null')) in ('ok', '42501', '23514', 'P0001', '23502'), true, 'STORY-057 AC2 an explicit null uploader is overwritten or rejected');
select is(coalesce((select uploaded_by from public.documents where id = '00000000-0000-0000-0000-0000000000f3'), '00000000-0000-0000-0000-0000000000a2'::uuid), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-057 AC2 and never stored as null');
select is((select uploaded_by from public.documents where id = '00000000-0000-0000-0000-0000000000d4'), '00000000-0000-0000-0000-0000000000a1'::uuid, 'STORY-057 AC2 rows inserted with no signed-in caller (seeding, the service role) keep the uploader they were given');

-- ---------- AC3 a client cannot move a document or change its uploader
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a1', $$update public.documents set profile_id = '00000000-0000-0000-0000-0000000000c1' where id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1', 'STORY-057 AC3 the owner cannot move a document to another profile');
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a2', $$update public.documents set profile_id = '00000000-0000-0000-0000-0000000000c4' where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-057 AC3 a caregiver cannot');
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a3', $$update public.documents set profile_id = '00000000-0000-0000-0000-0000000000c2' where id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1', 'STORY-057 AC3 a member cannot move even a document on the own profile');
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a4', $$update public.documents set profile_id = '00000000-0000-0000-0000-0000000000c3' where id = '00000000-0000-0000-0000-0000000000d5'$$), 'rows:1', 'STORY-057 AC3 a viewer cannot');
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a1', $$update public.documents set uploaded_by = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-057 AC3 the owner cannot claim a document as the uploader');
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a3', $$update public.documents set uploaded_by = '00000000-0000-0000-0000-0000000000a3' where id = '00000000-0000-0000-0000-0000000000d2'$$), 'rows:1', 'STORY-057 AC3 a member cannot claim one on the own profile');
select is((select profile_id::text || uploaded_by::text from public.documents where id = '00000000-0000-0000-0000-0000000000d1'), '00000000-0000-0000-0000-0000000000c3' || '00000000-0000-0000-0000-0000000000a3', 'STORY-057 AC3 D_M_M is where and by whom it was');
select is((select profile_id::text || uploaded_by::text from public.documents where id = '00000000-0000-0000-0000-0000000000d3'), '00000000-0000-0000-0000-0000000000c7' || '00000000-0000-0000-0000-0000000000a2', 'STORY-057 AC3 and D_X_C');
set local role service_role;
update public.documents set profile_id = '00000000-0000-0000-0000-0000000000c4' where id = '00000000-0000-0000-0000-0000000000d2';
reset role;
select is((select profile_id from public.documents where id = '00000000-0000-0000-0000-0000000000d2'), '00000000-0000-0000-0000-0000000000c4'::uuid, 'STORY-057 AC3 the service role (the leave and handover flows) can move a document');

-- ---------- AC4 encryption_version
select col_not_null('public', 'documents', 'encryption_version', 'STORY-057 AC4 encryption_version is NOT NULL');
select is((select encryption_version from public.documents where id = '00000000-0000-0000-0000-0000000000d1'), 0::smallint, 'STORY-057 AC4 an insert without it stores 0');
select throws_ok(pg_temp.ins('00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000c3', ', encryption_version', ', -1'), '23514', null, 'STORY-057 AC4 a negative encryption_version is rejected (check_violation)');

select * from finish();
rollback;
