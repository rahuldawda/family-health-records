-- STORY-008 AC5 (slice 5, PR S5-A10): a member updating documents.doc_type (the story's "type") on another person's document is rejected; on their own profile's document it succeeds;
-- a viewer is rejected on all; owner and caregiver succeed on any. A value outside the nine types is never stored: the edit guard refuses it with the fixed word `invalid_doc_type`
-- (docs/security/S5-A10-plan.md 2.4) and the table check stays behind it. Each cell helper starts from a known state with owner SQL, runs ONE signed-in UPDATE of doc_type, checks the
-- stored type and that no other column changed, and puts the row back.
begin;
select plan(31);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

select is(pg_temp.type_cell('a3', 'd3'), 'denied', 'STORY-008 AC5 Member changes the type on D_X_C (P_X): denied, row unchanged');
select is(pg_temp.type_cell('a3', 'd4'), 'denied', 'STORY-008 AC5 Member changes the type on D_X_O (P_X): denied, row unchanged');
select is(pg_temp.type_cell('a3', 'f2'), 'denied', 'STORY-008 AC5 Member changes the type on D_C_C (P_C): denied, row unchanged');
select is(pg_temp.type_cell('a3', 'f1'), 'denied', 'STORY-008 AC5 Member changes the type on D_O_O (P_O): denied, row unchanged');
select is(pg_temp.type_cell('a3', 'd5'), 'denied', 'STORY-008 AC5 Member changes the type on D_V_C (P_V): denied, row unchanged');
select is(pg_temp.type_cell('a3', 'd1'), 'allowed', 'STORY-008 AC5 Member changes the type on D_M_M (P_M): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a3', 'd2'), 'allowed', 'STORY-008 AC5 Member changes the type on D_M_C (P_M, uploaded by C): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a4', 'd5'), 'denied', 'STORY-008 AC5 Viewer changes the type on D_V_C (P_V): denied, row unchanged');
select is(pg_temp.type_cell('a4', 'd1'), 'denied', 'STORY-008 AC5 Viewer changes the type on D_M_M (P_M): denied, row unchanged');
select is(pg_temp.type_cell('a4', 'd3'), 'denied', 'STORY-008 AC5 Viewer changes the type on D_X_C (P_X): denied, row unchanged');
select is(pg_temp.type_cell('a1', 'd1'), 'allowed', 'STORY-008 AC5 Owner changes the type on D_M_M (P_M): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a1', 'd3'), 'allowed', 'STORY-008 AC5 Owner changes the type on D_X_C (P_X): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a1', 'd5'), 'allowed', 'STORY-008 AC5 Owner changes the type on D_V_C (P_V): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a1', 'f1'), 'allowed', 'STORY-008 AC5 Owner changes the type on D_O_O (P_O): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a1', 'f2'), 'allowed', 'STORY-008 AC5 Owner changes the type on D_C_C (P_C): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a2', 'd1'), 'allowed', 'STORY-008 AC5 Caregiver changes the type on D_M_M (P_M): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a2', 'd3'), 'allowed', 'STORY-008 AC5 Caregiver changes the type on D_X_C (P_X): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a2', 'd5'), 'allowed', 'STORY-008 AC5 Caregiver changes the type on D_V_C (P_V): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a2', 'f2'), 'allowed', 'STORY-008 AC5 Caregiver changes the type on D_C_C (P_C): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a2', 'f1'), 'allowed', 'STORY-008 AC5 Caregiver changes the type on D_O_O (P_O): allowed, stored, nothing else changed');
select is(pg_temp.type_cell('a1', 'd6'), 'denied', 'STORY-008 AC5 Owner changes the type on D_2 (G2): denied, row unchanged');
select is(pg_temp.type_cell('a4', 'd6'), 'denied', 'STORY-008 AC5 Viewer changes the type on D_2 (G2): denied, row unchanged');
select is(pg_temp.type_cell('a5', 'd6'), 'allowed', 'STORY-008 AC5 Owner of G2 changes the type on D_2 (G2): allowed, stored, nothing else changed');
select is(has_column_privilege('authenticated', 'public.documents', 'doc_type', 'UPDATE'), true, 'STORY-008 AC5 setup: clients may update documents.doc_type');
select pg_temp.seed_doc('d1'); select pg_temp.reset_rl();
create function pg_temp.first_check(p_type text) returns text language plpgsql as $f$
begin perform pg_temp.unmark('d1'); return pg_temp.try_upd('a1', 'documents', pg_temp.id('d1'), format('doc_type = %L', p_type)); end $f$;
select is((select string_agg(pg_temp.first_check(t), ',' order by o) from unnest(array['lab_report','prescription','imaging_report','discharge_summary','consultation_note','vaccination','bill','insurance_policy','other']) with ordinality as x(t, o)), 'allowed,allowed,allowed,allowed,allowed,allowed,allowed,allowed,allowed', 'STORY-008 AC5 the owner can set each of the nine types in turn; each change is stored');
select is((select doc_type from public.documents where id = pg_temp.id('d1')), 'other', 'STORY-008 AC5 and the last one stored is the last one sent');
select pg_temp.reset_rl();
select is(pg_temp.upd_msg('a1', $$update public.documents set doc_type = 'passport' where id = '00000000-0000-0000-0000-0000000000d1'$$), 'P0001|invalid_doc_type', 'STORY-008 AC5 a value outside the nine types is refused by the edit guard with the fixed word and no value in the message');
select is((select doc_type from public.documents where id = pg_temp.id('d1')), 'other', 'STORY-008 AC5 and nothing is stored');
select is(pg_temp.state($$update public.documents set doc_type = 'passport' where id = '00000000-0000-0000-0000-0000000000d1'$$), '23514', 'STORY-008 AC5 the table check stays as the backstop: the same UPDATE by the table owner (no guard runs) fails the check');
select is(pg_temp.upd_msg('a1', $$update public.documents set doc_type = null where id = '00000000-0000-0000-0000-0000000000d1'$$) ~ '^(P0001\|invalid_doc_type|23502)', true, 'STORY-008 AC5 a null type is refused too (the guard word or the not-null column), not stored');
select is((select doc_type from public.documents where id = pg_temp.id('d1')), 'other', 'STORY-008 AC5 and the type is still there');

select * from finish();
rollback;
