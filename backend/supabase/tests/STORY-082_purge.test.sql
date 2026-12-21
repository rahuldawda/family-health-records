-- STORY-082 AC1-3 and AC5-8 in the database (slice 4, PR S4-8; AC4, the storage side, is in functions/tests/STORY-082.purge-sequence.int.test.ts, and the whole job in STORY-082.purge.int.test.ts),
-- with STORY-070 AC5 (the `purge` entry). Contract: docs/testing/s4/S4-8.md "the database functions the tests call". Three functions, all SECURITY DEFINER, service role only:
--   public.list_documents_due_for_purge() returns table (id uuid, storage_provider text, object_key uuid)   documents in the trash for 30 days or more
--   public.purge_document(p_document_id uuid) returns boolean   true when it purged the document, false when there was nothing to do (not in the trash, not due, already gone)
--   public.trash_overdue_count() returns integer                 documents in the trash for more than 31 days (the job's own health check, AC8)
-- Times are set as the table owner relative to now(); inside one transaction now() does not move, so "30 days minus a minute" is exact.
begin;
select plan(35);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql

-- documents (all `ready`, one page, one pending value each, from the fixtures):
--   d1 D_M_M trashed 30 days minus 1 minute ago   -> kept (AC1)         d2 D_M_C trashed 30 days plus 1 minute ago -> due (AC2)
--   d3 D_X_C not in the trash, created 400 days ago -> never touched (AC7)   d4 D_X_O trashed 29 days ago -> kept
--   d5 D_V_C trashed 32 days ago, provider b2 -> due and overdue          d6 D_2 (another family) trashed 45 days ago -> due and overdue
update public.documents set created_at = now() - interval '400 days' where id = pg_temp.id('d3');
update public.documents set storage_provider = 'b2' where id = pg_temp.id('d5');
select pg_temp.owner_trash('d1', now() - interval '30 days' + interval '1 minute', 'a3');
select pg_temp.owner_trash('d2', now() - interval '30 days' - interval '1 minute', 'a1');
select pg_temp.owner_trash('d4', now() - interval '29 days', 'a1');
select pg_temp.owner_trash('d5', now() - interval '32 days', 'a1');
select pg_temp.owner_trash('d6', now() - interval '45 days', 'a5');
-- a confirmed value on d2 so the purge entry and the kept value can be seen together
update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e2';
delete from public.activity_log;

create function pg_temp.due() returns text language plpgsql as $f$
declare r text;
begin set local role service_role; select coalesce(string_agg(right(id::text, 2) || ':' || storage_provider || ':' || (object_key = (select d.object_key from public.documents d where d.id = l.id))::text, ',' order by id), '') into r
        from public.list_documents_due_for_purge() l; reset role; return r;
exception when others then reset role; return 'error'; end $f$;
create function pg_temp.overdue() returns text language plpgsql as $f$
declare r text;
begin set local role service_role; select public.trash_overdue_count()::text into r; reset role; return r;
exception when others then reset role; return 'error'; end $f$;
create function pg_temp.exists_doc(p_doc text) returns int language sql as $f$ select count(*)::int from public.documents where id = pg_temp.id(p_doc) $f$;
-- claims a document the way the job does before it deletes the object: the purge acts only on a claimed (purging) row. The claim itself is tested in STORY-082_purge_claim.test.sql.
create function pg_temp.claim_job(p_doc text) returns void language plpgsql as $f$ begin set local role service_role; perform public.claim_for_purge(pg_temp.id(p_doc)); reset role; perform set_config('request.jwt.claims', '', true); end $f$;

-- ---------- who may call: the service role and nobody else (the purge deletes health records for good)
select is((select bool_and(coalesce(has_function_privilege('service_role', to_regprocedure(f), 'execute'), false)) from unnest(array['public.list_documents_due_for_purge()', 'public.purge_document(uuid)', 'public.trash_overdue_count()']) f), true, 'STORY-082 the service role may call the three purge functions');
select is((select bool_or(coalesce(has_function_privilege('authenticated', to_regprocedure(f), 'execute') or has_function_privilege('anon', to_regprocedure(f), 'execute') or has_function_privilege('public', to_regprocedure(f), 'execute'), true)) from unnest(array['public.list_documents_due_for_purge()', 'public.purge_document(uuid)', 'public.trash_overdue_count()']) f), false, 'STORY-082 neither a signed-in account, nor anon, nor PUBLIC may');
select is(pg_temp.purge_as('authenticated', 'd2'), '42501', 'STORY-082 a signed-in caller who calls purge_document is refused');
select is(pg_temp.purge_as('anon', 'd2'), '42501', 'STORY-082 anon is refused too');
select is(pg_temp.exists_doc('d2'), 1, 'STORY-082 and the document is still there');
select is((select prosecdef and exists (select 1 from unnest(proconfig) c where c in ('search_path=""', 'search_path=')) from pg_proc where oid = to_regprocedure('public.purge_document(uuid)')), true, 'STORY-082 purge_document is SECURITY DEFINER with an empty search_path (the ADR-003 addendum rule for functions that run as the table owner)');

-- ---------- AC1, AC2, AC7: what is due
select is(pg_temp.due(), 'd2:r2:true,d5:b2:true,d6:r2:true', 'STORY-082 AC1, AC2, AC7 due: the three documents trashed more than 30 days ago, in every family, with the provider and object key of the row; not the one a minute short of 30 days, the 29-day one, or the live 400-day-old one');
select is(pg_temp.purge('d1'), 'false', 'STORY-082 AC1 a document trashed 30 days minus a minute ago is kept');
select is(pg_temp.exists_doc('d1'), 1, 'STORY-082 AC1 its row is still there');
select is(pg_temp.purge('d4'), 'false', 'STORY-082 AC1 a document trashed 29 days ago is kept');
select is(pg_temp.purge('d3'), 'false', 'STORY-082 AC7 a document that is not in the trash is never touched, whatever its age');
select is(pg_temp.exists_doc('d3') + (select count(*)::int from public.document_pages where document_id = pg_temp.id('d3')) + (select count(*)::int from public.lab_values where document_id = pg_temp.id('d3')), 3, 'STORY-082 AC7 neither are its page or its value');
select is(pg_temp.purge('00'), 'false', 'STORY-082 a document id that does not exist is a plain "nothing to do", not an error');
select is((select count(*)::int from public.activity_log), 0, 'STORY-082 the six calls so far (refused, kept, absent) wrote no log entry');

-- ---------- a restore between the list and the purge wins: the purge looks again before it deletes
select pg_temp.owner_untrash('d6');
select is(pg_temp.purge('d6'), 'false', 'STORY-082 a document restored after it was listed is not purged');
select is((select count(*)::int from public.documents where id = pg_temp.id('d6') and deleted_at is null), 1, 'STORY-082 and it is still in the family''s list of reports');
select pg_temp.owner_trash('d6', now() - interval '45 days', 'a5');

-- ---------- AC8: the health check. Overdue = in the trash for more than 31 days
select is(pg_temp.overdue(), '2', 'STORY-082 AC8 two documents (32 and 45 days) have been in the trash longer than 31 days');
select pg_temp.owner_trash('d4', now() - interval '31 days' - interval '1 minute', 'a1');
select is(pg_temp.overdue(), '3', 'STORY-082 AC8 31 days and a minute counts');
select pg_temp.owner_trash('d4', now() - interval '31 days' + interval '1 minute', 'a1');
select is(pg_temp.overdue(), '2', 'STORY-082 AC8 31 days minus a minute does not');
select pg_temp.owner_trash('d4', now() - interval '29 days', 'a1');

-- ---------- AC2, AC3, AC6: the purge itself
select pg_temp.claim_job('d2');
select is(pg_temp.purge('d2'), 'true', 'STORY-082 AC2 a document trashed 30 days and a minute ago is purged');
select is(pg_temp.exists_doc('d2'), 0, 'STORY-082 AC2 its documents row is gone');
select is((select count(*)::int from public.document_pages where document_id = pg_temp.id('d2')), 0, 'STORY-082 AC2 and its document_pages rows');
select is((select count(*)::int from public.lab_values where id = '00000000-0000-0000-0000-0000000000e2' and source_deleted and document_id is null and page_no is null), 1, 'STORY-082 AC3 its confirmed value remains, labelled "source deleted", with no page link (the full column check is STORY-083 AC3)');
select is((select count(*)::int from public.activity_log where action = 'purge'), 1, 'STORY-082 AC6 one "permanently deleted" entry');
select is((select actor_account_id is null and document_id = pg_temp.id('d2') and profile_id = pg_temp.id('c3') and group_id = pg_temp.id('b1') and at = now()
             from public.activity_log where action = 'purge'), true, 'STORY-082 AC6 the entry has no actor (the system), names the document, its profile and family, and the time');
select is((select count(*)::int from public.activity_log where action = 'purge' and (target_account_id is not null or invite_id is not null or old_role is not null or new_role is not null)), 0, 'STORY-070 AC5 the purge entry holds ids and the action word only');
select is(pg_temp.due(), 'd5:b2:true,d6:r2:true', 'STORY-082 AC2 the purged document is no longer listed');

-- ---------- AC5: idempotent
select is(pg_temp.purge('d2'), 'false', 'STORY-082 AC5 the second run on the same document does nothing');
select is((select count(*)::int from public.activity_log where action = 'purge'), 1, 'STORY-082 AC5 and writes no second entry');
select is((select count(*)::int from public.lab_values where id = '00000000-0000-0000-0000-0000000000e2' and source_deleted), 1, 'STORY-082 AC5 and the kept value is as it was');

-- ---------- the other two due documents, one per provider, and another family's: purged on their own, the live ones untouched
select pg_temp.claim_job('d5');
select is(pg_temp.purge('d5'), 'true', 'STORY-082 AC2 the b2 document is purged');
select pg_temp.claim_job('d6');
select is(pg_temp.purge('d6'), 'true', 'STORY-082 AC2 the other family''s document is purged, and the entry names that family');
select is((select group_id from public.activity_log where action = 'purge' and document_id = pg_temp.id('d6')), pg_temp.id('b2'), 'STORY-082 AC6 the entry of the other family is in that family''s log');
select is(pg_temp.overdue(), '0', 'STORY-082 AC8 after the run no document has been in the trash longer than 31 days');
select is((select string_agg(right(id::text, 2), ',' order by id) from public.documents where id in (pg_temp.id('d1'), pg_temp.id('d3'), pg_temp.id('d4'))), 'd1,d3,d4', 'STORY-082 AC1, AC7 the kept documents and the live one are all still there');

select * from finish();
rollback;
