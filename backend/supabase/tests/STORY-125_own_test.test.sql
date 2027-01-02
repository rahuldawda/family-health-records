-- STORY-125, ADR-014: a value of a test that is not in the dictionary is saved under the name the report prints. Role matrix (allowed and denied), what is stored, the waiting and the charted
-- save, every refusal (a fixed word, nothing quoted), the one way in, history, activity, removal, and the names for Trends. Synthetic data only; the test names are invented.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

-- the save with every part; the defaults are a result somebody would type
create function pg_temp.own(p_account text, n int, p_version int default null, p_name text default 'Canary Index', p_value text default '12.5', p_unit text default 'zz/mL', p_range text default '10 - 20',
                            p_low numeric default 10, p_high numeric default 20, p_code text default null, p_reason text default null) returns text language sql as $f$
  select pg_temp.call(p_account, format('select public.save_own_test(%L::uuid, %s, %L, %L, %L, %L, %s, %s, %L, %L)', pg_temp.vid(n), coalesce(p_version::text, 'null'), p_name, p_value, p_unit,
                                        p_range, coalesce(quote_literal(p_low) || '::numeric', 'null'), coalesce(quote_literal(p_high) || '::numeric', 'null'), p_code, p_reason)) $f$;
-- the whole stored value in one line
create function pg_temp.row(n int) returns text language sql as $f$
  select concat_ws('|', verification_status, coalesce(own_test_name, '-'), coalesce(marker_code, '-'), coalesce(value_original, '-'), coalesce(unit_original, '-'), coalesce(value_normalised::text, '-'),
                   coalesce(unit_normalised, '-'), coalesce(ref_range_text, '-'), coalesce(ref_low::text, '-'), coalesce(ref_high::text, '-'), 'v' || version) from public.lab_values where id = pg_temp.vid(n) $f$;
-- a refused save: the answer, and whether the row, the history and the log stayed as they were
create function pg_temp.refused(n int, q text) returns text language plpgsql as $f$
declare b text; r text; c text;
begin
  b := pg_temp.row(n); c := (select count(*) from public.change_history) || '/' || (select count(*) from public.activity_log);
  execute q into r;
  return r || case when pg_temp.row(n) is not distinct from b and c = (select count(*) from public.change_history) || '/' || (select count(*) from public.activity_log) then '' else ' BUT SOMETHING CHANGED' end;
end $f$;

-- ---------- the column
select col_type_is('public', 'lab_values', 'own_test_name', 'text', 'STORY-125 the own name is a text column');
select col_is_null('public', 'lab_values', 'own_test_name', 'STORY-125 it may be empty, as every earlier value is');
select is(has_column_privilege(r, 'public.lab_values', 'own_test_name', 'UPDATE'), false, 'STORY-125 ' || r || ' cannot write it directly') from unnest(array['anon', 'authenticated', 'service_role']) r;
select is(has_function_privilege(r, f, 'execute'), r = 'authenticated', 'STORY-125 ' || r || ' and ' || split_part(f, '(', 1))
  from unnest(array['anon', 'authenticated']) r,
       unnest(array['public.save_own_test(uuid,integer,text,text,text,text,numeric,numeric,text,text)', 'public.own_test_names(uuid)']) f;

-- ---------- role matrix (docs/PRD.md: edit and confirm values), for a waiting value and for one in the charts.   c1 P_O, c2 P_C, c3 P_M, c4 P_V, c5 other family, c7 P_X, c8 consent withdrawn
create temp table cell (n serial, who text, doc text, may boolean, label text);
insert into cell (who, doc, may, label) values
  ('a1', 'f1', true,  'owner, own profile'), ('a1', 'd3', true, 'owner, managed profile'), ('a1', 'd1', true, 'owner, a member''s profile'),
  ('a2', 'f2', true,  'caregiver, own profile'), ('a2', 'd4', true, 'caregiver, managed profile'), ('a2', 'd1', true, 'caregiver, a member''s profile'),
  ('a3', 'd1', true,  'member, own profile'), ('a3', 'd2', true, 'member, own profile, uploaded by another'),
  ('a3', 'd3', false, 'member, managed profile'), ('a3', 'f1', false, 'member, the owner''s profile'), ('a3', 'f2', false, 'member, the caregiver''s profile'), ('a3', 'd5', false, 'member, the viewer''s profile'),
  ('a4', 'd5', false, 'viewer, own profile'), ('a4', 'd3', false, 'viewer, managed profile'), ('a4', 'd1', false, 'viewer, a member''s profile'),
  ('a1', 'd6', false, 'owner, other family'), ('a2', 'd6', false, 'caregiver, other family'), ('a3', 'd6', false, 'member, other family'), ('a4', 'd6', false, 'viewer, other family'),
  ('a5', 'd6', true,  'control: the other family''s owner'), ('a5', 'd3', false, 'the other family''s owner, this family'),
  ('a1', 'd7', false, 'owner, consent withdrawn'), ('a2', 'd7', false, 'caregiver, consent withdrawn');
select pg_temp.mk(1000 + n, doc, 'pending'), pg_temp.mk(2000 + n, doc, 'confirmed') from cell;
select is(pg_temp.own(who, 1000 + n) || ' ' || pg_temp.row(1000 + n),
          case when may then 'ok confirmed|Canary Index|-|12.5|zz/mL|12.5|zz/mL|10 - 20|10|20|v1' else 'not_allowed pending|-|CHOL|1820|mg/dL|1820|mg/dL|-|-|-|v0' end,
          'STORY-125 waiting value: ' || label) from cell order by n;
select is(pg_temp.own(who, 2000 + n, 0, p_code => 'read_wrong') || ' ' || pg_temp.row(2000 + n),
          case when may then 'ok confirmed|Canary Index|-|12.5|zz/mL|12.5|zz/mL|10 - 20|10|20|v1' else 'not_allowed confirmed|-|CHOL|1820|mg/dL|1820|mg/dL|-|-|-|v0' end,
          'STORY-125 charted value: ' || label) from cell order by n;
select is((select v.verified_by from public.lab_values v where v.id = pg_temp.vid(1001)), pg_temp.id('a1'), 'STORY-125 the person who saved it is kept');
select is(pg_temp.q($$select count(*) from public.change_history h join public.lab_values v on v.id = h.lab_value_id where v.own_test_name is null$$), '0', 'STORY-125 a refused person leaves no history entry');
-- no signed-in person
select is(pg_temp.state(format('select public.save_own_test(%L, 0, %L, %L, %L, null, null, null)', pg_temp.vid(1009), 'A', '1', '')), '42501', 'STORY-125 no caller: refused');
select is(pg_temp.call('a1', 'select public.save_own_test(''00000000-0000-0000-0000-00000000dead'', null, ''A'', ''1'', '''', null, null, null)'), 'not_allowed', 'STORY-125 an unknown id reads as not allowed');

-- ---------- what is stored: as typed, nothing converted
select pg_temp.mk(n, 'd3', 'pending') from generate_series(1, 60) n;
select is(pg_temp.own('a2', 1, p_name => '  Canary Index (serum)  ', p_value => '1,25,000', p_unit => ' mg/dL ', p_range => null, p_low => null, p_high => null) || ' ' || pg_temp.row(1),
  'ok confirmed|Canary Index (serum)|-|1,25,000|mg/dL|125000|mg/dL|-|-|-|v1', 'STORY-125 Indian grouping is a number, edge spaces go, no range is fine, and a unit a dictionary knows is not converted');
select is(pg_temp.own('a2', 2, p_value => '12,500', p_unit => null) || ' ' || pg_temp.row(2), 'ok confirmed|Canary Index|-|12,500||12500||10 - 20|10|20|v1', 'STORY-125 no unit is an answer too: an empty one, not a missing one');
select is(pg_temp.own('a2', 3, p_value => '<0.5') || ' ' || pg_temp.row(3), 'ok confirmed|Canary Index|-|<0.5|zz/mL|-|-|10 - 20|10|20|v1', 'STORY-125 a result with a sign keeps its sign and gets no number');
select is(pg_temp.own('a2', 4, p_value => '-1.5', p_range => '-2 to 2', p_low => -2, p_high => 2) || ' ' || pg_temp.row(4), 'ok confirmed|Canary Index|-|-1.5|zz/mL|-1.5|zz/mL|-2 to 2|-2|2|v1', 'STORY-125 a negative result');
select is(pg_temp.own('a2', 5, p_name => 'விதி பரிசோதனை') || ' ' || split_part(pg_temp.row(5), '|', 2), 'ok விதி பரிசோதனை', 'STORY-125 a name in another script');
select is(pg_temp.own('a2', 6, p_range => 'see note', p_low => null, p_high => null) || ' ' || pg_temp.row(6), 'ok confirmed|Canary Index|-|12.5|zz/mL|12.5|zz/mL|see note|-|-|v1', 'STORY-125 a range in words is kept as printed, without limits');

select is(pg_temp.own('a2', 7, p_value => v, p_unit => null, p_range => 'Absent', p_low => null, p_high => null) || ' ' || pg_temp.row(7), 'ok confirmed|Canary Index|-|' || v || '||-|-|Absent|-|-|v1', 'STORY-125 a result in words is kept as printed')
  from (values ('Absent')) t (v);
select is(pg_temp.own('a2', 8, p_value => '2+') || ' ' || pg_temp.own('a2', 9, p_value => '2-4') || ' ' || split_part(pg_temp.row(8), '|', 6) || split_part(pg_temp.row(9), '|', 6), 'ok ok --', 'STORY-125 a graded result and a range of counts have no number');

-- ---------- refusals: one fixed word each, nothing saved, nothing quoted
create temp table bad (n serial, q text, word text, label text);
insert into bad (q, word, label) values
  ($q$pg_temp.own('a2', 10, p_name => null)$q$, 'invalid_name', 'no name'),
  ($q$pg_temp.own('a2', 10, p_name => '   ')$q$, 'invalid_name', 'a blank name'),
  ($q$pg_temp.own('a2', 10, p_name => U&'\200B\2060')$q$, 'invalid_name', 'a name of characters nobody sees'),
  ($q$pg_temp.own('a2', 10, p_name => repeat('n', 101))$q$, 'invalid_name', 'a name of 101 characters'),
  ($q$pg_temp.own('a2', 10, p_name => E'Canary\nIndex')$q$, 'invalid_name', 'a line break in the name'),
  ($q$pg_temp.own('a2', 10, p_name => U&'Canary\202EIndex')$q$, 'invalid_name', 'a direction character in the name'),
  ($q$pg_temp.own('a2', 10, p_value => null)$q$, 'invalid_value', 'no value'),
  ($q$pg_temp.own('a2', 10, p_value => '')$q$, 'invalid_value', 'an empty value'),
  ($q$pg_temp.own('a2', 10, p_value => '12 mg')$q$, 'invalid_value', 'a number with words'),
  ($q$pg_temp.own('a2', 10, p_value => '--')$q$, 'invalid_value', 'only strokes'),
  ($q$pg_temp.own('a2', 10, p_value => E'Abs\tent')$q$, 'invalid_value', 'a tab in a word'),
  ($q$pg_temp.own('a2', 10, p_value => '1,2')$q$, 'invalid_value', 'a comma that groups nothing'),
  ($q$pg_temp.own('a2', 10, p_value => U&'12\00A0')$q$, 'invalid_value', 'a number with a no-break space'),
  ($q$pg_temp.own('a2', 10, p_value => '1e5')$q$, 'invalid_value', 'an exponent'),
  ($q$pg_temp.own('a2', 10, p_value => '1000000000000000')$q$, 'invalid_value', 'a number of 1e15'),
  ($q$pg_temp.own('a2', 10, p_value => '0.1234567')$q$, 'invalid_value', 'seven decimals'),
  ($q$pg_temp.own('a2', 10, p_value => repeat('1', 101))$q$, 'invalid_value', '101 digits'),
  ($q$pg_temp.own('a2', 10, p_unit => repeat('u', 51))$q$, 'invalid_unit', 'a unit of 51 characters'),
  ($q$pg_temp.own('a2', 10, p_unit => E'mg\tdL')$q$, 'invalid_unit', 'a tab in the unit'),
  ($q$pg_temp.own('a2', 10, p_range => repeat('r', 201))$q$, 'invalid_range', 'a range of 201 characters'),
  ($q$pg_temp.own('a2', 10, p_range => null)$q$, 'invalid_range', 'limits with no printed range'),
  ($q$pg_temp.own('a2', 10, p_low => 21)$q$, 'invalid_range', 'a lower limit above the upper one'),
  ($q$pg_temp.own('a2', 10, p_high => 'NaN')$q$, 'invalid_range', 'a limit that is no number'),
  ($q$pg_temp.own('a2', 10, p_high => 'Infinity')$q$, 'invalid_range', 'a limit without end'),
  ($q$pg_temp.own('a2', 10, p_version => 4)$q$, 'changed_meanwhile', 'a version that is not the stored one'),
  ($q$pg_temp.own('a2', 10, p_code => 'because')$q$, 'invalid_reason', 'an unknown reason'),
  ($q$pg_temp.own('a2', 10, p_code => 'other')$q$, 'reason_required', '"other" without words'),
  ($q$pg_temp.own('a2', 10, p_code => 'other', p_reason => 'ab')$q$, 'invalid_reason', 'two letters as a reason');
select is(pg_temp.refused(10, 'select ' || q), word, 'STORY-125 refused: ' || label) from bad order by n;

-- a value in the charts: version and reason, in this order
select pg_temp.mk(70, 'd3'), pg_temp.mk(71, 'd3', 'auto_accepted'), pg_temp.mk(72, 'd3', 'rejected'), pg_temp.mk(73, 'd4'), pg_temp.mk(74, 'd4', 'pending');
select is(pg_temp.refused(70, $$select pg_temp.own('a2', 70)$$), 'changed_meanwhile', 'STORY-125 charted: a version is needed');
select is(pg_temp.refused(70, $$select pg_temp.own('a2', 70, 0)$$), 'reason_required', 'STORY-125 charted: a reason is needed');
select is(pg_temp.own('a2', 71, 0, p_code => 'other', p_reason => 'The list has no such test') || ' ' || pg_temp.row(71), 'ok confirmed|Canary Index|-|12.5|zz/mL|12.5|zz/mL|10 - 20|10|20|v1', 'STORY-125 an accepted value can be given an own name');
select is(pg_temp.refused(72, $$select pg_temp.own('a2', 72, 0, p_code => 'read_wrong')$$), 'invalid_transition', 'STORY-125 a value set aside stays set aside');
select is(pg_temp.refused(1, $$select pg_temp.own('a2', 1)$$), 'changed_meanwhile', 'STORY-125 a second save of a waiting value does not overwrite the first');
-- a report in Trash: a waiting value stays tied to its report, a charted one can be corrected (as with correct_reading)
update public.documents set deleted_at = now() where id = pg_temp.id('d4');
select is(pg_temp.refused(74, $$select pg_temp.own('a2', 74)$$), 'not_allowed', 'STORY-125 a waiting value of a report in Trash is refused');
select is(pg_temp.own('a2', 73, 0, p_code => 'read_wrong'), 'ok', 'STORY-125 a charted value of a report in Trash can be corrected');
update public.documents set deleted_at = null where id = pg_temp.id('d4');

-- ---------- one way in
select is(pg_temp.patch('a2', 11, $$own_test_name = 'Canary'$$) like 'permission denied%', true, 'STORY-125 no direct write of a name');
select is(pg_temp.patch('a2', 11, $$ref_range_text = '1 - 2'$$) like 'permission denied%', true, 'STORY-125 no direct write of a range');
select is(pg_temp.state(format('update public.lab_values set marker_code = %L where id = %L', 'CHOL', pg_temp.vid(1))), '23514', 'STORY-125 a marker and an own name never stand together (owner SQL)');
select is(pg_temp.state(format('update public.lab_values set marker_code = null, own_test_name = %L where id = %L', v, pg_temp.vid(12))), '23514', 'STORY-125 the table refuses the name too: ' || l)
  from (values (' x', 'edge space'), ('', 'empty'), (repeat('n', 101), '101 characters'), (E'a\nb', 'a line break')) t (v, l);
-- an insert by a client carries no name
select is(pg_temp.qa('a2', format($$insert into public.lab_values (document_id, profile_id, page_no, raw_text, own_test_name) values (%L, %L, 1, 'Synthetic row', 'Canary') returning coalesce(own_test_name, 'none')$$, pg_temp.id('d3'), pg_temp.id('c7'))) in ('none', 'error:42501'),
  true, 'STORY-125 a client''s insert stores no name');

-- ---------- a dictionary test given later: an older app, or a person, moves the value out of the own trend, by a person's save and never by itself
select is(pg_temp.correct('a2', 71, 1, '182', 'read_wrong') || ' ' || pg_temp.row(71), 'ok confirmed|-|CHOL|182|mg/dL|182|mg/dL|10 - 20|10|20|v2', 'STORY-125 correct_reading with a dictionary test takes the own name away');
select is(pg_temp.last(71, 'before->>''own_test_name''') || '/' || coalesce(pg_temp.last(71, 'after->>''own_test_name'''), 'none'), 'Canary Index/none', 'STORY-125 and the history keeps the name it had');
-- the number of an own test follows from its text, so only save_own_test changes it (security review L4). No app sends this call: a correction there always has a test of the list
select is(pg_temp.refused(73, format($$select pg_temp.call('a2', 'select public.correct_reading(''%s''::uuid, 1, ''13'', ''zz/mL'', 13, ''zz/mL'', null, ''read_wrong'', null)')$$, pg_temp.vid(73))), 'not_allowed', 'STORY-125 a correction without a test does not change an own test');

-- ---------- a change of the name, the range or nothing
select is(pg_temp.own('a2', 1, 1, p_name => 'Canary Ratio', p_value => '1,25,000', p_unit => 'mg/dL', p_range => null, p_low => null, p_high => null, p_code => 'typed_wrong'), 'ok', 'STORY-125 the name alone can be corrected');
select is(pg_temp.entries(1), '2', 'STORY-125 one history entry for each save');
select is(pg_temp.last(1, 'before->>''own_test_name''') || '|' || pg_temp.last(1, 'after->>''own_test_name''') || '|' || pg_temp.last(1, 'reason_code'), 'Canary Index (serum)|Canary Ratio|typed_wrong', 'STORY-125 with the old name, the new one and the reason');
select is(pg_temp.own('a2', 2, 1, p_value => '12,500', p_unit => null, p_range => '10 - 30', p_high => 30, p_code => 'read_wrong'), 'ok', 'STORY-125 the range alone can be corrected');
select is(pg_temp.last(2, 'before->>''ref_range_text''') || '|' || pg_temp.last(2, 'after->>''ref_range_text''') || '|' || pg_temp.last(2, 'after->>''ref_high'''), '10 - 20|10 - 30|30', 'STORY-125 and the history shows it');
select is(pg_temp.refused(2, $$select pg_temp.own('a2', 2, 2, p_value => '12,500', p_unit => null, p_range => '10 - 30', p_high => 30, p_code => 'read_wrong')$$), 'invalid_transition', 'STORY-125 a save that changes nothing is refused, as correct_reading does');
-- the flag the report printed belongs to the number
update public.lab_values set flag = 'H' where id in (pg_temp.vid(1), pg_temp.vid(2));
select is(pg_temp.own('a2', 1, 2, p_name => 'Canary Ratio B', p_value => '1,25,000', p_unit => 'mg/dL', p_range => null, p_low => null, p_high => null, p_code => 'typed_wrong'), 'ok', '(setup) a third save');
select is(pg_temp.own('a2', 2, 2, p_value => '12,600', p_unit => null, p_range => '10 - 30', p_high => 30, p_code => 'read_wrong'), 'ok', '(setup) a third save');
select is((select string_agg(coalesce(flag, 'none'), '|' order by id) from public.lab_values where id in (pg_temp.vid(1), pg_temp.vid(2))), 'H|none', 'STORY-125 the printed flag stays with a new name and goes with a new number');

-- ---------- history and activity of other changes keep their shape
select is(pg_temp.correct('a2', 70, 0, '182', 'read_wrong'), 'ok', '(setup) a dictionary value');
select is(pg_temp.q(format($$select string_agg(k, ',' order by k) from (select jsonb_object_keys(after) k from public.change_history where lab_value_id = %L) t$$, pg_temp.vid(70))),
  'doc_date,doc_type,flag,marker_code,unit_normalised,unit_original,value_normalised,value_original,verification_status', 'STORY-125 an entry of a dictionary value has the keys it always had');
select is(pg_temp.q(format($$select string_agg(action, ',' order by action) from public.activity_log where document_id = %L and actor_account_id = %L$$, pg_temp.id('f2'), pg_temp.id('a2'))), 'confirm,edit,edit', 'STORY-125 the activity log: an edit and a confirm for the waiting value, an edit for the charted one');
select is(pg_temp.q($$select count(*) from public.activity_log l where l::text ilike '%canary%'$$), '0', 'STORY-125 the activity log never holds a name');
select is(pg_temp.q($$select coalesce(nullif(current_setting('app.change_reason', true), ''), 'empty')$$), 'empty', 'STORY-125 the reason does not stay behind for another write');

-- ---------- names for Trends
create function pg_temp.names(p_account text, p_profile text) returns text language sql as $f$
  select pg_temp.qa(p_account, format('select count(*) || %L || coalesce(min(own_test_name), %L) from public.own_test_names(%L)', ':', 'none', pg_temp.id(p_profile))) $f$;
select is(pg_temp.names('a3', 'c1'), '2:Canary Index', 'STORY-125 every member of the family sees the own tests of every profile');
select is(pg_temp.names('a4', 'c1'), '2:Canary Index', 'STORY-125 a viewer too');
select is(pg_temp.names('a5', 'c1'), '0:none', 'STORY-125 another family sees none');
select is(pg_temp.names('a1', 'c5'), '0:none', 'STORY-125 and the other way round');
update public.lab_values set marker_code = null, own_test_name = 'Canary Hidden' where profile_id = pg_temp.id('c8') and verification_status = 'confirmed';
select is(pg_temp.q($$select count(*) > 0 from public.lab_values where own_test_name = 'Canary Hidden'$$) || ' ' || pg_temp.names('a1', 'c8'), 'true 0:none', 'STORY-125 a profile whose consent was withdrawn gives none');
select is(pg_temp.qa('a1', 'select count(*) from public.own_test_names(null)'), '0', 'STORY-125 no profile, no rows');
update public.lab_values set marker_code = null, own_test_name = 'Canary Waiting' where id in (pg_temp.vid(13), pg_temp.vid(72));
select is(pg_temp.qa('a2', format('select count(*) from public.own_test_names(%L) where own_test_name = %L', pg_temp.id('c7'), 'Canary Waiting')), '0', 'STORY-125 a waiting value, or one set aside, is not in Trends');
select is(pg_temp.qa('a2', format('select count(*) from public.own_test_names(%1$L) n left join public.chart_values(%1$L) c using (id) where c.id is null or c.marker_code is not null', pg_temp.id('c7'))), '0', 'STORY-125 every name belongs to a chart row, and that row has no marker');

-- ---------- a removal on request empties the name, in the value and in the history
set local role service_role;
select is(public.erase_reading(pg_temp.vid(1), pg_temp.id('c7'), 'data_request') is not null, true, 'STORY-125 (removal on request)');
reset role;
select is(pg_temp.q(format('select count(*) from public.lab_values where id = %L and own_test_name is null and ref_range_text is null', pg_temp.vid(1))) || '/' ||
          pg_temp.q(format('select count(*) from public.change_history where lab_value_id = %L and (before is not null or after is not null)', pg_temp.vid(1))), '1/0', 'STORY-125 nothing of it is left');

-- ---------- the rate limit of every edit holds here too
delete from public.rate_limit_hits;
create function pg_temp.hammer() returns text language plpgsql as $f$
declare r text;
begin
  for i in 0..620 loop
    r := pg_temp.own('a2', 20, i, p_value => (i + 1)::text, p_code => 'typed_wrong');
    if r <> 'ok' then return i || ':' || r; end if;
  end loop;
  return 'never';
end $f$;
select is(pg_temp.hammer(), '600:rate_limited', 'STORY-125 after 600 saves in an hour the next is refused');

select * from finish();
rollback;
