-- STORY-125, ADR-014 part 4: a value the app missed is typed in by hand, for a report that is already stored. Role matrix (allowed and denied), what is stored, every refusal (a fixed word, nothing
-- quoted), the call sent twice, history, activity, charts, correcting and removing it, and the one way in. Synthetic data only; the test names are invented.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

-- the save of a listed test; `p_own` makes it an own test
create function pg_temp.add(p_account text, n int, p_doc text default 'd3', p_marker text default 'CHOL', p_own text default null, p_value text default '182', p_unit text default 'mg/dL', p_norm numeric default 182,
                            p_nunit text default 'mg/dL', p_range text default '125 - 200', p_low numeric default 125, p_high numeric default 200, p_page int default 1) returns text language sql as $f$
  select pg_temp.call(p_account, format('select public.add_reading(%L::uuid, %L::uuid, %L::integer, %L, %L, %L, %L, %L::numeric, %L, %L, %L::numeric, %L::numeric)', pg_temp.vid(n), pg_temp.id(p_doc), p_page,
                                        case when p_own is null then p_marker end, p_own, p_value, p_unit, p_norm, p_nunit, p_range, p_low, p_high)) $f$;
create function pg_temp.row(n int) returns text language sql as $f$
  select coalesce((select concat_ws('|', origin, verification_status, coalesce(own_test_name, '-'), coalesce(marker_code, '-'), coalesce(value_original, '-'), coalesce(unit_original, '-'), coalesce(value_normalised::text, '-'),
                   coalesce(unit_normalised, '-'), coalesce(ref_range_text, '-'), coalesce(ref_low::text, '-'), coalesce(ref_high::text, '-'), 'p' || page_no, 'v' || version) from public.lab_values where id = pg_temp.vid(n)), 'none') $f$;
create function pg_temp.counts() returns text language sql as $f$
  select (select count(*) from public.lab_values) || '/' || (select count(*) from public.change_history) || '/' || (select count(*) from public.activity_log) $f$;

select is(has_function_privilege(r, 'public.add_reading(uuid,uuid,integer,text,text,text,text,numeric,text,text,numeric,numeric)', 'execute'), r = 'authenticated', 'STORY-125 ' || r || ' and add_reading') from unnest(array['anon', 'authenticated']) r;

-- ---------- role matrix (docs/PRD.md: edit and confirm values)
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
select is(pg_temp.add(who, 1000 + n, doc) || ' ' || pg_temp.row(1000 + n) || ' ' || pg_temp.add(who, 2000 + n, doc, p_own => 'Canary Index', p_value => '12.5', p_unit => 'zz/mL', p_norm => null, p_nunit => null) || ' ' || pg_temp.row(2000 + n),
          case when may then 'ok manual|confirmed|-|CHOL|182|mg/dL|182|mg/dL|125 - 200|125|200|p1|v0 ok manual|confirmed|Canary Index|-|12.5|zz/mL|12.5|zz/mL|125 - 200|125|200|p1|v0'
               else 'not_allowed none not_allowed none' end, 'STORY-125 a listed and an own test: ' || label) from cell order by n;
select is(pg_temp.state(format('select public.add_reading(%L, %L, 1, %L, null, %L, %L, 1, %L, null, null, null)', pg_temp.vid(1), pg_temp.id('d3'), 'CHOL', '1', 'mg/dL', 'mg/dL')), '42501', 'STORY-125 no caller: refused');
select is(pg_temp.add('a1', 1, 'dd'), 'not_allowed', 'STORY-125 an unknown report reads as not allowed');

-- ---------- what is stored
update public.documents set doc_date = date '2026-01-10' where id = pg_temp.id('d3');
select is(pg_temp.add('a2', 1), 'ok', '(setup) a typed value');
select is((select concat_ws('|', verified_by = pg_temp.id('a2'), verified_at is not null, taken_on, profile_id = pg_temp.id('c7'), source_deleted, 'raw:' || raw_text, coalesce(confidence::text, 'no score'), coalesce(wait_reason, 'no reason'), coalesce(flag, 'no flag')) from public.lab_values where id = pg_temp.vid(1)),
  't|t|2026-01-10|t|f|raw:|no score|no reason|no flag', 'STORY-125 who typed it and when, the day of the report, and nothing that says the app read it');
select is(pg_temp.add('a2', 2, p_own => '  Canary Ratio ', p_value => '<0.5', p_unit => null, p_norm => 99, p_nunit => 'made up', p_range => null, p_low => null, p_high => null) || ' ' || pg_temp.row(2), 'ok manual|confirmed|Canary Ratio|-|<0.5||-|-|-|-|-|p1|v0',
  'STORY-125 an own test: the server works the number out itself and takes none from the app');
select is(pg_temp.add('a2', 3, p_value => 'Nil', p_norm => null, p_nunit => null) || ' ' || split_part(pg_temp.row(3), '|', 5), 'ok Nil', 'STORY-125 a result in words');

-- ---------- refusals: one fixed word each, nothing saved, nothing quoted
create temp table bad (n serial, q text, word text, label text);
insert into bad (q, word, label) values
  ($q$pg_temp.add('a2', 10, p_marker => null)$q$, 'invalid_name', 'no test'), ($q$pg_temp.add('a2', 10, p_marker => '')$q$, 'invalid_name', 'an empty test'), ($q$pg_temp.add('a2', 10, p_marker => repeat('M', 101))$q$, 'invalid_name', 'a test code of 101 characters'),
  ($q$pg_temp.add('a2', 10, p_own => '  ')$q$, 'invalid_name', 'a blank name'), ($q$pg_temp.add('a2', 10, p_own => U&'\200B')$q$, 'invalid_name', 'a name nobody sees'), ($q$pg_temp.add('a2', 10, p_own => repeat('n', 101))$q$, 'invalid_name', 'a name of 101 characters'),
  ($q$pg_temp.add('a2', 10, p_own => E'Canary\nIndex')$q$, 'invalid_name', 'a line break in the name'),
  ($q$pg_temp.add('a2', 10, p_value => null)$q$, 'invalid_value', 'no value'), ($q$pg_temp.add('a2', 10, p_value => '')$q$, 'invalid_value', 'an empty value'), ($q$pg_temp.add('a2', 10, p_value => repeat('1', 101))$q$, 'invalid_value', 'a value of 101 characters'),
  ($q$pg_temp.add('a2', 10, p_norm => 'NaN')$q$, 'invalid_value', 'a number that is none'), ($q$pg_temp.add('a2', 10, p_norm => 1e15)$q$, 'invalid_value', 'a number of 1e15'), ($q$pg_temp.add('a2', 10, p_norm => 0.1234567)$q$, 'invalid_value', 'seven decimals'),
  ($q$pg_temp.add('a2', 10, p_own => 'Canary', p_value => '12 mg')$q$, 'invalid_value', 'a number with words for an own test'),
  ($q$pg_temp.add('a2', 10, p_unit => repeat('u', 51))$q$, 'invalid_unit', 'a unit of 51 characters'), ($q$pg_temp.add('a2', 10, p_nunit => E'mg\tdL')$q$, 'invalid_unit', 'a tab in the unit'),
  ($q$pg_temp.add('a2', 10, p_low => 201)$q$, 'invalid_range', 'a range the wrong way round'), ($q$pg_temp.add('a2', 10, p_range => null)$q$, 'invalid_range', 'limits with no printed range'),
  ($q$pg_temp.add('a2', 10, p_page => null)$q$, 'invalid_page', 'no page'), ($q$pg_temp.add('a2', 10, p_page => 2)$q$, 'invalid_page', 'a page the report does not have'),
  ($q$pg_temp.call('a2', format('select public.add_reading(null, %L, 1, %L, null, %L, %L, 1, %L, null, null, null)', pg_temp.id('d3'), 'CHOL', '1', 'mg/dL', 'mg/dL'))$q$, 'bad_request', 'no id'),
  ($q$pg_temp.call('a2', format('select public.add_reading(%L, %L, 1, %L, %L, %L, %L, 1, %L, null, null, null)', pg_temp.vid(10), pg_temp.id('d3'), 'CHOL', 'Canary', '1', 'mg/dL', 'mg/dL'))$q$, 'invalid_name', 'a listed and an own test at once');
create temp table before as select pg_temp.counts() c;
select is(pg_temp.q('select ' || q), word, 'STORY-125 refused: ' || label) from bad order by n;
select is(pg_temp.counts() || ' ' || pg_temp.row(10), c || ' none', 'STORY-125 none of them left anything behind') from before;
update public.documents set deleted_at = now() where id = pg_temp.id('d3');
select is(pg_temp.add('a2', 10), 'not_allowed', 'STORY-125 a report in Trash takes no value');
update public.documents set deleted_at = null, status = 'uploading' where id = pg_temp.id('d3');
select is(pg_temp.add('a2', 10), 'not_allowed', 'STORY-125 nor does one that is still being stored');
update public.documents set status = 'ready' where id = pg_temp.id('d3');

-- ---------- the call sent twice: the reply was lost
create temp table once as select pg_temp.counts() c;
select is(pg_temp.add('a2', 1) || ' ' || (pg_temp.counts() = c), 'ok true', 'STORY-125 sent again: it is there once') from once;
select is(pg_temp.add('a2', 1, p_value => '183', p_norm => 183) || ' ' || pg_temp.add('a1', 1) || ' ' || (pg_temp.counts() = c), 'changed_meanwhile changed_meanwhile true', 'STORY-125 other content, or another person, with an id that is taken: refused') from once;
select is(pg_temp.add('a2', 1, 'd4'), 'not_allowed', 'STORY-125 the id of a value of another report');
select pg_temp.mk(20, 'd3', 'pending');
select is(pg_temp.add('a2', 20) || ' ' || split_part(pg_temp.row(20), '|', 2), 'changed_meanwhile pending', 'STORY-125 the id of a value the app read: it is not replaced');

-- ---------- history and activity
select is(pg_temp.q(format($$select concat_ws('|', action, before::text, after->>'value_original', after->>'marker_code', after->>'ref_range_text', after->>'doc_date', actor_account_id = %L, coalesce(reason_code, 'no reason')) from public.change_history where lab_value_id = %L$$, pg_temp.id('a2'), pg_temp.vid(1))),
  'add_reading|{}|182|CHOL|125 - 200|2026-01-10|t|no reason', 'STORY-125 the history says what was typed, by whom; there was nothing before');
select is(pg_temp.entries(1), '1', 'STORY-125 one entry');
select is((select count(*) from public.activity_log where document_id = pg_temp.id('d3') and actor_account_id = pg_temp.id('a2') and action = 'edit'), 3::bigint, 'STORY-125 one activity entry for each value');
select is(pg_temp.q($$select count(*) from public.activity_log l where l::text ilike '%canary%'$$), '0', 'STORY-125 the activity log never holds a name');
select is(pg_temp.q($$select coalesce(nullif(current_setting('app.change_reason', true), ''), 'empty')$$), 'empty', 'STORY-125 no permission stays behind for another write');

-- ---------- it is a value like the others
select is(pg_temp.qa('a3', format('select count(*) from public.chart_values(%L) where id in (%L, %L)', pg_temp.id('c7'), pg_temp.vid(1), pg_temp.vid(2))), '2', 'STORY-125 the family sees it in Trends');
select is(pg_temp.qa('a5', format('select count(*) from public.lab_values where id = %L', pg_temp.vid(1))), '0', 'STORY-125 another family does not see it');
select is(pg_temp.correct('a2', 1, 0, '192', 'typed_wrong') || ' ' || split_part(pg_temp.row(1), '|', 1) || ' ' || split_part(pg_temp.row(1), '|', 5), 'ok manual 192', 'STORY-125 it can be corrected, with a reason, and stays "typed by hand"');
select is(pg_temp.add('a2', 1), 'changed_meanwhile', 'STORY-125 the old call sent again after that does not bring the old number back');
set local role service_role;
select is(public.erase_reading(pg_temp.vid(2), pg_temp.id('c7'), 'data_request') is not null, true, 'STORY-125 (removal on request)');
reset role;
select is(pg_temp.q(format('select count(*) from public.lab_values where id = %L and own_test_name is null and value_original is null', pg_temp.vid(2))) || '/' ||
          pg_temp.q(format('select count(*) from public.change_history where lab_value_id = %L and (before is not null or after is not null)', pg_temp.vid(2))), '1/0', 'STORY-125 a removal on request empties it');

-- ---------- one way in
select is(pg_temp.call('a2', format('insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status) values (%L, %L, 1, %L, %L, %L)', pg_temp.id('d3'), pg_temp.id('c7'), '', 'manual', s)) like 'new row violates row-level security%', true,
  'STORY-125 no direct insert of a typed value, ' || s) from unnest(array['pending', 'confirmed']) s;

-- ---------- the hourly limit every edit shares
delete from public.rate_limit_hits;
create function pg_temp.hammer() returns text language plpgsql as $f$
declare r text;
begin
  for i in 1..620 loop
    r := pg_temp.add('a2', 3000 + i);
    if r <> 'ok' then return i || ':' || r; end if;
  end loop;
  return 'never';
end $f$;
select is(pg_temp.hammer(), '601:rate_limited', 'STORY-125 after 600 in an hour the next is refused');

select * from finish();
rollback;
