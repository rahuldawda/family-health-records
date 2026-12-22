-- STORY-061 cells 1-15: restore from the trash per role (slice 4, PR S4-8; TL-1 = A). Contract: docs/testing/s4/S4-8.md.
-- "Restore" is the UPDATE the story and STORY-060 cell 20 describe: `update public.documents set deleted_at = null where id = ...` as the signed-in account. The story allows "a restore
-- function or an UPDATE policy"; the tests use the UPDATE, so a function must still leave this statement working (the web and Android apps send it).
-- "Denied" = the statement raises 42501 or changes no row, AND the document is still in the trash. Every fixture document is in the trash first (STORY-061 fixture line), uploaded by:
-- d1 D_M_M by M, d2 D_M_C by C, d3 D_X_C by C, d4 D_X_O by O, d5 D_V_C by C, d6 D_2 by O2, f1 D_O_O by O, f2 D_C_C by C.
begin;
select plan(38);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql

-- one confirmed value on D_X_C (d3) before the trash, so cell 15 has a label to clear
update public.lab_values set verification_status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000e3';
-- every document into the trash, as the table owner (no signed-in caller: the given time and person are kept)
update public.documents set deleted_at = now() - interval '2 days', deleted_by = pg_temp.id('a1'); -- no act() has run yet: no signed-in caller

-- ---------- cells 1-3: Owner restores anything
select is(pg_temp.try_restore('a1', 'd4'), 'allowed', 'STORY-061 cell 1 Owner restores D_X_O (an own upload)');
select is(pg_temp.try_restore('a1', 'd3'), 'allowed', 'STORY-061 cell 2 Owner restores D_X_C (the caregiver''s upload)');
select is(pg_temp.try_restore('a1', 'd1'), 'allowed', 'STORY-061 cell 3 Owner restores D_M_M (the member''s upload)');
-- put them back for the cells that follow
select pg_temp.owner_trash('d4', now() - interval '2 days'); select pg_temp.owner_trash('d3', now() - interval '2 days'); select pg_temp.owner_trash('d1', now() - interval '2 days');

-- ---------- cells 4 and 5: Caregiver restores own uploads only
select is(pg_temp.try_restore('a2', 'd3'), 'allowed', 'STORY-061 cell 4 Caregiver restores D_X_C (an own upload)');
select pg_temp.owner_trash('d3', now() - interval '2 days');
select is(pg_temp.try_restore('a2', 'd4'), 'denied', 'STORY-061 cell 5 Caregiver cannot restore D_X_O (the owner''s upload)');
select is(pg_temp.try_restore('a2', 'd1'), 'denied', 'STORY-061 cell 5 Caregiver cannot restore D_M_M (the member''s upload)');
select is(pg_temp.try_restore('a2', 'f1'), 'denied', 'STORY-061 cell 5 Caregiver cannot restore D_O_O (the owner''s own document)');
select is(pg_temp.try_restore('a2', 'f2'), 'allowed', 'STORY-061 cell 4 Caregiver restores D_C_C (an own upload on the own profile)');
select pg_temp.owner_trash('f2', now() - interval '2 days');
select is(pg_temp.try_restore('a2', 'd2'), 'allowed', 'STORY-061 cell 4 Caregiver restores D_M_C (an own upload on the member''s profile)');
select pg_temp.owner_trash('d2', now() - interval '2 days');

-- ---------- cells 6, 7 and 8: Member restores own uploads only
select is(pg_temp.try_restore('a3', 'd1'), 'allowed', 'STORY-061 cell 6 Member restores D_M_M (an own upload)');
select pg_temp.owner_trash('d1', now() - interval '2 days');
select is(pg_temp.try_restore('a3', 'd3'), 'denied', 'STORY-061 cell 7 Member cannot restore D_X_C (not an own upload, another person''s profile)');
select is(pg_temp.try_restore('a3', 'd4'), 'denied', 'STORY-061 cell 7 Member cannot restore D_X_O');
select is(pg_temp.try_restore('a3', 'd2'), 'denied', 'STORY-061 cell 8 Member cannot restore D_M_C (not an own upload, even on the own profile; OD-011, decided 19 Dec 2026)');

-- ---------- cells 9 and 10: Viewer never
select is(pg_temp.try_restore('a4', 'd5'), 'denied', 'STORY-061 cell 9 Viewer cannot restore D_V_C on the own profile');
select is(pg_temp.try_restore('a4', 'd3'), 'denied', 'STORY-061 cell 10 Viewer cannot restore D_X_C');
select is(pg_temp.try_restore('a4', 'd1'), 'denied', 'STORY-061 cell 10 Viewer cannot restore D_M_M');

-- ---------- cell 11: a demoted uploader. C uploaded D_X_C and could restore it; the owner makes C a viewer; the right goes with the role
update public.memberships set role = 'viewer' where account_id = pg_temp.id('a2');
select is(pg_temp.try_restore('a2', 'd3'), 'denied', 'STORY-061 cell 11 C is changed to viewer, then cannot restore D_X_C any more (viewer: no)');
update public.memberships set role = 'caregiver' where account_id = pg_temp.id('a2');
select is(pg_temp.try_restore('a2', 'd3'), 'allowed', 'STORY-061 cell 11 control: with the caregiver role back, C restores D_X_C again');
select pg_temp.owner_trash('d3', now() - interval '2 days');

-- ---------- cells 12 and 13: cross-group, from both sides
select is(pg_temp.try_restore('a1', 'd6'), 'denied', 'STORY-061 cell 12 Owner cannot restore D_2 (another family)');
select is(pg_temp.try_restore('a2', 'd6'), 'denied', 'STORY-061 cell 12 Caregiver cannot restore D_2');
select is(pg_temp.try_restore('a3', 'd6'), 'denied', 'STORY-061 cell 12 Member cannot restore D_2');
select is(pg_temp.try_restore('a4', 'd6'), 'denied', 'STORY-061 cell 12 Viewer cannot restore D_2');
select is(pg_temp.try_restore('a5', 'd3'), 'denied', 'STORY-061 cell 13 the other family''s owner cannot restore D_X_C');
select is(pg_temp.as_upd('a5', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d6'$$), 'rows:1', 'STORY-061 cell 13 control: the other family''s owner restores their own D_2');

-- ---------- the owner restores "anything", including a document whose uploader is gone (uploaded_by is null after the account was deleted); nobody else may
update public.documents set uploaded_by = null where id = pg_temp.id('f1');
select is(pg_temp.try_restore('a2', 'f1'), 'denied', 'STORY-061 a caregiver cannot restore a document whose uploader no longer exists');
select is(pg_temp.try_restore('a1', 'f1'), 'allowed', 'STORY-061 the owner can (anything)');

-- ---------- cell 14: after the purge there is nothing to restore. The row is gone (the purge itself is STORY-082); the restore finds no row and recreates nothing
update public.lab_values set source_deleted = true, page_no = null where document_id = pg_temp.id('d5');
delete from public.documents where id = pg_temp.id('d5');
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d5'$$), 'rows:0', 'STORY-061 cell 14 the owner''s restore of a purged document changes no row');
select is((select count(*)::int from public.documents where id = pg_temp.id('d5')), 0, 'STORY-061 cell 14 and recreates nothing');

-- ---------- cell 15: a restore takes the "source deleted" label off the document's kept values, and clears who and when
select is((select source_deleted from public.lab_values where id = '00000000-0000-0000-0000-0000000000e3'), true, 'STORY-061 cell 15 precondition: the confirmed value of the trashed D_X_C is labelled "source deleted"');
select is(pg_temp.try_restore('a2', 'd3'), 'allowed', 'STORY-061 cell 15 C restores D_X_C');
select is((select source_deleted from public.lab_values where id = '00000000-0000-0000-0000-0000000000e3'), false, 'STORY-061 cell 15 the value''s source_deleted is false again');
select is((select deleted_at is null and deleted_by is null from public.documents where id = pg_temp.id('d3')), true, 'STORY-061 cell 15 deleted_at is null, and deleted_by with it (nobody is shown as having deleted it)');
select is((select count(*)::int from public.lab_values where document_id = pg_temp.id('d3')), 1, 'STORY-061 cell 15 the restore deleted and created no value');

-- ---------- (QA addition, team lead to confirm) once a document has been in the trash for 30 days it is due for the purge, and the job may already have deleted its file; a restore of a due
-- document would bring back a report with no file. So from the 30th day nobody restores, the owner included (the screens say "Deleted permanently in 0 days" from then on).
select pg_temp.owner_trash('d2', now() - interval '30 days' + interval '1 minute', 'a1');
select is(pg_temp.try_restore('a1', 'd2'), 'allowed', 'STORY-061 a document that has been in the trash for 30 days minus a minute can still be restored (owner)');
select pg_temp.owner_trash('d2', now() - interval '30 days' - interval '1 minute', 'a1');
select is(pg_temp.try_restore('a1', 'd2'), 'denied', 'STORY-061 at 30 days and a minute the owner cannot restore it: it is due for the purge');
select is(pg_temp.try_restore('a2', 'd2'), 'denied', 'STORY-061 nor can the caregiver who uploaded it');

-- ---------- a restore of a document that is not in the trash changes nothing and writes no second entry (STORY-070 AC5)
select set_config('s48.restores', (select count(*) from public.activity_log where action = 'restore')::text, true);
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = null where id = '00000000-0000-0000-0000-0000000000d3'$$) in ('rows:0', 'rows:1'), true, 'STORY-061 restoring a document that is already out of the trash is harmless');
select is((select count(*) from public.activity_log where action = 'restore')::text, current_setting('s48.restores'), 'STORY-061 and it writes no restore entry (STORY-070 AC5)');

select * from finish();
rollback;
