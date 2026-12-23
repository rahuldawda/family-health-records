-- S5-A10 security review F1-F4 (backend-engineer; not one of the qa-lead's files). STORY-059 (edit), STORY-060 and STORY-014 (confirm).
-- F4: the guards refuse on their own: with a wide-open UPDATE policy added to both tables (as a future migration might by mistake) every role matrix denial still holds.
-- F1-F3: value bound, control and bidirectional text, nulls. Synthetic data only.
begin;
select plan(28);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql
create function pg_temp.run(p_account text, q text) returns text language plpgsql as $f$ begin perform pg_temp.reset_rl(); return pg_temp.upd_msg(p_account, q); end $f$;
create function pg_temp.review(p_set text, p_doc text default 'd3', p_account text default 'a1') returns text language sql as
$f$ select pg_temp.run(p_account, format('update public.lab_values set %s where id = %L', p_set, pg_temp.vid(p_doc))) $f$;
create function pg_temp.edit(p_set text, p_doc text default 'd3', p_account text default 'a1') returns text language sql as
$f$ select pg_temp.run(p_account, format('update public.documents set %s where id = %L', p_set, pg_temp.id(p_doc))) $f$;
create function pg_temp.denied(r text) returns boolean language sql as $f$ select r in ('rows:0', '42501|not_allowed') $f$;
-- ADR-012: the value in this block is charted, so an accepted change goes through correct_reading; p_set holds the one column under test
create function pg_temp.correct(p_norm text default 'v.value_normalised', p_value text default 'v.value_original', p_unit text default 'v.unit_original', p_marker text default 'v.marker_code') returns text language sql as
$f$ select pg_temp.run('a1', format('select public.correct_reading(v.id, v.version, %s, %s, %s, v.unit_normalised, %s, %L, null) from public.lab_values v where v.id = %L', p_value, p_unit, p_norm, p_marker, 'read_wrong', pg_temp.vid('d3'))) $f$;

-- ---------- F4: wide-open policies
create policy probe_open_lv on public.lab_values for update to authenticated using (true) with check (true);
create policy probe_open_doc on public.documents for update to authenticated using (true) with check (true);
select pg_temp.seed_val('d3', 'pending'); select pg_temp.seed_doc('d3');
select is(pg_temp.denied(pg_temp.review($$verification_status = 'confirmed'$$, 'd3', 'a4')), true, 'STORY-060 F4 a viewer cannot confirm P_X''s value even with an open policy');
select is(pg_temp.denied(pg_temp.review($$verification_status = 'confirmed'$$, 'd3', 'a3')), true, 'STORY-060 F4 a member cannot confirm another profile''s value even with an open policy');
select is(pg_temp.denied(pg_temp.review($$verification_status = 'confirmed'$$, 'd3', 'a5')), true, 'STORY-060 F4 another group''s owner cannot confirm even with an open policy');
select is(pg_temp.denied(pg_temp.edit($$doc_type = 'bill'$$, 'd3', 'a4')), true, 'STORY-059 F4 a viewer cannot edit a document even with an open policy');
select is(pg_temp.denied(pg_temp.edit($$doc_type = 'bill'$$, 'd3', 'a3')), true, 'STORY-059 F4 a member cannot edit another profile''s document even with an open policy');
select is(pg_temp.denied(pg_temp.edit($$doc_type = 'bill'$$, 'd3', 'a5')), true, 'STORY-059 F4 another group''s owner cannot edit even with an open policy');
select is(pg_temp.denied(pg_temp.run('a3', format('update public.documents set deleted_at = now() where id = %L', pg_temp.id('d3')))), true, 'STORY-060 F4 a member cannot trash another profile''s document even with an open policy');
select is((select verification_status || ':' || doc_type from public.lab_values v join public.documents d on d.id = v.document_id where v.id = pg_temp.vid('d3')), 'pending:other', 'STORY-059 F4 nothing changed');
select is((select count(*)::int from public.activity_log), 0, 'STORY-070 F4 and no entry was written');
select is(pg_temp.review($$verification_status = 'confirmed'$$, 'd3', 'a1'), 'rows:1', 'STORY-060 F4 control: the owner still confirms');
drop policy probe_open_lv on public.lab_values; drop policy probe_open_doc on public.documents;

-- ---------- F1: value_normalised bound (a data-sanity bound, not a clinical range)
select pg_temp.seed_val('d3', 'confirmed');
select is(pg_temp.review($$value_normalised = 1e400$$), 'P0001|invalid_value', 'STORY-014 F1 1e400 is refused');
select is(pg_temp.review($$value_normalised = 1e15$$), 'P0001|invalid_value', 'STORY-014 F1 1e15 is refused');
select is(pg_temp.review($$value_normalised = -1e15$$), 'P0001|invalid_value', 'STORY-014 F1 -1e15 is refused');
select is(pg_temp.correct('999999999999999'), 'rows:1', 'STORY-014 F1 just below 1e15 is allowed');
select is(pg_temp.review($$value_normalised = 0.1234567$$), 'P0001|invalid_value', 'STORY-014 F1 seven decimals are refused');
select is(pg_temp.correct('0.123456'), 'rows:1', 'STORY-014 F1 six decimals are allowed');
select is(pg_temp.correct('0'), 'rows:1', 'STORY-014 F1 zero is allowed');
select is(pg_temp.review($$value_normalised = 'NaN'$$), 'P0001|invalid_value', 'STORY-014 F1 NaN is refused');
select is(pg_temp.correct('null'), 'rows:1', 'STORY-014 F1 clearing the number is allowed');

-- ---------- F2: control and bidirectional characters in the value text columns
select is(pg_temp.review(format('value_original = %L', 'CANARY-' || chr(8238))), 'P0001|invalid_value', 'STORY-014 F2 value_original with U+202E is refused with the fixed word');
select is(pg_temp.review(format('unit_original = %L', 'mg' || chr(10))), 'P0001|invalid_value', 'STORY-014 F2 unit_original with a newline is refused');
select is(pg_temp.review(format('unit_normalised = %L', 'mg' || chr(8296))), 'P0001|invalid_value', 'STORY-014 F2 unit_normalised with U+2068 is refused');
select is(pg_temp.review(format('marker_code = %L', 'CHOL' || chr(133))), 'P0001|invalid_value', 'STORY-014 F2 marker_code with a C1 control is refused');
select is(pg_temp.correct(p_value => $$'5.2'$$, p_unit => $$'mmol/L'$$, p_marker => $$'CHOL'$$), 'rows:1', 'STORY-014 F2 plain text is allowed');

-- ---------- F3: nulls get a fixed word, not the NOT NULL error
select is(pg_temp.edit($$doc_type = null$$), 'P0001|invalid_doc_type', 'STORY-008 F3 a null document type is refused with the fixed word');
select is(pg_temp.review($$verification_status = null$$), '42501|invalid_transition', 'STORY-014 F3 a null status is refused with the fixed word');
select is(pg_temp.review($$verification_status = null, value_original = 'CANARY-VAL'$$), '42501|invalid_transition', 'STORY-014 F3 a null status with a value change too');
select is((select verification_status from public.lab_values where id = pg_temp.vid('d3')), 'confirmed', 'STORY-014 F3 nothing changed');

select * from finish();
rollback;
