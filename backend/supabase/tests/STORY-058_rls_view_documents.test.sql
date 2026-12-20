-- STORY-058 cells 1-11 and 14-16 on the tables slice 4 adds: documents, document_pages, lab_values (PR S4-3). A new file, because STORY-058_rls_view.test.sql is
-- protected; the cells are the same ones and name the same ids. Cell 12 (removed member) is slice 4 PR S4-6. Contract: docs/testing/SLICE4_ACCEPTANCE.md S4-3.
-- Fixture documents (fixtures/rls_documents.psql): d1 D_M_M, d2 D_M_C (P_M), d3 D_X_C, d4 D_X_O (P_X), d5 D_V_C (P_V), d6 D_2 (P_O2), d7 on P_Y, d8 on P_K, d9 on P_K2.
-- "Visible set" = the documents of P_O, P_C, P_M, P_V, P_X, P_K2 = d1 d2 d3 d4 d5 d9. Every document has one page and one value, with the same last digit.
begin;
select plan(31);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

-- the last digit of each id the account can read, in order: documents by id, pages by document, values by id
create function pg_temp.docs(p_account uuid) returns text language plpgsql as $$
declare r text; begin perform pg_temp.act(p_account); select coalesce(string_agg(right(id::text, 1), '' order by id), '') into r from public.documents; reset role; return r; end $$;
create function pg_temp.pages(p_account uuid) returns text language plpgsql as $$
declare r text; begin perform pg_temp.act(p_account); select coalesce(string_agg(right(document_id::text, 1), '' order by document_id, page_no), '') into r from public.document_pages; reset role; return r; end $$;
create function pg_temp.vals(p_account uuid) returns text language plpgsql as $$
declare r text; begin perform pg_temp.act(p_account); select coalesce(string_agg(right(id::text, 1), '' order by id), '') into r from public.lab_values; reset role; return r; end $$;
create function pg_temp.all3(p_account uuid) returns text language sql as $$ select pg_temp.docs(p_account) || '|' || pg_temp.pages(p_account) || '|' || pg_temp.vals(p_account) $$;

-- sanity of the fixture itself (as the table owner): nine documents, nine pages, nine values
select is((select count(*)::int from public.documents) || '/' || (select count(*)::int from public.document_pages) || '/' || (select count(*)::int from public.lab_values), '9/9/9', 'STORY-058 fixture: nine documents, nine pages, nine values');

-- ---------- cells 1-4: view, each role, each table
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a1'), '12345789|12345789|12345789', 'STORY-058 cell 1 Owner reads the visible set plus the documents of P_Y and P_K (cells 14, 15), in all three tables, and none of D_2');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a2'), '12345789|12345789|12345789', 'STORY-058 cell 2 Caregiver (who created P_Y and P_K) reads the same');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a3'), '123459|123459|123459', 'STORY-058 cell 3 Member reads exactly the visible set, including P_X''s and others'' documents');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a4'), '123459|123459|123459', 'STORY-058 cell 4 Viewer reads exactly the visible set');

-- ---------- cells 6-9: cross-group, each role, filtered to G2
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a1') ~ '6', false, 'STORY-058 cell 6 Owner: D_2, its page and its value are not visible');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a2') ~ '6', false, 'STORY-058 cell 7 Caregiver: none of G2');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a3') ~ '6', false, 'STORY-058 cell 8 Member: none of G2');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a4') ~ '6', false, 'STORY-058 cell 9 Viewer: none of G2');
-- by id, not by listing
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.documents where id = '00000000-0000-0000-0000-0000000000d6') + (select count(*)::int from public.document_pages where document_id = '00000000-0000-0000-0000-0000000000d6') + (select count(*)::int from public.lab_values where id = '00000000-0000-0000-0000-0000000000e6' or document_id = '00000000-0000-0000-0000-0000000000d6'), 0, 'STORY-058 cell 6 asking for D_2 by id gives 0 rows, not an error that shows it exists');
select is((select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c5'), 0, 'STORY-058 cell 6 and by the profile id of P_O2');
reset role;

-- ---------- cell 10: reverse
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a5'), '6|6|6', 'STORY-058 cell 10 O2 reads D_2 (the control) and nothing of G1: not D_X_C, not the hidden P_Y, P_K documents, not the visible P_K2 one');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a6'), '6|6|6', 'STORY-058 cell 10 M2 likewise');

-- ---------- cell 11: anonymous
select is(has_table_privilege('anon', 'public.documents', 'SELECT') or has_table_privilege('anon', 'public.document_pages', 'SELECT') or has_table_privilege('anon', 'public.lab_values', 'SELECT'), false, 'STORY-058 cell 11 anon has no SELECT privilege on documents, document_pages or lab_values');
set local role anon;
select throws_ok($$select * from public.documents$$, '42501', null, 'STORY-058 cell 11 an anonymous select of documents is refused');
select throws_ok($$select * from public.document_pages$$, '42501', null, 'STORY-058 cell 11 of document_pages');
select throws_ok($$select * from public.lab_values$$, '42501', null, 'STORY-058 cell 11 of lab_values');
reset role;

-- ---------- cell 14: a managed adult without live consent (P_Y): its documents, pages and values are hidden from M and V
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a3') ~ '7', false, 'STORY-058 cell 14 M: nothing of P_Y in any table');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a4') ~ '7', false, 'STORY-058 cell 14 V: nothing of P_Y in any table');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a2') ~ '7.*\|.*7.*\|.*7', true, 'STORY-058 cell 14 C (its creator) sees the document, the page and the value of P_Y');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a1') ~ '7.*\|.*7.*\|.*7', true, 'STORY-058 cell 14 O sees them too');
-- ---------- cell 15: a child waiting for the owner's approval (P_K)
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a3') ~ '8', false, 'STORY-058 cell 15 M: nothing of P_K in any table');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a4') ~ '8', false, 'STORY-058 cell 15 V: nothing of P_K in any table');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a2') ~ '8.*\|.*8.*\|.*8', true, 'STORY-058 cell 15 C sees the document, page and value of P_K');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a1') ~ '8.*\|.*8.*\|.*8', true, 'STORY-058 cell 15 O sees them');
-- the approved child (P_K2) is in the visible set already (cells 3 and 4 read d9); say it on its own
select is(pg_temp.docs('00000000-0000-0000-0000-0000000000a3') ~ '9' and pg_temp.docs('00000000-0000-0000-0000-0000000000a4') ~ '9', true, 'STORY-058 cell 15 (control) the approved child P_K2''s document is visible to M and V');
-- ---------- cell 16: consent restored, inside this transaction, a new live managed_adult record for P_Y
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c8', 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral', '2026-12-10 10:00:00+00');
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a3'), '1234579|1234579|1234579', 'STORY-058 cell 16 M now reads P_Y''s document, page and value as well');
select is(pg_temp.docs('00000000-0000-0000-0000-0000000000a4'), '1234579', 'STORY-058 cell 16 and V');
select is(pg_temp.docs('00000000-0000-0000-0000-0000000000a3') ~ '8', false, 'STORY-058 cell 16 P_K''s document stays hidden: only P_Y was restored');
-- and the reverse: withdraw it again and it goes at the next statement
update public.consent_records set withdrawn_at = '2026-12-11 10:00:00+00' where subject_profile_id = '00000000-0000-0000-0000-0000000000c8';
select is(pg_temp.docs('00000000-0000-0000-0000-0000000000a3') ~ '7', false, 'STORY-058 cells 14 and 16 withdrawing every consent record of P_Y hides its documents again at once');
-- the owner's approval of the waiting child is what shows its documents
update public.profiles set approved_at = '2026-12-12 10:00:00+00', approved_by = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000c9';
select is(pg_temp.all3('00000000-0000-0000-0000-0000000000a4'), '1234589|1234589|1234589', 'STORY-058 cell 15 once the owner approves P_K the child''s document is visible to V as well (and P_Y stays hidden after its withdrawal)');

select * from finish();
rollback;
