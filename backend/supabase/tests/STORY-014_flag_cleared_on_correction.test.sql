-- STORY-014 (clinical ruling, 23 Dec 2026): a correction of the NUMBER clears the printed flag; unit only, test only and a confirmation keep it; ranges are never touched.
-- The case numbers are those of the ruling. Synthetic data only; every change is made by the signed-in owner (a1) on the value of D_X_C.
begin;
select plan(25);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/edit_confirm.psql

-- the value as the pipeline left it: owner SQL, with no signed-in caller
create function pg_temp.seed(p_value text, p_flag text, p_low numeric, p_high numeric, p_norm numeric default null, p_unit text default 'mg/dL') returns void language plpgsql as $f$
begin
  perform pg_temp.own(); perform pg_temp.reset_rl();
  update public.lab_values set verification_status = 'auto_accepted', marker_code = 'CHOL', value_original = p_value, unit_original = p_unit,
    value_normalised = p_norm, unit_normalised = case when p_norm is null then null else 'mg/dL' end, ref_low = p_low, ref_high = p_high,
    ref_range_text = case when p_low is null and p_high is null then null else 'synthetic range' end, flag = p_flag, verified_by = null, verified_at = null
   where id = pg_temp.vid('d3');
end $f$;
-- one signed-in correction through correct_reading (ADR-012; OD-037), then 'result|flag|range|range text' as stored. p_over holds the fields the person changed; the rest is sent as it is.
create function pg_temp.change(p_over jsonb) returns text language plpgsql as $f$
declare r text; v public.lab_values%rowtype; n jsonb;
begin
  select * into v from public.lab_values where id = pg_temp.vid('d3');
  n := to_jsonb(v) || p_over;
  r := pg_temp.upd_msg('a1', format('select public.correct_reading(%L::uuid, %s, %L, %L, %L::numeric, %L, %L, %L, null)', v.id, v.version,
         n->>'value_original', n->>'unit_original', n->>'value_normalised', n->>'unit_normalised', n->>'marker_code', 'read_wrong'));
  return r || '|' || (select coalesce(flag, 'none') || '|' || coalesce(ref_low::text, '') || '-' || coalesce(ref_high::text, '') || '|' || coalesce(ref_range_text, '')
                        from public.lab_values where id = pg_temp.vid('d3'));
end $f$;

select pg_temp.seed('412', 'H', null, 200, 412);
select is(pg_temp.change('{"value_original": "142", "value_normalised": 142}'), 'rows:1|none|-200|synthetic range', 'STORY-014 case 1: a corrected number loses its letter flag, the range stays');
select pg_temp.seed('412', 'H', 40, 200, 412);
select is(pg_temp.change('{"value_original": "30", "value_normalised": 30}'), 'rows:1|none|40-200|synthetic range', 'STORY-014 case 2: a flag that came from * goes the same way');
select pg_temp.seed('412', 'H', null, null, 412);
select is(pg_temp.change('{"value_original": "142", "value_normalised": 142}'), 'rows:1|none|-|', 'STORY-014 case 3: with no range the flag goes too');
select pg_temp.seed('3.7', 'H', null, 4.1);
select is(pg_temp.change('{"unit_original": "mmol/L"}'), 'rows:1|H|-4.1|synthetic range', 'STORY-014 case 4a: the unit alone keeps flag and range');
select pg_temp.seed('3.7', 'H', null, 4.1, 3.7);
select is(pg_temp.change('{"unit_original": "mmol/L", "value_normalised": 143.08}'), 'rows:1|H|-4.1|synthetic range', 'STORY-014 case 4a: a normalised number that follows from the new unit keeps it too');
select pg_temp.seed('52', 'L', 40, 60, 52);
select is(pg_temp.change('{"marker_code": "HDL"}'), 'rows:1|L|40-60|synthetic range', 'STORY-014 case 5a: the test alone keeps flag and range');
select pg_temp.seed('142', 'H', null, 200, 142);
select is(pg_temp.upd_msg('a1', format($$update public.lab_values set verification_status = 'confirmed' where id = %L$$, pg_temp.vid('d3'))), 'rows:1', 'STORY-014 case 6 (setup) confirmed unchanged');
select is((select flag from public.lab_values where id = pg_temp.vid('d3')), 'H', 'STORY-014 case 6: a confirmation keeps the flag');
select pg_temp.seed('142', 'H', null, 200, 142);
select is(pg_temp.change('{"value_original": "142.0", "value_normalised": 142.0}'), 'rows:1|H|-200|synthetic range', 'STORY-014 142 to 142.0 is the same number');
select pg_temp.seed(' 142 ', 'H', null, 200, 142);
select is(pg_temp.change('{"value_original": "142"}'), 'rows:1|H|-200|synthetic range', 'STORY-014 surrounding spaces are not a change of number');
select pg_temp.seed('<5', 'L', 10, 20);
select is(pg_temp.change('{"value_original": "<6"}'), 'rows:1|none|10-20|synthetic range', 'STORY-014 a text that is not a plain number: any change counts');
select pg_temp.seed('1,50,000', 'H', null, 200);
select is(pg_temp.change('{"value_original": "150000"}'), 'rows:1|none|-200|synthetic range', 'STORY-014 digits with separators are not a plain number: the change counts');
select pg_temp.seed('412', 'H', null, 200, 412);
select is(pg_temp.change('{"value_original": null}'), 'rows:1|none|-200|synthetic range', 'STORY-014 a number taken away is a change');
select pg_temp.seed('142', 'H', null, 200, 412);
select is(pg_temp.change('{"value_normalised": 142}'), 'rows:1|none|-200|synthetic range', 'STORY-014 a normalised number changed with the same printed text, unit and test is a change');
select pg_temp.seed('142', 'H', null, 200);
select is(pg_temp.change('{"value_normalised": 142}'), 'rows:1|H|-200|synthetic range', 'STORY-014 a normalised number filled in where there was none is not');
select pg_temp.seed('412', 'H', null, 200, 412);
select is(pg_temp.change('{"value_original": "142", "unit_original": "g/L", "value_normalised": 14.2, "marker_code": "LDL"}'), 'rows:1|none|-200|synthetic range',
          'STORY-014 number, unit and test together: the number decides');
-- a no-break space (and other Unicode spaces) around a number: read as the number, never an error (security review F1)
select pg_temp.seed(chr(160) || '412' || chr(160), 'H', null, 200);
select is(pg_temp.change(jsonb_build_object('value_original', chr(160) || '142')), 'rows:1|none|-200|synthetic range', 'STORY-014 a no-break space around the old and new number: corrected, flag cleared, no error');
select pg_temp.seed('142', 'H', null, 200);
select is(pg_temp.change(jsonb_build_object('value_original', chr(8239) || '142' || chr(160))), 'rows:1|H|-200|synthetic range', 'STORY-014 the same number with Unicode spaces added is not a change');
-- a client still cannot write the flag
select pg_temp.seed('412', 'H', null, 200, 412);
select is(pg_temp.upd_msg('a1', format($$update public.lab_values set value_original = '142', flag = 'L', verification_status = 'confirmed' where id = %L$$, pg_temp.vid('d3'))),
          '42501|permission denied for table lab_values', 'STORY-014 a client that sends a flag is refused');
select is(pg_temp.upd_msg('a1', format($$update public.lab_values set flag = null where id = %L$$, pg_temp.vid('d3'))), '42501|permission denied for table lab_values',
          'STORY-014 nor may it clear one');
select is((select flag || '|' || value_original from public.lab_values where id = pg_temp.vid('d3')), 'H|412', 'STORY-014 and the refused updates changed nothing');
-- a refused correction (viewer) leaves the flag
select is(pg_temp.upd_msg('a4', format($$update public.lab_values set value_original = '142', verification_status = 'confirmed' where id = %L$$, pg_temp.vid('d3'))), 'rows:0',
          'STORY-014 (setup) a viewer''s correction reaches no row');
select is((select flag from public.lab_values where id = pg_temp.vid('d3')), 'H', 'STORY-014 and the flag stays');
-- no signed-in caller (the table owner, a repair): the writer's values are kept. The service role itself may no longer write a value (ADR-012).
select pg_temp.own();
select throws_ok(format($q$set local role service_role; update public.lab_values set value_original = '999' where id = %L$q$, pg_temp.vid('d3')), '42501', null,
  'STORY-014, STORY-113 the service role writes no value');
reset role;
update public.lab_values set value_original = '999' where id = pg_temp.vid('d3');
select is((select flag from public.lab_values where id = pg_temp.vid('d3')), 'H', 'STORY-014 a write of a new number with no signed-in caller keeps the flag');
select * from finish();
rollback;
