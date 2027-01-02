-- STORY-125, ADR-014 part 3: one call that answers many values of one report. Role matrix (allowed and denied), each answer, a batch of which a part is refused, a call sent twice, the ids of
-- another report, the limits, the hourly limit, and history and activity as with the single call. Synthetic data only; the test names are invented.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

-- one answer; `p_more` holds the parts of a change
create function pg_temp.a(n int, p_answer text, p_version int default 0, p_more jsonb default '{}') returns jsonb language sql as $f$
  select jsonb_build_object('id', pg_temp.vid(n), 'version', p_version, 'answer', p_answer) || p_more $f$;
create function pg_temp.to_ldl(p_value text default '182') returns jsonb language sql as $f$
  select jsonb_build_object('marker_code', 'LDL', 'value_original', p_value, 'unit_original', 'mg/dL', 'value_normalised', p_value::numeric, 'unit_normalised', 'mg/dL') $f$;
create function pg_temp.to_own(p_name text default 'Canary Index', p_value text default '12.5') returns jsonb language sql as $f$
  select jsonb_build_object('own_test_name', p_name, 'value_original', p_value, 'unit_original', 'zz/mL', 'ref_range_text', '10 - 20', 'ref_low', 10, 'ref_high', 20) $f$;
-- the call as the account: one word per row in order ('ok:<version>' or the code), or the refusal of the whole call
create function pg_temp.many(p_account text, p_doc text, p_answers jsonb) returns text language plpgsql as $f$
declare r jsonb; m text;
begin
  perform pg_temp.act(pg_temp.id(p_account));
  r := public.answer_readings(pg_temp.id(p_doc), p_answers);
  reset role; perform set_config('request.jwt.claims', '', true);
  return (select string_agg(case when (x->>'ok')::boolean then 'ok:' || (x->>'version') else x->>'code' end, ' ' order by n) from jsonb_array_elements(r) with ordinality t (x, n));
exception when others then get stacked diagnostics m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return 'CALL ' || m; end $f$;
create function pg_temp.row(n int) returns text language sql as $f$
  select concat_ws('|', verification_status, coalesce(own_test_name, '-'), coalesce(marker_code, '-'), coalesce(value_original, '-'), coalesce(unit_original, '-'), coalesce(value_normalised::text, '-'),
                   coalesce(ref_range_text, '-'), coalesce(ref_low::text, '-'), coalesce(ref_high::text, '-'), 'v' || version) from public.lab_values where id = pg_temp.vid(n) $f$;
create function pg_temp.counts() returns text language sql as $f$ select (select count(*) from public.change_history) || '/' || (select count(*) from public.activity_log) $f$;

select is(has_function_privilege(r, 'public.answer_readings(uuid,jsonb)', 'execute'), r = 'authenticated', 'STORY-125 ' || r || ' and answer_readings') from unnest(array['anon', 'authenticated']) r;

-- ---------- role matrix (docs/PRD.md: edit and confirm values): four answers in one call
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
select pg_temp.mk(1000 + 10 * n + k, doc, 'pending') from cell, generate_series(1, 4) k;
select is(pg_temp.many(who, doc, jsonb_build_array(pg_temp.a(1001 + 10 * n, 'same'), pg_temp.a(1002 + 10 * n, 'change', 0, pg_temp.to_ldl()), pg_temp.a(1003 + 10 * n, 'own', 0, pg_temp.to_own()), pg_temp.a(1004 + 10 * n, 'not_result')))
            || ' ' || (select string_agg(pg_temp.row(1000 + 10 * n + k), ' ' order by k) from generate_series(1, 4) k),
          case when may then 'ok:1 ok:1 ok:1 ok:1 confirmed|-|CHOL|1820|mg/dL|1820|-|-|-|v1 confirmed|-|LDL|182|mg/dL|182|-|-|-|v1 confirmed|Canary Index|-|12.5|zz/mL|12.5|10 - 20|10|20|v1 rejected|-|CHOL|1820|mg/dL|1820|-|-|-|v1'
               else 'CALL not_allowed' || repeat(' pending|-|CHOL|1820|mg/dL|1820|-|-|-|v0', 4) end, 'STORY-125 many answers: ' || label) from cell order by n;
select is((select string_agg(distinct v.verified_by::text, ',') from public.lab_values v where v.id in (pg_temp.vid(1011), pg_temp.vid(1012), pg_temp.vid(1013), pg_temp.vid(1014))), pg_temp.id('a1')::text, 'STORY-125 the person who answered is kept on every row');
select is(pg_temp.state(format('select public.answer_readings(%L, %L)', pg_temp.id('d3'), '[]')), '42501', 'STORY-125 no caller: refused');
select is(pg_temp.many('a1', 'dd', jsonb_build_array(pg_temp.a(1011, 'same'))), 'CALL not_allowed', 'STORY-125 an unknown report reads as not allowed');

-- ---------- history and activity are those of the single calls
select pg_temp.mk(n, 'd3', 'pending') from generate_series(1, 90) n;
delete from public.activity_log;
select is(pg_temp.many('a2', 'd3', jsonb_build_array(pg_temp.a(1, 'same'), pg_temp.a(2, 'change', 0, pg_temp.to_ldl()), pg_temp.a(3, 'own', 0, pg_temp.to_own()), pg_temp.a(4, 'not_result'))), 'ok:1 ok:1 ok:1 ok:1', '(setup) four answers in one call');
select is((select string_agg(case h.lab_value_id when pg_temp.vid(2) then 'change' when pg_temp.vid(3) then 'own' when pg_temp.vid(4) then 'not_result' else 'same' end || ':' || coalesce(h.reason_code, 'none'), ' ' order by h.lab_value_id) from public.change_history h where h.lab_value_id in (pg_temp.vid(1), pg_temp.vid(2), pg_temp.vid(3), pg_temp.vid(4))),
  'change:none own:none not_result:none', 'STORY-125 one history entry for each row that changed, none for a row that is the same');
select is((select string_agg(action, ' ' order by action) from public.activity_log), 'confirm confirm confirm confirm edit edit', 'STORY-125 the activity log has what four single saves write');
select is((select string_agg(l.document_id::text || l.actor_account_id::text, ' ') = repeat(pg_temp.id('d3')::text || pg_temp.id('a2')::text || ' ', 5) || pg_temp.id('d3')::text || pg_temp.id('a2')::text from public.activity_log l), true, 'STORY-125 with the report and the person');
select is(pg_temp.q($$select coalesce(nullif(current_setting('app.change_reason', true), ''), 'empty')$$), 'empty', 'STORY-125 no permission stays behind for another write');

-- ---------- a part is refused: the others are saved, and each refused row is as it was
select pg_temp.mk(95, 'd4', 'pending'), pg_temp.mk(96, 'd6', 'pending'), pg_temp.mk(97, 'd3'), pg_temp.mk(98, 'd3', 'auto_accepted'), pg_temp.mk(99, 'd3', 'auto_accepted');
select is(pg_temp.patch('a1', 10, $$verification_status = 'confirmed'$$), 'ok', '(setup) a single save');
create temp table before as select id, to_jsonb(v) r from public.lab_values v;
select is(pg_temp.many('a2', 'd3', jsonb_build_array(
    pg_temp.a(11, 'same'), pg_temp.a(10, 'same'), pg_temp.a(12, 'own', 0, pg_temp.to_own('')), pg_temp.a(13, 'change', 0, pg_temp.to_ldl() || '{"value_normalised": "12 words"}'), pg_temp.a(95, 'same'), pg_temp.a(96, 'same'),
    pg_temp.a(14, 'own', 0, pg_temp.to_own(p_value => '12 mg')), pg_temp.a(15, 'guess'), pg_temp.a(16, 'change', 0, pg_temp.to_ldl() || '{"marker_code": null}'), pg_temp.a(17, 'same', 4), pg_temp.a(18, 'not_result') - 'version',
    pg_temp.a(97, 'change', 0, pg_temp.to_ldl()), pg_temp.a(98, 'not_result'), pg_temp.a(97, 'same') || jsonb_build_object('id', pg_temp.vid(777)), pg_temp.a(19, 'change', 0, pg_temp.to_ldl() || '{"ref_range_text": "9 - 1", "ref_low": 9, "ref_high": 1}'),
    pg_temp.a(20, 'change', 0, pg_temp.to_ldl('1000000000000000')), pg_temp.a(21, 'change', 0, pg_temp.to_ldl() || jsonb_build_object('unit_original', repeat('u', 51))), pg_temp.a(99, 'same'), pg_temp.a(22, 'not_result'))),
  'ok:1 changed_meanwhile invalid_name invalid_value not_allowed not_allowed invalid_value bad_request invalid_value changed_meanwhile changed_meanwhile reason_required reason_required not_allowed invalid_range invalid_value invalid_value ok:1 ok:1',
  'STORY-125 every row has its own answer, in the order that was sent; the last ones are saved although others before them were refused');
select is((select string_agg(right(v.id::text, 4)::int::text, ' ' order by v.id) from public.lab_values v join before b using (id) where to_jsonb(v) is distinct from b.r), '11 22 99', 'STORY-125 only the rows that say ok have changed');
select is(pg_temp.many('a2', 'd3', jsonb_build_array(pg_temp.a(12, 'own', 0, pg_temp.to_own()), pg_temp.a(13, 'change', 0, pg_temp.to_ldl()))), 'ok:1 ok:1', 'STORY-125 a refused row can be put right and sent again');
-- a fixed word, never what was sent
select is(pg_temp.many('a2', 'd3', jsonb_build_array(pg_temp.a(30, 'change', 0, pg_temp.to_ldl() || '{"value_normalised": "CANARY"}'), pg_temp.a(31, 'CANARY'), pg_temp.a(32, 'own', 0, pg_temp.to_own(E'CANARY\n'))::jsonb)) ilike '%canary%', false, 'STORY-125 no answer quotes what was sent');

-- ---------- the call sent twice: the reply was lost
create temp table sent as select jsonb_build_array(pg_temp.a(40, 'same'), pg_temp.a(41, 'change', 0, pg_temp.to_ldl()), pg_temp.a(42, 'own', 0, pg_temp.to_own()), pg_temp.a(43, 'not_result')) a;
select is(pg_temp.many('a2', 'd3', a), 'ok:1 ok:1 ok:1 ok:1', '(setup) the first time') from sent;
create temp table once as select pg_temp.counts() c;
select is(pg_temp.many('a2', 'd3', a) || ' ' || (pg_temp.counts() = c), 'ok:1 ok:1 ok:1 ok:1 true', 'STORY-125 sent again by the same person: saved once, and every row says so') from sent, once;
select is(pg_temp.many('a1', 'd3', a), 'changed_meanwhile changed_meanwhile changed_meanwhile changed_meanwhile', 'STORY-125 sent by somebody else: not their answer') from sent;
select is(pg_temp.many('a2', 'd3', jsonb_build_array(pg_temp.a(40, 'not_result'), pg_temp.a(41, 'same'), pg_temp.a(42, 'own', 0, pg_temp.to_own('Canary Ratio')), pg_temp.a(43, 'same'))), 'changed_meanwhile changed_meanwhile changed_meanwhile changed_meanwhile',
  'STORY-125 another answer than the one that was saved is not passed off as saved');

-- ---------- a change and the printed range
update public.lab_values set ref_range_text = '100 - 200', ref_low = 100, ref_high = 200 where id in (pg_temp.vid(50), pg_temp.vid(51), pg_temp.vid(52));
select is(pg_temp.many('a2', 'd3', jsonb_build_array(pg_temp.a(50, 'change', 0, pg_temp.to_ldl()), pg_temp.a(51, 'change', 0, pg_temp.to_ldl() || '{"ref_range_text": "100 - 210", "ref_low": 100, "ref_high": 210}'), pg_temp.a(52, 'change', 0, pg_temp.to_ldl() || '{"ref_range_text": null}'))),
  'ok:1 ok:1 ok:1', '(setup) three changes');
select is((select string_agg(concat_ws('|', coalesce(ref_range_text, 'none'), ref_low, ref_high), ' ' order by id) from public.lab_values where id in (pg_temp.vid(50), pg_temp.vid(51), pg_temp.vid(52))), '100 - 200|100|200 100 - 210|100|210 none', 'STORY-125 the range changes only when one is sent');

-- ---------- the whole call is refused
create temp table callbad (q jsonb, label text);
insert into callbad values ('{}', 'not a list'), ('[]', 'an empty list'), ('null', 'null'), ('"x"', 'a word'), ('[1]', 'a number in the list'), ('[{"id": "no-id", "version": 0, "answer": "same"}]', 'an id that is none'),
  (jsonb_build_array(pg_temp.a(60, 'same'), pg_temp.a(60, 'not_result')), 'the same value twice'), ((select jsonb_agg(pg_temp.a(5000 + k, 'same')) from generate_series(1, 101) k), '101 answers'),
  (jsonb_build_array(pg_temp.a(60, 'same') || jsonb_build_object('more', repeat('x', 200001))), 'more than 200 kB');
select is(pg_temp.many('a2', 'd3', q), 'CALL bad_request', 'STORY-125 the call is refused: ' || label) from callbad;
select is(pg_temp.many('a2', 'd3', null), 'CALL bad_request', 'STORY-125 the call is refused: nothing sent');
select is(pg_temp.row(60), 'pending|-|CHOL|1820|mg/dL|1820|-|-|-|v0', 'STORY-125 and nothing was saved');
update public.documents set deleted_at = now() where id = pg_temp.id('d3');
select is(pg_temp.many('a2', 'd3', jsonb_build_array(pg_temp.a(60, 'same'))), 'CALL not_allowed', 'STORY-125 a report in Trash takes no answers');
update public.documents set deleted_at = null, status = 'uploading' where id = pg_temp.id('d3');
select is(pg_temp.many('a2', 'd3', jsonb_build_array(pg_temp.a(60, 'same'))), 'CALL not_allowed', 'STORY-125 nor does one that is still being stored');
update public.documents set status = 'ready' where id = pg_temp.id('d3');

-- ---------- the longest call, and the hourly limit that every edit shares: 600
delete from public.rate_limit_hits;
select pg_temp.mk(2000 + n, 'd3', 'pending') from generate_series(1, 650) n;
create function pg_temp.hundred(k int) returns text language sql as $f$
  with r as (select unnest(string_to_array(pg_temp.many('a2', 'd3', (select jsonb_agg(case when n % 2 = 0 then pg_temp.a(2000 + k * 100 + n, 'own', 0, pg_temp.to_own()) else pg_temp.a(2000 + k * 100 + n, 'same') end order by n) from generate_series(1, 100) n)), ' ')) w)
  select string_agg(c || ' ' || w, ', ' order by w) from (select w, count(*) c from r group by w) t $f$;
create temp table took as select clock_timestamp() t;
select is(pg_temp.hundred(0), '100 ok:1', 'STORY-125 100 answers in one call');
select is((select clock_timestamp() - t < interval '8 seconds' from took), true, 'STORY-125 within the 8 seconds the server allows a call, also on a busy test machine');
select is(pg_temp.hundred(k), '100 ok:1', 'STORY-125 call ' || k + 1) from generate_series(1, 2) k;
select is((select clock_timestamp() - t < interval '24 seconds' from took), true, 'STORY-125 a check-up of more than 250 rows is three such calls, one after the other: as quick, row for row');
select diag('three calls of 100 answers took ' || (select extract(epoch from clock_timestamp() - t)::numeric(6, 2) from took) || ' s');
select is(pg_temp.hundred(k), '100 ok:1', 'STORY-125 call ' || k + 1) from generate_series(3, 4) k;
select is(pg_temp.patch('a2', 61, $$verification_status = 'confirmed'$$), 'ok', '(setup) a single save');
select is(pg_temp.hundred(5), '99 ok:1, 1 rate_limited', 'STORY-125 single saves and the rows of a call are counted together: the 601st is refused and the rest of the call stays saved');
select is(pg_temp.many('a1', 'd3', jsonb_build_array(pg_temp.a(2601, 'same'))), 'ok:1', 'STORY-125 another person has a limit of their own');

select * from finish();
rollback;
