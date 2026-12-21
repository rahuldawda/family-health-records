-- STORY-082 AC2, AC4, AC5, AC8 and STORY-061 (security review of #44, L1 follow-up, section 3 of the S4-8 review): the purge CLAIMS a document before it deletes the object, so a restore at the last instant
-- cannot leave a restored document without its file, and a failed purge is retried and shows as overdue.
-- Contract: docs/testing/s4/S4-8.md "the claim". documents.status gains a third value, 'purging'. Functions, all SECURITY DEFINER with an empty search_path, service role only:
--   public.claim_for_purge(p_document_id uuid) returns boolean   locks the row (FOR UPDATE), re-checks that it is in the trash and due (30 days or more), sets status = 'purging' and answers true; false and nothing
--       changed when it is not in the trash, not due, absent, or not `ready` or `purging`. A row already `purging` answers true again (a retry after a failed run).
--   public.purge_document(p_document_id uuid)   acts only on a `purging` row that is due; a `ready` row, even one that is due, answers false and is left as it is.
--   public.list_documents_due_for_purge()       lists due rows that are `ready` or `purging`.     public.trash_overdue_count()   counts `purging` rows like any other row in the trash.
-- A client cannot restore a `purging` row: that is STORY-061_restore_purging.test.sql. The race with a restore is STORY-082.claim-restore-race.int.test.ts.
-- Times are set as the table owner relative to now(); inside one transaction now() does not move.
begin;
select plan(29);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql

-- d1 trashed 30 days minus a minute (kept)   d2 30 days plus a minute (due)   d3 live   d4 29 days (kept)   d5 32 days, b2 (due, overdue)   d6 another family, 45 days (due, overdue)
update public.documents set storage_provider = 'b2' where id = pg_temp.id('d5');
select pg_temp.owner_trash('d1', now() - interval '30 days' + interval '1 minute', 'a3');
select pg_temp.owner_trash('d2', now() - interval '30 days' - interval '1 minute', 'a1');
select pg_temp.owner_trash('d4', now() - interval '29 days', 'a1');
select pg_temp.owner_trash('d5', now() - interval '32 days', 'a1');
select pg_temp.owner_trash('d6', now() - interval '45 days', 'a5');
delete from public.activity_log;

create function pg_temp.claim_as(p_role text, p_doc text) returns text language plpgsql as $f$
declare r boolean; s text;
begin
  execute format('set local role %I', p_role);
  execute format('select public.claim_for_purge(%L)', pg_temp.id(p_doc)) into r;
  reset role; perform set_config('request.jwt.claims', '', true); return r::text;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return s; end $f$;
create function pg_temp.claim(p_doc text) returns text language sql as $f$ select pg_temp.claim_as('service_role', p_doc) $f$;
create function pg_temp.status_of(p_doc text) returns text language sql as $f$ select coalesce((select status from public.documents where id = pg_temp.id(p_doc)), 'gone') $f$;
create function pg_temp.due() returns text language plpgsql as $f$
declare r text;
begin set local role service_role; select coalesce(string_agg(right(id::text, 2), ',' order by id), '') into r from public.list_documents_due_for_purge(); reset role; return r;
exception when others then reset role; return 'error'; end $f$;
create function pg_temp.overdue() returns text language plpgsql as $f$
declare r text;
begin set local role service_role; select public.trash_overdue_count()::text into r; reset role; return r;
exception when others then reset role; return 'error'; end $f$;

-- ---------- who may call
select is(coalesce(has_function_privilege('service_role', to_regprocedure('public.claim_for_purge(uuid)'), 'execute'), false), true, 'STORY-082 the service role may call claim_for_purge');
select is(coalesce(has_function_privilege('authenticated', to_regprocedure('public.claim_for_purge(uuid)'), 'execute') or has_function_privilege('anon', to_regprocedure('public.claim_for_purge(uuid)'), 'execute') or has_function_privilege('public', to_regprocedure('public.claim_for_purge(uuid)'), 'execute'), true), false, 'STORY-082 nobody else may');
select is(pg_temp.claim_as('authenticated', 'd2'), '42501', 'STORY-082 a signed-in caller who calls claim_for_purge is refused');
select is(pg_temp.claim_as('anon', 'd2'), '42501', 'STORY-082 anon is refused too');
select is(pg_temp.status_of('d2'), 'ready', 'STORY-082 and the document was not touched');
select is((select prosecdef and exists (select 1 from unnest(proconfig) c where c in ('search_path=""', 'search_path=')) from pg_proc where oid = to_regprocedure('public.claim_for_purge(uuid)')), true, 'STORY-082 claim_for_purge is SECURITY DEFINER with an empty search_path');
select is((select count(*)::int from pg_constraint where conrelid = 'public.documents'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%purging%'), 1, 'STORY-082 documents.status allows the value purging');

-- ---------- the claim
select is(pg_temp.due(), 'd2,d5,d6', 'STORY-082 AC2 (control) due before any claim: the three rows');
select is(pg_temp.claim('d2'), 'true', 'STORY-082 AC2 a document trashed 30 days and a minute ago is claimed');
select is(pg_temp.status_of('d2'), 'purging', 'STORY-082 AC2 its status is now purging');
select is((select deleted_at is not null and deleted_by = pg_temp.id('a1') from public.documents where id = pg_temp.id('d2')), true, 'STORY-082 AC2 the claim changes the status and nothing else: it is still in the trash, by the same person');
select is((select count(*)::int from public.activity_log), 0, 'STORY-082 AC6 a claim writes no log entry (the purge writes the one)');
select is((select count(*)::int from public.document_pages where document_id = pg_temp.id('d2')) + (select count(*)::int from public.lab_values where document_id = pg_temp.id('d2')), 2, 'STORY-082 AC3 and the page and the value are untouched until the purge');
select is(pg_temp.claim('d2'), 'true', 'STORY-082 AC5 claiming again answers true (a retry of a run that failed after the claim)');
select is(pg_temp.status_of('d2'), 'purging', 'STORY-082 AC5 and the row is as it was');

-- ---------- what is not claimed
select is(pg_temp.claim('d1'), 'false', 'STORY-082 AC1 30 days minus a minute: not claimed');
select is(pg_temp.claim('d4'), 'false', 'STORY-082 AC1 29 days: not claimed');
select is(pg_temp.claim('d3'), 'false', 'STORY-082 AC7 a document that is not in the trash is never claimed');
select is(pg_temp.claim('00'), 'false', 'STORY-082 an id that does not exist is "nothing to do", not an error');
select is(pg_temp.status_of('d1') || pg_temp.status_of('d4') || pg_temp.status_of('d3'), 'readyreadyready', 'STORY-082 and none of them changed');
select pg_temp.owner_untrash('d6');
select is(pg_temp.claim('d6'), 'false', 'STORY-082 AC4 a restore that won: the claim is false (so no object is deleted)');
select is(pg_temp.status_of('d6'), 'ready', 'STORY-082 AC4 and the restored document is a plain ready document');
select pg_temp.owner_trash('d6', now() - interval '45 days', 'a5');

-- ---------- a claimed row stays on the list and in the overdue count until it is gone: a failed run is retried and shows red
select is(pg_temp.due(), 'd2,d5,d6', 'STORY-082 AC4 the claimed document is still listed (a failed delete or purge is retried the next night)');
select is(pg_temp.overdue(), '2', 'STORY-082 AC8 (control) two rows over 31 days: d5 and d6');
select pg_temp.claim('d5');
select is(pg_temp.overdue(), '2', 'STORY-082 AC8 a claimed row counts as overdue like any other until it is purged');
select pg_temp.owner_trash('d2', now() - interval '31 days' - interval '1 minute', 'a1');
select is(pg_temp.overdue(), '3', 'STORY-082 AC8 and a claimed row that crosses 31 days is counted');
select pg_temp.owner_trash('d2', now() - interval '30 days' - interval '1 minute', 'a1');

-- ---------- the purge acts only on a claimed row
select is(pg_temp.purge_as('service_role', 'd6'), 'false', 'STORY-082 AC4 purge_document on a due row that was not claimed answers false: the claim is what lets the purge proceed');
select is(pg_temp.status_of('d6'), 'ready', 'STORY-082 AC4 and leaves it alone');
select is(pg_temp.purge_as('service_role', 'd2'), 'true', 'STORY-082 AC2 a claimed row is purged');
select * from finish();
rollback;
