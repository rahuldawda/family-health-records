-- STORY-059 RLS, upload cells 1-8, cross-group upload (18) and "move between profiles" (20), for documents and document_pages (slice 4, PR S4-3).
-- The edit cells 9-17, 19 and 21 and lab_values / medicines / insurance / emergency card edits are not placed (STORY-059 slice note); they will be added to this file.
-- Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-3. "Denied" for an INSERT: it raises 42501 and no row exists afterwards. For an UPDATE: it raises 42501
-- or affects 0 rows, and the row is unchanged. Uses the shared fixture, the documents fixture and no other data.
begin;
select plan(47);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.as_try(p_account uuid, q text) returns text language plpgsql as $$
declare s text;
begin perform pg_temp.act(p_account); execute q; reset role; return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $$;
create function pg_temp.as_upd(p_account uuid, q text) returns text language plpgsql as $$
declare n int; s text;
begin perform pg_temp.act(p_account); execute q; get diagnostics n = row_count; reset role; return 'rows:' || n;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $$;
-- one document insert, then one page insert for it, both as the account; 'ok/ok', '42501/-' (the document was refused, the page was not tried) ...
create function pg_temp.upload(p_account uuid, p_doc text, p_profile text) returns text language plpgsql as $$
declare a text; b text;
begin
  a := pg_temp.as_try(p_account, format($f$insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes) values ('%s', '%s', repeat('a', 64), repeat('b', 64), 'application/pdf', 10)$f$, p_doc, p_profile));
  if a <> 'ok' then return a || '/-'; end if;
  b := pg_temp.as_try(p_account, format($f$insert into public.document_pages (document_id, page_no) values ('%s', 1)$f$, p_doc));
  return a || '/' || b;
end $$;
create function pg_temp.docs_of(p_profile text) returns int language sql as $$ select count(*)::int from public.documents where profile_id = p_profile::uuid and id::text like '00000000-0000-0000-0000-00000000aa%' $$;
create function pg_temp.page_count_of(p_doc text) returns int language sql as $$ select count(*)::int from public.document_pages where document_id = p_doc::uuid $$;

-- ---------- cells 1 and 2: owner (O = a1)
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-0000000000c1'), 'ok/ok', 'STORY-059 cell 1 Owner uploads for own profile P_O: document and page allowed');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000aa02', '00000000-0000-0000-0000-0000000000c7'), 'ok/ok', 'STORY-059 cell 2 Owner uploads for P_X (managed): allowed');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000aa03', '00000000-0000-0000-0000-0000000000c3'), 'ok/ok', 'STORY-059 cell 2 Owner uploads for P_M (a profile with its own account): allowed');
-- ---------- cells 3 and 4: caregiver (C = a2)
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000aa04', '00000000-0000-0000-0000-0000000000c2'), 'ok/ok', 'STORY-059 cell 3 Caregiver uploads for own profile P_C: allowed');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000aa05', '00000000-0000-0000-0000-0000000000c7'), 'ok/ok', 'STORY-059 cell 4 Caregiver uploads for P_X: allowed');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000aa06', '00000000-0000-0000-0000-0000000000c3'), 'ok/ok', 'STORY-059 cell 4 Caregiver uploads for P_M: allowed');
-- ---------- cell 5: member (M = a3) for the own profile
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000aa07', '00000000-0000-0000-0000-0000000000c3'), 'ok/ok', 'STORY-059 cell 5 Member uploads for own profile P_M: allowed');
-- ---------- cell 6: member for others
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000aa08', '00000000-0000-0000-0000-0000000000c7'), '42501/-', 'STORY-059 cell 6 Member uploads for P_X: denied (RLS violation)');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000aa09', '00000000-0000-0000-0000-0000000000c2'), '42501/-', 'STORY-059 cell 6 Member uploads for P_C: denied');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000aa0a', '00000000-0000-0000-0000-0000000000c4'), '42501/-', 'STORY-059 cell 6 Member uploads for P_V: denied');
-- ---------- cells 7 and 8: viewer (V = a4)
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000aa0b', '00000000-0000-0000-0000-0000000000c4'), '42501/-', 'STORY-059 cell 7 Viewer uploads for own profile P_V: denied');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000aa0c', '00000000-0000-0000-0000-0000000000c7'), '42501/-', 'STORY-059 cell 8 Viewer uploads for P_X: denied');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000aa0d', '00000000-0000-0000-0000-0000000000c3'), '42501/-', 'STORY-059 cell 8 Viewer uploads for P_M: denied');
-- the denied ones left nothing behind, the allowed ones exist exactly once
select is((select string_agg(right(id::text, 2), ',' order by id) from public.documents where id::text like '00000000-0000-0000-0000-00000000aa%'), '01,02,03,04,05,06,07', 'STORY-059 cells 1-8 exactly the seven allowed uploads exist and none of the denied ones');
select is((select count(*)::int from public.document_pages where document_id::text like '00000000-0000-0000-0000-00000000aa%'), 7, 'STORY-059 cells 1-8 and exactly their seven pages');

-- ---------- a page may be added only to a document the account may write for (the page rule is the document's profile rule, not the uploader)
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-0000000000d3', 2)$$), 'ok', 'STORY-059 pages: the owner adds a page to D_X_C (on P_X, uploaded by C)');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a3', $$insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-0000000000d1', 2)$$), 'ok', 'STORY-059 pages: the member adds a page to a document on the own profile');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a3', $$insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-0000000000d3', 3)$$), '42501', 'STORY-059 pages: the member cannot add a page to a document on P_X');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a4', $$insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-0000000000d5', 2)$$), '42501', 'STORY-059 pages: the viewer cannot add a page even to a document on the own profile');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-0000000000d6', 2)$$), '42501', 'STORY-059 pages: nobody adds a page to another family''s document');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.document_pages (document_id, page_no) values ('00000000-0000-0000-0000-0000000000ff', 1)$$), '42501', 'STORY-059 pages: a page for a document that does not exist is an RLS refusal too, not a probe (no foreign-key answer)');
select is((select count(*)::int from public.document_pages where document_id = '00000000-0000-0000-0000-0000000000d6'), 1, 'STORY-059 pages: D_2 still has its one page');

-- ---------- cell 18: cross-group upload
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-0000000000c5'), '42501/-', 'STORY-059 cell 18 Owner uploads for P_O2 (another family): denied');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000bb02', '00000000-0000-0000-0000-0000000000c5'), '42501/-', 'STORY-059 cell 18 Caregiver: denied');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000bb03', '00000000-0000-0000-0000-0000000000c5'), '42501/-', 'STORY-059 cell 18 Member: denied');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000bb04', '00000000-0000-0000-0000-0000000000c5'), '42501/-', 'STORY-059 cell 18 Viewer: denied');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-00000000bb05', '00000000-0000-0000-0000-0000000000c1'), '42501/-', 'STORY-059 cell 18 (reverse) the other family''s owner uploads for P_O: denied');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-00000000bb06', '00000000-0000-0000-0000-0000000000c7'), '42501/-', 'STORY-059 cell 18 (reverse) the other family''s member uploads for P_X: denied');
select is(pg_temp.upload('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-00000000bb07', '00000000-0000-0000-0000-0000000000c5'), 'ok/ok', 'STORY-059 cell 18 (control) the other family''s owner can upload for their own P_O2, so the denials above are about the family and not about the test');
select is((select count(*)::int from public.documents where id::text like '00000000-0000-0000-0000-00000000bb%'), 1, 'STORY-059 cell 18 only that control exists');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes) values ('00000000-0000-0000-0000-00000000bb08', '00000000-0000-0000-0000-0000000000ff', repeat('a', 64), repeat('b', 64), 'application/pdf', 10)$$), '42501', 'STORY-059 cell 18 a profile id that does not exist is the same RLS refusal (no foreign-key answer that tells a probe it is missing)');

-- ---------- cell 20: move between profiles
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a1', $$update public.documents set profile_id = '00000000-0000-0000-0000-0000000000c1' where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-059 cell 20 Owner moves D_X_C to P_O: denied');
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a2', $$update public.documents set profile_id = '00000000-0000-0000-0000-0000000000c2' where id = '00000000-0000-0000-0000-0000000000d4'$$), 'rows:1', 'STORY-059 cell 20 Caregiver moves D_X_O to P_C: denied');
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a3', $$update public.documents set profile_id = '00000000-0000-0000-0000-0000000000c1' where id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1', 'STORY-059 cell 20 Member moves D_M_M (own profile) to P_O: denied');
select isnt(pg_temp.as_upd('00000000-0000-0000-0000-0000000000a1', $$update public.documents set profile_id = '00000000-0000-0000-0000-0000000000c5' where id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1', 'STORY-059 cell 20 Owner moves a document into another family''s profile: denied');
select is((select string_agg(id::text || ':' || profile_id::text, ',' order by id) from public.documents where id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000d4')),
  '00000000-0000-0000-0000-0000000000d1:00000000-0000-0000-0000-0000000000c3,00000000-0000-0000-0000-0000000000d3:00000000-0000-0000-0000-0000000000c7,00000000-0000-0000-0000-0000000000d4:00000000-0000-0000-0000-0000000000c7', 'STORY-059 cell 20 every document is still on its profile');

-- ---------- privileges: no client can delete or truncate any of the three tables, and a client cannot update a document row at all in this PR
select is(has_table_privilege('authenticated', 'public.documents', 'DELETE') or has_table_privilege('authenticated', 'public.document_pages', 'DELETE') or has_table_privilege('authenticated', 'public.lab_values', 'DELETE') or has_table_privilege('authenticated', 'public.documents', 'TRUNCATE'), false, 'STORY-059 no client can DELETE or TRUNCATE documents, pages or values (ADR-003: hard delete is granted to nobody)');
select is(has_table_privilege('anon', 'public.documents', 'SELECT') or has_table_privilege('anon', 'public.documents', 'INSERT') or has_table_privilege('anon', 'public.document_pages', 'INSERT') or has_table_privilege('anon', 'public.lab_values', 'INSERT'), false, 'STORY-059 anon can neither read nor write them');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$delete from public.documents where id = '00000000-0000-0000-0000-0000000000d3'$$), '42501', 'STORY-059 even the owner cannot delete a document row');
select is((select count(*)::int from public.documents where id = '00000000-0000-0000-0000-0000000000d3'), 1, 'STORY-059 and it is still there');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.documents (id, profile_id, sha256, source_sha256, mime_type, size_bytes, status) values ('00000000-0000-0000-0000-00000000bb09', '00000000-0000-0000-0000-0000000000c1', repeat('a', 64), repeat('b', 64), 'application/pdf', 10, 'ready')$$) <> 'ok', true, 'STORY-059 (design, ADR-004 decision 2) a client cannot insert a document as already "ready": only the server completes an upload');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.lab_values (id, document_id, profile_id, raw_text, verification_status) values ('00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 'Synthetic', 'confirmed')$$) <> 'ok', true, 'STORY-059 (design) a client cannot insert a value as already "confirmed": it is pending or auto_accepted');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.lab_values (id, document_id, profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c7', 'Synthetic')$$) <> 'ok', true, 'STORY-059 (design) a value may name only a document of its own profile: D_M_M is on P_M, not P_X');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a1', $$insert into public.lab_values (id, document_id, profile_id, page_no, raw_text) values ('00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic')$$), 'ok', 'STORY-059 (control) the same insert with the right document is allowed for the owner');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a4', $$insert into public.lab_values (id, document_id, profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000eb', '00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000c4', 'Synthetic')$$), '42501', 'STORY-059 a viewer cannot add a value, even for the own profile');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a3', $$insert into public.lab_values (id, document_id, profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000ec', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 'Synthetic')$$), '42501', 'STORY-059 a member cannot add a value for P_X');
select is(pg_temp.as_try('00000000-0000-0000-0000-0000000000a5', $$insert into public.lab_values (id, document_id, profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000ed', null, '00000000-0000-0000-0000-0000000000c1', 'Synthetic')$$), '42501', 'STORY-059 another family''s owner cannot add a value for P_O');

select * from finish();
rollback;
