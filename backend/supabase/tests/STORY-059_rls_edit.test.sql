-- STORY-059 cells 9-17, 19 and 21, the edit cells, on `documents` (type, date, lab, doctor) and on `lab_values` (value fields) (slice 5, PR S5-A10; edit and confirm in the database).
-- Contract: docs/testing/s5/S5-A10.md and docs/security/S5-A10-plan.md. The upload cells 1-8, 18 and 20 are in the protected STORY-059_rls_upload_edit.test.sql.
-- Every cell is tested in both directions: an allowed edit succeeds, changes the stored value and nothing else; a denied edit raises 42501 or changes 0 rows and leaves the row byte-for-byte unchanged.
-- The helpers (fixtures/edit_confirm.psql) start every cell from a known state with owner SQL, and put the row back. Both kinds of "other" profile are covered:
-- P_X (managed, no account: d3, d4) and a profile with its own account (P_M: d1, d2; P_C: f2; P_O: f1). Uses the shared fixtures, adds none.
begin;
select plan(59);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

select is(has_column_privilege('authenticated', 'public.documents', 'doc_type', 'UPDATE'), true, 'STORY-059 setup: clients may update documents.doc_type (column-list grant)');
select is(has_column_privilege('authenticated', 'public.documents', 'doc_date', 'UPDATE'), true, 'STORY-059 setup: clients may update documents.doc_date (column-list grant)');
select is(has_column_privilege('authenticated', 'public.documents', 'lab_or_hospital', 'UPDATE'), true, 'STORY-059 setup: clients may update documents.lab_or_hospital (column-list grant)');
select is(has_column_privilege('authenticated', 'public.documents', 'doctor', 'UPDATE'), true, 'STORY-059 setup: clients may update documents.doctor (column-list grant)');
select is(has_column_privilege('authenticated', 'public.lab_values', 'value_original', 'UPDATE'), true, 'STORY-059 setup: clients may update lab_values.value_original (column-list grant)');
select is(has_column_privilege('authenticated', 'public.lab_values', 'unit_original', 'UPDATE'), true, 'STORY-059 setup: clients may update lab_values.unit_original (column-list grant)');
select is(has_column_privilege('authenticated', 'public.lab_values', 'value_normalised', 'UPDATE'), true, 'STORY-059 setup: clients may update lab_values.value_normalised (column-list grant)');
select is(has_column_privilege('authenticated', 'public.lab_values', 'unit_normalised', 'UPDATE'), true, 'STORY-059 setup: clients may update lab_values.unit_normalised (column-list grant)');
select is(has_column_privilege('authenticated', 'public.lab_values', 'marker_code', 'UPDATE'), true, 'STORY-059 setup: clients may update lab_values.marker_code (column-list grant)');
select is(has_column_privilege('authenticated', 'public.lab_values', 'verification_status', 'UPDATE'), true, 'STORY-059 setup: clients may update lab_values.verification_status (column-list grant)');

-- ---------- cell 9: O edits own (P_O)
select is(pg_temp.edit_doc_cell('a1', 'f1'), 'allowed', 'STORY-059 cell 9 Owner edits own profile P_O: the type, date, lab and doctor of D_O_O (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_val_cell('a1', 'f1'), 'allowed', 'STORY-059 cell 9 Owner edits own profile P_O: the value fields of the value of D_O_O (allowed: stored, other columns unchanged)');
-- ---------- cell 10: O edits other profiles: P_X (managed, no account) and P_M (own account)
select is(pg_temp.edit_doc_cell('a1', 'd3'), 'allowed', 'STORY-059 cell 10 Owner edits D_X_C on P_X: the type, date, lab and doctor of D_X_C (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_val_cell('a1', 'd3'), 'allowed', 'STORY-059 cell 10 Owner edits D_X_C on P_X: the value fields of the value of D_X_C (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_doc_cell('a1', 'd1'), 'allowed', 'STORY-059 cell 10 Owner edits D_M_M on P_M: the type, date, lab and doctor of D_M_M (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_val_cell('a1', 'd1'), 'allowed', 'STORY-059 cell 10 Owner edits D_M_M on P_M: the value fields of the value of D_M_M (allowed: stored, other columns unchanged)');
-- ---------- cell 11: C edits own (P_C)
select is(pg_temp.edit_doc_cell('a2', 'f2'), 'allowed', 'STORY-059 cell 11 Caregiver edits own profile P_C: the type, date, lab and doctor of D_C_C (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_val_cell('a2', 'f2'), 'allowed', 'STORY-059 cell 11 Caregiver edits own profile P_C: the value fields of the value of D_C_C (allowed: stored, other columns unchanged)');
-- ---------- cell 12: C edits other profiles
select is(pg_temp.edit_doc_cell('a2', 'd4'), 'allowed', 'STORY-059 cell 12 Caregiver edits D_X_O on P_X: the type, date, lab and doctor of D_X_O (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_val_cell('a2', 'd4'), 'allowed', 'STORY-059 cell 12 Caregiver edits D_X_O on P_X: the value fields of the value of D_X_O (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_doc_cell('a2', 'd1'), 'allowed', 'STORY-059 cell 12 Caregiver edits D_M_M on P_M: the type, date, lab and doctor of D_M_M (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_val_cell('a2', 'd1'), 'allowed', 'STORY-059 cell 12 Caregiver edits D_M_M on P_M: the value fields of the value of D_M_M (allowed: stored, other columns unchanged)');
-- ---------- cells 13 and 14: M edits the own profile, whoever uploaded
select is(pg_temp.edit_doc_cell('a3', 'd1'), 'allowed', 'STORY-059 cell 13 Member edits D_M_M (own profile, own upload): the type, date, lab and doctor of D_M_M (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_val_cell('a3', 'd1'), 'allowed', 'STORY-059 cell 13 Member edits D_M_M (own profile, own upload): the value fields of the value of D_M_M (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_doc_cell('a3', 'd2'), 'allowed', 'STORY-059 cell 14 Member edits D_M_C (own profile, uploaded by C): the type, date, lab and doctor of D_M_C (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_val_cell('a3', 'd2'), 'allowed', 'STORY-059 cell 14 Member edits D_M_C (own profile, uploaded by C): the value fields of the value of D_M_C (allowed: stored, other columns unchanged)');
-- ---------- cell 15: M edits another profile
select is(pg_temp.edit_doc_cell('a3', 'd3'), 'denied', 'STORY-059 cell 15 Member on D_X_C (P_X): the type, date, lab and doctor of D_X_C (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a3', 'd3'), 'denied', 'STORY-059 cell 15 Member on D_X_C (P_X): the value fields of the value of D_X_C (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a3', 'd4'), 'denied', 'STORY-059 cell 15 Member on D_X_O (P_X): the type, date, lab and doctor of D_X_O (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a3', 'd4'), 'denied', 'STORY-059 cell 15 Member on D_X_O (P_X): the value fields of the value of D_X_O (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a3', 'f2'), 'denied', 'STORY-059 cell 15 Member on P_C''s document D_C_C: the type, date, lab and doctor of D_C_C (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a3', 'f2'), 'denied', 'STORY-059 cell 15 Member on P_C''s document D_C_C: the value fields of the value of D_C_C (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a3', 'f1'), 'denied', 'STORY-059 cell 15 Member on P_O''s document D_O_O: the type, date, lab and doctor of D_O_O (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a3', 'f1'), 'denied', 'STORY-059 cell 15 Member on P_O''s document D_O_O: the value fields of the value of D_O_O (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a3', 'd5'), 'denied', 'STORY-059 cell 15 Member on P_V''s document D_V_C: the type, date, lab and doctor of D_V_C (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a3', 'd5'), 'denied', 'STORY-059 cell 15 Member on P_V''s document D_V_C: the value fields of the value of D_V_C (denied: row unchanged)');
-- ---------- cells 16 and 17: V edits
select is(pg_temp.edit_doc_cell('a4', 'd5'), 'denied', 'STORY-059 cell 16 Viewer on D_V_C (own profile P_V): the type, date, lab and doctor of D_V_C (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a4', 'd5'), 'denied', 'STORY-059 cell 16 Viewer on D_V_C (own profile P_V): the value fields of the value of D_V_C (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a4', 'd3'), 'denied', 'STORY-059 cell 17 Viewer on D_X_C: the type, date, lab and doctor of D_X_C (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a4', 'd3'), 'denied', 'STORY-059 cell 17 Viewer on D_X_C: the value fields of the value of D_X_C (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a4', 'd1'), 'denied', 'STORY-059 cell 17 Viewer on D_M_M: the type, date, lab and doctor of D_M_M (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a4', 'd1'), 'denied', 'STORY-059 cell 17 Viewer on D_M_M: the value fields of the value of D_M_M (denied: row unchanged)');
-- ---------- cell 19: nobody in G1 edits G2's D_2 (and G2's own owner can: the denial is the group, not the column)
select is(pg_temp.edit_doc_cell('a1', 'd6'), 'denied', 'STORY-059 cell 19 O on D_2 (group G2): the type, date, lab and doctor of D_2 (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a1', 'd6'), 'denied', 'STORY-059 cell 19 O on D_2 (group G2): the value fields of the value of D_2 (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a2', 'd6'), 'denied', 'STORY-059 cell 19 C on D_2 (group G2): the type, date, lab and doctor of D_2 (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a2', 'd6'), 'denied', 'STORY-059 cell 19 C on D_2 (group G2): the value fields of the value of D_2 (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a3', 'd6'), 'denied', 'STORY-059 cell 19 M on D_2 (group G2): the type, date, lab and doctor of D_2 (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a3', 'd6'), 'denied', 'STORY-059 cell 19 M on D_2 (group G2): the value fields of the value of D_2 (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a4', 'd6'), 'denied', 'STORY-059 cell 19 V on D_2 (group G2): the type, date, lab and doctor of D_2 (denied: row unchanged)');
select is(pg_temp.edit_val_cell('a4', 'd6'), 'denied', 'STORY-059 cell 19 V on D_2 (group G2): the value fields of the value of D_2 (denied: row unchanged)');
select is(pg_temp.edit_doc_cell('a5', 'd6'), 'allowed', 'STORY-059 cell 19 control: the owner of G2 edits D_2 (so the denials above are the group wall): the type, date, lab and doctor of D_2 (allowed: stored, other columns unchanged)');
select is(pg_temp.edit_val_cell('a5', 'd6'), 'allowed', 'STORY-059 cell 19 control: the owner of G2 edits D_2 (so the denials above are the group wall): the value fields of the value of D_2 (allowed: stored, other columns unchanged)');
-- ---------- cell 21: a role change takes effect at the next statement of the same sign-in
select is(pg_temp.edit_doc_cell('a2', 'd4'), 'allowed', 'STORY-059 cell 21 setup (doc): the caregiver may edit D_X_O');
select pg_temp.set_role('a2', 'viewer');
select is(pg_temp.edit_doc_cell('a2', 'd4'), 'denied', 'STORY-059 cell 21 (doc): the same account, changed to viewer, is refused on the next statement');
select pg_temp.set_role('a2', 'caregiver');
select is(pg_temp.edit_val_cell('a2', 'd4'), 'allowed', 'STORY-059 cell 21 setup (val): the caregiver may edit D_X_O');
select pg_temp.set_role('a2', 'viewer');
select is(pg_temp.edit_val_cell('a2', 'd4'), 'denied', 'STORY-059 cell 21 (val): the same account, changed to viewer, is refused on the next statement');
select pg_temp.set_role('a2', 'caregiver');
-- ---------- no sign-in at all: the anonymous role has no UPDATE
select is(pg_temp.anon_state($$update public.documents set doc_type = 'bill' where id = '00000000-0000-0000-0000-0000000000d1'$$), '42501', 'STORY-059 cells 9-17 the anonymous role cannot edit a document');
select is(pg_temp.anon_state($$update public.lab_values set value_original = '1' where id = '00000000-0000-0000-0000-0000000000e1'$$), '42501', 'STORY-059 cells 9-17 the anonymous role cannot edit a value');
select is((pg_temp.docrow('d1')->>'doc_type') = 'other' and (pg_temp.docrow('d6')->>'doc_type') = 'other', true, 'STORY-059 cells 9-21 every cell put its row back: D_M_M and D_2 hold their fixture type');

select * from finish();
rollback;
