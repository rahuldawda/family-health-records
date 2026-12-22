-- STORY-014 AC6 (slice 5, PR S5-A10): a member updating verification_status on a value of another person's profile is rejected by RLS; on the own profile it succeeds;
-- a viewer is rejected on all; owner and caregiver succeed on any profile. Short on purpose: STORY-060_rls_confirm.test.sql holds the whole confirm matrix; this file exists so the story
-- id is traceable to the file the story names. Each helper puts a pending value in place with owner SQL, runs ONE signed-in UPDATE of verification_status, checks the stored result
-- (status, verified_by = the actor) and that no other column changed, and puts the value back. "Denied" is never the blanket "permission denied" of a missing grant.
begin;
select plan(32);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

select is(pg_temp.confirm_cell('a3', 'd3'), 'denied', 'STORY-014 AC6 Member confirms the pending value on D_X_C (P_X): denied, row unchanged');
select is(pg_temp.confirm_cell('a3', 'f2'), 'denied', 'STORY-014 AC6 Member confirms the pending value on D_C_C (P_C): denied, row unchanged');
select is(pg_temp.confirm_cell('a3', 'f1'), 'denied', 'STORY-014 AC6 Member confirms the pending value on D_O_O (P_O): denied, row unchanged');
select is(pg_temp.confirm_cell('a3', 'd4'), 'denied', 'STORY-014 AC6 Member confirms the pending value on D_X_O (P_X): denied, row unchanged');
select is(pg_temp.confirm_cell('a3', 'd5'), 'denied', 'STORY-014 AC6 Member confirms the pending value on D_V_C (P_V): denied, row unchanged');
select is(pg_temp.confirm_cell('a3', 'd1'), 'allowed', 'STORY-014 AC6 Member confirms the pending value on D_M_M (P_M): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a3', 'd2'), 'allowed', 'STORY-014 AC6 Member confirms the pending value on D_M_C (P_M, uploaded by C): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a4', 'd5'), 'denied', 'STORY-014 AC6 Viewer confirms the pending value on D_V_C (P_V): denied, row unchanged');
select is(pg_temp.confirm_cell('a4', 'd1'), 'denied', 'STORY-014 AC6 Viewer confirms the pending value on D_M_M (P_M): denied, row unchanged');
select is(pg_temp.confirm_cell('a4', 'd3'), 'denied', 'STORY-014 AC6 Viewer confirms the pending value on D_X_C (P_X): denied, row unchanged');
select is(pg_temp.confirm_cell('a4', 'f1'), 'denied', 'STORY-014 AC6 Viewer confirms the pending value on D_O_O (P_O): denied, row unchanged');
select is(pg_temp.confirm_cell('a1', 'd1'), 'allowed', 'STORY-014 AC6 Owner confirms the pending value on D_M_M (P_M): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a1', 'd3'), 'allowed', 'STORY-014 AC6 Owner confirms the pending value on D_X_C (P_X): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a1', 'd5'), 'allowed', 'STORY-014 AC6 Owner confirms the pending value on D_V_C (P_V): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a1', 'f2'), 'allowed', 'STORY-014 AC6 Owner confirms the pending value on D_C_C (P_C): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a1', 'f1'), 'allowed', 'STORY-014 AC6 Owner confirms the pending value on D_O_O (P_O): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a2', 'd1'), 'allowed', 'STORY-014 AC6 Caregiver confirms the pending value on D_M_M (P_M): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a2', 'd3'), 'allowed', 'STORY-014 AC6 Caregiver confirms the pending value on D_X_C (P_X): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a2', 'd5'), 'allowed', 'STORY-014 AC6 Caregiver confirms the pending value on D_V_C (P_V): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a2', 'f1'), 'allowed', 'STORY-014 AC6 Caregiver confirms the pending value on D_O_O (P_O): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a2', 'f2'), 'allowed', 'STORY-014 AC6 Caregiver confirms the pending value on D_C_C (P_C): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a1', 'd6'), 'denied', 'STORY-014 AC6 Owner confirms the pending value on D_2 (G2): denied, row unchanged');
select is(pg_temp.confirm_cell('a2', 'd6'), 'denied', 'STORY-014 AC6 Caregiver confirms the pending value on D_2 (G2): denied, row unchanged');
select is(pg_temp.confirm_cell('a3', 'd6'), 'denied', 'STORY-014 AC6 Member confirms the pending value on D_2 (G2): denied, row unchanged');
select is(pg_temp.confirm_cell('a4', 'd6'), 'denied', 'STORY-014 AC6 Viewer confirms the pending value on D_2 (G2): denied, row unchanged');
select is(pg_temp.confirm_cell('a5', 'd6'), 'allowed', 'STORY-014 AC6 Owner of G2 confirms the pending value on D_2 (G2): allowed, stored, nothing else changed');
select is(pg_temp.confirm_cell('a3', 'd3', 'rejected'), 'denied', 'STORY-014 AC6 Member rejecting a value on another person''s profile (P_X): denied, row unchanged');
select is(pg_temp.confirm_cell('a3', 'd1', 'rejected'), 'allowed', 'STORY-014 AC6 Member rejecting a value on the own profile: allowed, status rejected, verified_by is the member');
select is(pg_temp.confirm_cell('a4', 'd5', 'rejected'), 'denied', 'STORY-014 AC6 Viewer rejecting a value on the own profile: denied, row unchanged');
select is(pg_temp.confirm_cell('a1', 'd3', 'rejected'), 'allowed', 'STORY-014 AC6 Owner rejecting a value on P_X: allowed');
select is(pg_temp.confirm_cell('a2', 'd1', 'rejected'), 'allowed', 'STORY-014 AC6 Caregiver rejecting a value on P_M: allowed');
select is(has_column_privilege('authenticated', 'public.lab_values', 'verification_status', 'UPDATE'), true, 'STORY-014 AC6 setup: clients may update lab_values.verification_status');

select * from finish();
rollback;
