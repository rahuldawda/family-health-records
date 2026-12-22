-- STORY-060 cells 1-8 (confirm a value), 17 (D_2's value), 19 (no hard delete) and 21 (verified_by, verified_at), on `lab_values` (slice 5, PR S5-A10).
-- Contract: docs/testing/s5/S5-A10.md and docs/security/S5-A10-plan.md. The trash and restore cells 9-16, 18 and 20 are S4-8's (STORY-060_rls_trash.test.sql, protected).
-- A confirm is `UPDATE lab_values SET verification_status = 'confirmed'` by the signed-in account. Each cell helper (fixtures/edit_confirm.psql) puts a pending value in place with owner SQL,
-- runs the one UPDATE and checks the stored result and that no other column changed. "Denied" is a refusal by a row rule or a guard, never the blanket "permission denied" of a missing grant.
begin;
select plan(59);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

select is(has_column_privilege('authenticated', 'public.lab_values', 'verification_status', 'UPDATE'), true, 'STORY-060 setup: clients may update lab_values.verification_status (column-list grant)');
-- ---------- cells 1 and 2: owner
select is(pg_temp.confirm_cell('a1', 'f1'), 'allowed', 'STORY-060 cell 1 Owner confirms the pending value of D_O_O (confirmed: status, verified_by, verified_at stored, nothing else changed)');
select is(pg_temp.confirm_cell('a1', 'd3'), 'allowed', 'STORY-060 cell 2 Owner confirms (P_X) the pending value of D_X_C (confirmed: status, verified_by, verified_at stored, nothing else changed)');
select is(pg_temp.confirm_cell('a1', 'd1'), 'allowed', 'STORY-060 cell 2 Owner confirms (P_M) the pending value of D_M_M (confirmed: status, verified_by, verified_at stored, nothing else changed)');
-- ---------- cells 3 and 4: caregiver
select is(pg_temp.confirm_cell('a2', 'f2'), 'allowed', 'STORY-060 cell 3 Caregiver confirms the pending value of D_C_C (confirmed: status, verified_by, verified_at stored, nothing else changed)');
select is(pg_temp.confirm_cell('a2', 'd4'), 'allowed', 'STORY-060 cell 4 Caregiver confirms (P_X) the pending value of D_X_O (confirmed: status, verified_by, verified_at stored, nothing else changed)');
select is(pg_temp.confirm_cell('a2', 'd1'), 'allowed', 'STORY-060 cell 4 Caregiver confirms (P_M) the pending value of D_M_M (confirmed: status, verified_by, verified_at stored, nothing else changed)');
-- ---------- cell 5: member, own profile, whoever uploaded; cell 6: other profiles
select is(pg_temp.confirm_cell('a3', 'd1'), 'allowed', 'STORY-060 cell 5 Member confirms (own profile, own upload) the pending value of D_M_M (confirmed: status, verified_by, verified_at stored, nothing else changed)');
select is(pg_temp.confirm_cell('a3', 'd2'), 'allowed', 'STORY-060 cell 5 Member confirms (own profile, uploaded by C) the pending value of D_M_C (confirmed: status, verified_by, verified_at stored, nothing else changed)');
select is(pg_temp.confirm_cell('a3', 'd3'), 'denied', 'STORY-060 cell 6 Member confirms (P_X) the pending value of D_X_C (denied: value unchanged)');
select is(pg_temp.confirm_cell('a3', 'd4'), 'denied', 'STORY-060 cell 6 Member confirms (P_X) the pending value of D_X_O (denied: value unchanged)');
select is(pg_temp.confirm_cell('a3', 'f2'), 'denied', 'STORY-060 cell 6 Member confirms (P_C''s) the pending value of D_C_C (denied: value unchanged)');
select is(pg_temp.confirm_cell('a3', 'd5'), 'denied', 'STORY-060 cell 6 Member confirms (P_V''s) the pending value of D_V_C (denied: value unchanged)');
-- ---------- cells 7 and 8: viewer
select is(pg_temp.confirm_cell('a4', 'd5'), 'denied', 'STORY-060 cell 7 Viewer confirms (own profile) the pending value of D_V_C (denied: value unchanged)');
select is(pg_temp.confirm_cell('a4', 'd3'), 'denied', 'STORY-060 cell 8 Viewer confirms (P_X) the pending value of D_X_C (denied: value unchanged)');
select is(pg_temp.confirm_cell('a4', 'd1'), 'denied', 'STORY-060 cell 8 Viewer confirms (P_M) the pending value of D_M_M (denied: value unchanged)');
-- ---------- cell 17: D_2's value, every role of G1 (the owner of G2 may, as a control)
select is(pg_temp.confirm_cell('a1', 'd6'), 'denied', 'STORY-060 cell 17 Owner confirms (group G2) the pending value of D_2 (denied: value unchanged)');
select is(pg_temp.confirm_cell('a2', 'd6'), 'denied', 'STORY-060 cell 17 Caregiver confirms (group G2) the pending value of D_2 (denied: value unchanged)');
select is(pg_temp.confirm_cell('a3', 'd6'), 'denied', 'STORY-060 cell 17 Member confirms (group G2) the pending value of D_2 (denied: value unchanged)');
select is(pg_temp.confirm_cell('a4', 'd6'), 'denied', 'STORY-060 cell 17 Viewer confirms (group G2) the pending value of D_2 (denied: value unchanged)');
select is(pg_temp.confirm_cell('a5', 'd6'), 'allowed', 'STORY-060 cell 17 control: the owner of G2 confirms the pending value of D_2 (confirmed: status, verified_by, verified_at stored, nothing else changed)');
-- ---------- cell 17 also for a value edit and a reject of D_2's value
select is(pg_temp.confirm_cell('a1', 'd6', 'rejected'), 'denied', 'STORY-060 cell 17 Owner rejects the pending value of D_2 (denied: value unchanged)');
select is(pg_temp.edit_val_cell('a1', 'd6'), 'denied', 'STORY-060 cell 17 Owner edits the value fields of D_2''s value (denied: value unchanged)');
select is(pg_temp.confirm_cell('a2', 'd6', 'rejected'), 'denied', 'STORY-060 cell 17 Caregiver rejects the pending value of D_2 (denied: value unchanged)');
select is(pg_temp.edit_val_cell('a2', 'd6'), 'denied', 'STORY-060 cell 17 Caregiver edits the value fields of D_2''s value (denied: value unchanged)');
select is(pg_temp.confirm_cell('a3', 'd6', 'rejected'), 'denied', 'STORY-060 cell 17 Member rejects the pending value of D_2 (denied: value unchanged)');
select is(pg_temp.edit_val_cell('a3', 'd6'), 'denied', 'STORY-060 cell 17 Member edits the value fields of D_2''s value (denied: value unchanged)');
select is(pg_temp.confirm_cell('a4', 'd6', 'rejected'), 'denied', 'STORY-060 cell 17 Viewer rejects the pending value of D_2 (denied: value unchanged)');
select is(pg_temp.edit_val_cell('a4', 'd6'), 'denied', 'STORY-060 cell 17 Viewer edits the value fields of D_2''s value (denied: value unchanged)');
-- ---------- cell 19: nobody deletes a document or a value (only the purge job, the service role, does); rows still there
select set_config('s5a10.docs', (select count(*) from public.documents)::text, true), set_config('s5a10.vals', (select count(*) from public.lab_values)::text, true);
select is(pg_temp.upd_msg('a1', format('delete from public.documents where id = %L', pg_temp.id('f1'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Owner cannot DELETE from documents (own profile): 42501 or no row');
select is(pg_temp.upd_msg('a1', format('delete from public.documents where id = %L', pg_temp.id('d3'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Owner cannot DELETE from documents (another person''s profile): 42501 or no row');
select is(pg_temp.upd_msg('a1', format('delete from public.lab_values where document_id = %L', pg_temp.id('f1'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Owner cannot DELETE from lab_values (own profile): 42501 or no row');
select is(pg_temp.upd_msg('a1', format('delete from public.lab_values where document_id = %L', pg_temp.id('d3'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Owner cannot DELETE from lab_values (another person''s profile): 42501 or no row');
select is(pg_temp.upd_msg('a2', format('delete from public.documents where id = %L', pg_temp.id('f2'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Caregiver cannot DELETE from documents (own profile): 42501 or no row');
select is(pg_temp.upd_msg('a2', format('delete from public.documents where id = %L', pg_temp.id('d3'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Caregiver cannot DELETE from documents (another person''s profile): 42501 or no row');
select is(pg_temp.upd_msg('a2', format('delete from public.lab_values where document_id = %L', pg_temp.id('f2'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Caregiver cannot DELETE from lab_values (own profile): 42501 or no row');
select is(pg_temp.upd_msg('a2', format('delete from public.lab_values where document_id = %L', pg_temp.id('d3'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Caregiver cannot DELETE from lab_values (another person''s profile): 42501 or no row');
select is(pg_temp.upd_msg('a3', format('delete from public.documents where id = %L', pg_temp.id('d1'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Member cannot DELETE from documents (own profile): 42501 or no row');
select is(pg_temp.upd_msg('a3', format('delete from public.documents where id = %L', pg_temp.id('d3'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Member cannot DELETE from documents (another person''s profile): 42501 or no row');
select is(pg_temp.upd_msg('a3', format('delete from public.lab_values where document_id = %L', pg_temp.id('d1'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Member cannot DELETE from lab_values (own profile): 42501 or no row');
select is(pg_temp.upd_msg('a3', format('delete from public.lab_values where document_id = %L', pg_temp.id('d3'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Member cannot DELETE from lab_values (another person''s profile): 42501 or no row');
select is(pg_temp.upd_msg('a4', format('delete from public.documents where id = %L', pg_temp.id('d5'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Viewer cannot DELETE from documents (own profile): 42501 or no row');
select is(pg_temp.upd_msg('a4', format('delete from public.documents where id = %L', pg_temp.id('d3'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Viewer cannot DELETE from documents (another person''s profile): 42501 or no row');
select is(pg_temp.upd_msg('a4', format('delete from public.lab_values where document_id = %L', pg_temp.id('d5'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Viewer cannot DELETE from lab_values (own profile): 42501 or no row');
select is(pg_temp.upd_msg('a4', format('delete from public.lab_values where document_id = %L', pg_temp.id('d3'))) ~ '^(42501|rows:0)', true, 'STORY-060 cell 19 Viewer cannot DELETE from lab_values (another person''s profile): 42501 or no row');
select is((select count(*) from public.documents)::text || '/' || (select count(*) from public.lab_values)::text, current_setting('s5a10.docs') || '/' || current_setting('s5a10.vals'), 'STORY-060 cell 19 all documents and values are still there');
select is((select count(*)::int from (select 1 from information_schema.role_table_grants where grantee in ('authenticated', 'anon') and table_schema = 'public' and table_name in ('documents', 'lab_values') and privilege_type in ('DELETE', 'TRUNCATE')) g), 0, 'STORY-060 cell 19 clients hold no DELETE or TRUNCATE privilege on either table (the edit migration must not grant one)');
-- ---------- cell 21: who confirmed, and when (set by the database, whatever the client does)
select pg_temp.reset_rl(); select pg_temp.seed_val('d3'); select pg_temp.seed_val('d4'); select pg_temp.seed_val('d1'); select pg_temp.seed_val('f2');
select is(pg_temp.as_upd('a1', $$update public.lab_values set verification_status = 'confirmed' where document_id = '00000000-0000-0000-0000-0000000000d3'$$), 'rows:1', 'STORY-060 cell 21 setup: the owner confirms the value of D_X_C');
select is((select verified_by from public.lab_values where id = pg_temp.vid('d3'))::text, '00000000-0000-0000-0000-0000000000a1', 'STORY-060 cell 21 verified_by is the account that confirmed (the owner)');
select is((select verified_at = now() from public.lab_values where id = pg_temp.vid('d3'))::text, 'true', 'STORY-060 cell 21 verified_at is the time of the statement (now() of the transaction), not null and not a client value');
select is(pg_temp.as_upd('a2', $$update public.lab_values set verification_status = 'confirmed' where document_id = '00000000-0000-0000-0000-0000000000d4'$$), 'rows:1', 'STORY-060 cell 21 setup: the caregiver confirms the value of D_X_O');
select is((select verified_by from public.lab_values where id = pg_temp.vid('d4'))::text, '00000000-0000-0000-0000-0000000000a2', 'STORY-060 cell 21 verified_by is the caregiver, not the uploader or the owner');
select is(pg_temp.as_upd('a3', $$update public.lab_values set verification_status = 'rejected' where document_id = '00000000-0000-0000-0000-0000000000d1'$$), 'rows:1', 'STORY-060 cell 21 setup: the member rejects the value of D_M_M');
select is((select verified_by::text || '|' || (verified_at = now())::text from public.lab_values where id = pg_temp.vid('d1')), '00000000-0000-0000-0000-0000000000a3|true', 'STORY-060 cell 21 a reject stores the same two columns');
-- a client cannot name verified_by or verified_at (no column grant): 42501 and the row is unchanged, with or without a status change
select pg_temp.seed_val('f2');
select is(pg_temp.try_upd('a2', 'lab_values', pg_temp.vid('f2'), $$verification_status = 'confirmed', verified_by = '00000000-0000-0000-0000-0000000000a1'$$), 'odd:42501|permission denied for table lab_values:unchanged=true', 'STORY-060 cell 21 a confirm that names verified_by is refused with a privilege error and nothing changes');
select is(pg_temp.upd_msg('a2', format($$update public.lab_values set verified_by = '00000000-0000-0000-0000-0000000000a1' where id = %L$$, pg_temp.vid('f2'))) like '42501|%', true, 'STORY-060 cell 21 an UPDATE of verified_by alone is refused (42501)');
select pg_temp.seed_val('f2');
select is(pg_temp.try_upd('a2', 'lab_values', pg_temp.vid('f2'), $$verification_status = 'confirmed', verified_at = now() - interval '10 years'$$), 'odd:42501|permission denied for table lab_values:unchanged=true', 'STORY-060 cell 21 a confirm that names verified_at is refused with a privilege error and nothing changes');
select is(pg_temp.upd_msg('a2', format($$update public.lab_values set verified_at = now() - interval '10 years' where id = %L$$, pg_temp.vid('f2'))) like '42501|%', true, 'STORY-060 cell 21 an UPDATE of verified_at alone is refused (42501)');
select pg_temp.seed_val('f2');
select is((select count(*)::int from public.lab_values where id = pg_temp.vid('f2') and verified_by is null and verified_at is null and verification_status = 'pending'), 1, 'STORY-060 cell 21 the refused attempts left the value pending with no verifier');

select * from finish();
rollback;
