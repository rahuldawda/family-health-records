-- STORY-060 cells 9-16, 18 and 20: "delete to trash" per role (slice 4, PR S4-8; team lead decision TL-1 = A, 20 Dec 2026). Cells 1-8, 17, 19 and 21 (confirm, hard delete, verified_by)
-- belong to PR S5-A10 and are not here. Contract: docs/testing/s4/S4-8.md.
-- "Trash" is the UPDATE the story names: `update public.documents set deleted_at = now() where id = ...` as the signed-in account. "Denied" = the statement raises 42501 or
-- changes no row, AND the document is not in the trash afterwards. Roles: O a1, C a2, M a3, V a4 (family one); O2 a5, M2 a6 (family two). Documents: see rls_documents.psql and trash_docs.psql.
begin;
select plan(49);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql

-- ---------- cells 9 and 10: owner
select is(pg_temp.try_trash('a1', 'f1'), 'allowed', 'STORY-060 cell 9 Owner trashes a document of the own profile P_O');
select is(pg_temp.try_trash('a1', 'd3'), 'allowed', 'STORY-060 cell 10 Owner trashes D_X_C (a caregiver''s upload on P_X)');
select is(pg_temp.try_trash('a1', 'd1'), 'allowed', 'STORY-060 cell 10 Owner trashes D_M_M (a member''s upload on P_M)');
-- ---------- cells 11 and 12: caregiver
select is(pg_temp.try_trash('a2', 'f2'), 'allowed', 'STORY-060 cell 11 Caregiver trashes a document of the own profile P_C');
select is(pg_temp.try_trash('a2', 'd4'), 'allowed', 'STORY-060 cell 12 Caregiver trashes D_X_O (the owner''s upload on P_X)');
select is(pg_temp.try_trash('a2', 'd1'), 'allowed', 'STORY-060 cell 12 Caregiver trashes D_M_M');
-- ---------- cells 13 and 14: member, own profile only (also a document somebody else uploaded onto the member''s own profile)
select is(pg_temp.try_trash('a3', 'd2'), 'allowed', 'STORY-060 cell 13 Member trashes D_M_C (the caregiver''s upload on the member''s own profile)');
select is(pg_temp.try_trash('a3', 'd3'), 'denied', 'STORY-060 cell 14 Member cannot trash D_X_C (another person''s profile)');
select is(pg_temp.try_trash('a3', 'd4'), 'denied', 'STORY-060 cell 14 Member cannot trash D_X_O');
select is(pg_temp.try_trash('a3', 'f1'), 'denied', 'STORY-060 cell 14 Member cannot trash the owner''s own document D_O_O');
-- ---------- cells 15 and 16: viewer, nothing
select is(pg_temp.try_trash('a4', 'd5'), 'denied', 'STORY-060 cell 15 Viewer cannot trash D_V_C on the own profile P_V');
select is(pg_temp.try_trash('a4', 'd3'), 'denied', 'STORY-060 cell 16 Viewer cannot trash D_X_C');
select is(pg_temp.try_trash('a4', 'd1'), 'denied', 'STORY-060 cell 16 Viewer cannot trash D_M_M');
-- ---------- cell 18: cross-group, from both sides
select is(pg_temp.try_trash('a1', 'd6'), 'denied', 'STORY-060 cell 18 Owner cannot trash D_2 (another family)');
select is(pg_temp.try_trash('a2', 'd6'), 'denied', 'STORY-060 cell 18 Caregiver cannot trash D_2');
select is(pg_temp.try_trash('a3', 'd6'), 'denied', 'STORY-060 cell 18 Member cannot trash D_2');
select is(pg_temp.try_trash('a4', 'd6'), 'denied', 'STORY-060 cell 18 Viewer cannot trash D_2');
select is(pg_temp.try_trash('a5', 'd4'), 'denied', 'STORY-060 cell 18 reverse: the other family''s owner cannot trash D_X_O');
select is(pg_temp.try_trash('a6', 'd2'), 'denied', 'STORY-060 cell 18 reverse: the other family''s member cannot trash D_M_C');
-- nobody without an account
select is((select pg_temp.as_anon_upd()), '42501', 'STORY-060 a signed-out caller (anon) cannot trash anything: no privilege at all');

-- every allowed cell was undone by the table owner, and no denied cell trashed anything
select is((select count(*)::int from public.documents where deleted_at is not null), 0, 'STORY-060 cells 9-16, 18 a denied cell left nothing in the trash');

-- ---------- cell 20: trash rights do not restore. D_X_O (d4) is in the trash; the caregiver sets deleted_at back to null: denied (restore is STORY-061)
select pg_temp.owner_trash('d4'); select pg_temp.owner_trash('d2');
select is(pg_temp.try_restore('a2', 'd4'), 'denied', 'STORY-060 cell 20 Caregiver cannot take D_X_O back out of the trash with the same UPDATE that put it in');
select is(pg_temp.try_restore('a3', 'd2'), 'denied', 'STORY-060 cell 20 Member who trashed D_M_C cannot restore it (matrix as written, OD-011)');
-- ... and the restore rights stay narrow even for the trashing person: the member trashed d2 above through a policy that must not double as a restore policy
select is((select count(*)::int from public.documents where deleted_at is not null), 2, 'STORY-060 cell 20 the denied restores changed nothing: both documents are still in the trash');
select pg_temp.owner_untrash('d4'); select pg_temp.owner_untrash('d2');

-- ---------- what the database sets, not the client (a client could back-date `deleted_at` to make the 30-day purge run at once)
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() - interval '40 days' where id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1',
  'STORY-060 a client that sends a back-dated deleted_at still moves the document to the trash');
select is((select deleted_at = now() from public.documents where id = pg_temp.id('d3')), true, 'STORY-060 the stored deleted_at is the server time, not the 40-days-ago value the client sent (no way to force an early purge)');
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() + interval '40 days' where id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1',
  'STORY-060 a client that sends a future deleted_at still moves the document to the trash');
select is((select deleted_at = now() from public.documents where id = pg_temp.id('d1')), true, 'STORY-060 the stored deleted_at is the server time, not the future value (no way to hide a document from the purge)');
select is((select deleted_by from public.documents where id = pg_temp.id('d3')), pg_temp.id('a1'), 'STORY-060 deleted_by is the caller');
select is((select deleted_by from public.documents where id = pg_temp.id('d1')), pg_temp.id('a1'), 'STORY-060 deleted_by is the caller (second document)');

-- the client cannot choose who deleted it, nor touch any other column in the same statement
select pg_temp.owner_untrash('d3');
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_at = now(), deleted_by = '00000000-0000-0000-0000-0000000000a2' where id = '00000000-0000-0000-0000-0000000000d3'$$), '42501',
  'STORY-060 a client cannot name another account as the one who deleted it');
select is(pg_temp.as_upd('a1', $$update public.documents set deleted_by = '00000000-0000-0000-0000-0000000000a2' where id = '00000000-0000-0000-0000-0000000000d4'$$), '42501',
  'STORY-060 deleted_by alone is not writable by a client either');
select is(pg_temp.is_trashed('d3'), false, 'STORY-060 the refused statements left the document out of the trash');
create function pg_temp.col_try(p_set text) returns text language sql as $f$
  select pg_temp.as_upd('a1', 'update public.documents set ' || p_set || ' where id = ''00000000-0000-0000-0000-0000000000d3''') $f$;
select is(pg_temp.col_try('object_key = gen_random_uuid()'), '42501', 'STORY-060 a client cannot repoint a document at another file (object_key)');
select is(pg_temp.col_try($$sha256 = repeat('9', 64)$$), '42501', 'STORY-060 a client cannot change sha256');
select is(pg_temp.col_try($$storage_provider = 'b2'$$), '42501', 'STORY-060 a client cannot change storage_provider');
select is(pg_temp.col_try($$status = 'uploading'$$), '42501', 'STORY-060 a client cannot change status');
select is(pg_temp.col_try('size_bytes = 1'), '42501', 'STORY-060 a client cannot change size_bytes');
select is(pg_temp.col_try($$profile_id = '00000000-0000-0000-0000-0000000000c2'$$), '42501', 'STORY-060 a client cannot move a document to another profile');
select is(pg_temp.col_try($$uploaded_by = '00000000-0000-0000-0000-0000000000a2'$$), '42501', 'STORY-060 a client cannot change who uploaded a document');
select is(pg_temp.col_try('created_at = now()'), '42501', 'STORY-060 a client cannot change created_at');
select is(pg_temp.col_try('deleted_at = now(), object_key = gen_random_uuid()'), '42501', 'STORY-060 trash plus another column in one statement is refused as a whole');
select is(pg_temp.is_trashed('d3'), false, 'STORY-060 and the document is still out of the trash');

-- ---------- moving a trashed document to the trash again changes nothing (it must not restart the 30 days, nor change who did it)
select pg_temp.owner_trash('d4', now() - interval '5 days', 'a2');
select pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() where id = '00000000-0000-0000-0000-0000000000d4'$$);
select is((select deleted_at from public.documents where id = pg_temp.id('d4')), now() - interval '5 days', 'STORY-060 a second trash by a client leaves the original deleted_at (the 30 days are not restarted)');
select is((select deleted_by from public.documents where id = pg_temp.id('d4')), pg_temp.id('a2'), 'STORY-060 and the original deleted_by');
select pg_temp.as_upd('a1', $$update public.documents set deleted_at = now() + interval '9 days' where id = '00000000-0000-0000-0000-0000000000d4'$$);
select is((select deleted_at from public.documents where id = pg_temp.id('d4')), now() - interval '5 days', 'STORY-060 a client cannot move the date of a document already in the trash (no way to extend or shorten the 30 days)');

-- ---------- trash hides nothing from those who may read: the document, its pages and its values stay readable (the Trash screen lists them; STORY-081)
select pg_temp.act(pg_temp.id('a4'));
select is((select count(*)::int from public.documents where id = pg_temp.id('d4')), 1, 'STORY-060 a viewer still reads a trashed document of the family');
select is((select count(*)::int from public.document_pages where document_id = pg_temp.id('d4')), 1, 'STORY-060 and its page');
select is((select count(*)::int from public.lab_values where document_id = pg_temp.id('d4')), 1, 'STORY-060 and its value');
reset role;

select * from finish();
rollback;
