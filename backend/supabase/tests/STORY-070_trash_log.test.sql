-- STORY-070 AC5, the `delete` and `restore` entries (slice 4, PR S4-8; TL-1 = A). The `purge` entry is asserted in STORY-082_purge.test.sql (AC6 there). AC4 (`edit`, `confirm`) is S5-A10's.
-- Contract: docs/testing/s4/S4-8.md. Every move to the trash and every restore, by a signed-in account, writes one entry in the same transaction: ids and the action word only.
begin;
select plan(24);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql

-- what an entry may hold: the columns of the table other than these are ids and stay null for a document action (STORY-070 AC8)
create function pg_temp.entries(p_action text, p_doc text) returns int language sql as $f$
  select count(*)::int from public.activity_log where action = p_action and document_id = pg_temp.id(p_doc) $f$;

-- ---------- the owner trashes D_X_C (d3, on P_X, uploaded by C): one `delete` entry for the owner, naming document, profile and family
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-070 AC5 setup: the owner moves D_X_C to the trash');
select is(pg_temp.entries('delete', 'd3'), 1, 'STORY-070 AC5 one `delete` entry for the document');
select is((select actor_account_id from public.activity_log where action = 'delete' and document_id = pg_temp.id('d3')), pg_temp.id('a1'), 'STORY-070 AC5 the actor is the account that trashed it (not the uploader)');
select is((select profile_id from public.activity_log where action = 'delete' and document_id = pg_temp.id('d3')), pg_temp.id('c7'), 'STORY-070 AC5 the entry names the profile of the document (P_X)');
select is((select group_id from public.activity_log where action = 'delete' and document_id = pg_temp.id('d3')), pg_temp.id('b1'), 'STORY-070 AC5 and the family');
select is((select at = now() from public.activity_log where action = 'delete' and document_id = pg_temp.id('d3')), true, 'STORY-070 AC5 and the time of the action');
select is((select count(*)::int from public.activity_log where action = 'delete' and document_id = pg_temp.id('d3')
            and (target_account_id is not null or invite_id is not null or old_role is not null or new_role is not null)), 0, 'STORY-070 AC5 the entry holds the ids and the action word only: no other column is set');

-- ---------- the caregiver who uploaded it restores it: one `restore` entry, actor C
select is(pg_temp.as_upd('a2', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-070 AC5 setup: the caregiver restores their own upload');
select is(pg_temp.entries('restore', 'd3'), 1, 'STORY-070 AC5 one `restore` entry for the document');
select is((select actor_account_id from public.activity_log where action = 'restore' and document_id = pg_temp.id('d3')), pg_temp.id('a2'), 'STORY-070 AC5 the actor is the account that restored it');
select is((select profile_id from public.activity_log where action = 'restore' and document_id = pg_temp.id('d3')), pg_temp.id('c7'), 'STORY-070 AC5 the restore entry names the profile');
select is((select group_id from public.activity_log where action = 'restore' and document_id = pg_temp.id('d3')), pg_temp.id('b1'), 'STORY-070 AC5 and the family');
select is((select count(*)::int from public.activity_log where action = 'restore' and document_id = pg_temp.id('d3')
            and (target_account_id is not null or invite_id is not null or old_role is not null or new_role is not null)), 0, 'STORY-070 AC5 the restore entry holds ids and the action word only');

-- ---------- trash again: a third entry, so the log shows delete, restore, delete (a log of what happened, not of the current state)
select is(pg_temp.as_upd('a3', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1', 'STORY-070 AC5 setup: the member trashes a document of the own profile');
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-070 AC5 setup: the owner trashes D_X_C a second time');
select is(pg_temp.entries('delete', 'd3'), 2, 'STORY-070 AC5 two `delete` entries for D_X_C after trash, restore, trash');
select is(pg_temp.entries('delete', 'd1'), 1, 'STORY-070 AC5 and one for the member''s document');
select is((select actor_account_id from public.activity_log where action = 'delete' and document_id = pg_temp.id('d1')), pg_temp.id('a3'), 'STORY-070 AC5 whose actor is the member');

-- ---------- a second trash of a document already in the trash, and a refused action, write nothing
select set_config('s48.n', (select count(*) from public.activity_log)::text, true);
select pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d3'$$);
select pg_temp.as_upd('a4', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d5'$$);
select pg_temp.as_upd('a4', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d3'$$);
select pg_temp.as_upd('a3', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d3'$$);
select pg_temp.as_upd('a5', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d4'$$);
select is((select count(*) from public.activity_log)::text, current_setting('s48.n'), 'STORY-070 AC5 a repeated trash and four refused actions (viewer, member, another family) wrote no entry');

-- ---------- the log write and the action are one transaction: if the entry cannot be written, the document does not move
select pg_temp.owner_untrash('d3');
alter table public.activity_log add constraint s48_no_delete_entries check (action <> 'delete') not valid;
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d3'$$), '23514', 'STORY-070 AC5 edge: with the log write refused, the trash is refused with it');
select is(pg_temp.is_trashed('d3'), false, 'STORY-070 AC5 edge: and the document is not in the trash');
alter table public.activity_log drop constraint s48_no_delete_entries;
select pg_temp.owner_trash('d3');
alter table public.activity_log add constraint s48_no_restore_entries check (action <> 'restore') not valid;
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d3'$$), '23514', 'STORY-070 AC5 edge: with the log write refused, the restore is refused with it');
select is(pg_temp.is_trashed('d3'), true, 'STORY-070 AC5 edge: and the document is still in the trash');
alter table public.activity_log drop constraint s48_no_restore_entries;

-- ---------- clients still cannot write or change the log (STORY-070 AC7, unchanged by this PR)
select is(pg_temp.as_upd('a1', $$update public.activity_log set action = 'view' where document_id = '00000000-0000-0000-0000-0000000000d3'$$), '42501', 'STORY-070 AC7 the owner still cannot change a log entry');

select * from finish();
rollback;
