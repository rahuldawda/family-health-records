-- STORY-125, ADR-014 part 2: the printed name, the heading and the reason why a value waits are kept with the value, written once by the app's own reading. Synthetic data only.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

create temp table col (c text);
insert into col values ('printed_name'), ('printed_heading'), ('wait_reason');
select col_type_is('public', 'lab_values', c, 'text', 'STORY-125 ' || c || ' is a text column') from col;
select col_is_null('public', 'lab_values', c, 'STORY-125 ' || c || ' may be empty, as it is for every earlier value') from col;
select is(has_column_privilege(r, 'public.lab_values', c, 'UPDATE'), false, 'STORY-125 ' || r || ' cannot change ' || c) from unnest(array['anon', 'authenticated', 'service_role']) r, col;

-- an open upload of the caregiver for the managed person
update public.documents set status = 'uploading' where id = pg_temp.id('d3');
-- one insert as the app does it: 'ok', or the refusal
create function pg_temp.ins(n int, p_name text, p_heading text, p_why text, p_account text default 'a2') returns text language sql as $f$
  select pg_temp.call(p_account, format('insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, value_original, origin, verification_status, printed_name, printed_heading, wait_reason)
    values (%L, %L, %L, 1, ''Synthetic row'', ''12'', ''parser'', ''pending'', %L, %L, %L)', pg_temp.vid(n), pg_temp.id('d3'), pg_temp.id('c7'), p_name, p_heading, p_why)) $f$;
create function pg_temp.why(n int) returns text language sql as $f$
  select coalesce(printed_name, '-') || '|' || coalesce(printed_heading, '-') || '|' || coalesce(wait_reason, '-') from public.lab_values where id = pg_temp.vid(n) $f$;

select is(pg_temp.ins(1, 'Canary Index', 'Canary panel', 'name_unknown') || ' ' || pg_temp.why(1), 'ok Canary Index|Canary panel|name_unknown', 'STORY-125 the three are stored as sent');
select is(pg_temp.ins(2, null, null, null) || ' ' || pg_temp.why(2), 'ok -|-|-', 'STORY-125 an installed app that does not send them still uploads, and nothing is made up');
select is(pg_temp.ins(3, repeat('n', 200), repeat('h', 200), 'a_reason_of_a_later_version'), 'ok', 'STORY-125 200 characters fit, and a reason this server never heard of does not stop an upload');
select is(pg_temp.ins(4, 'Canary', null, 'two_people', 'a4') in ('ok'), false, 'STORY-125 a viewer adds nothing, as before');

-- refusals: a fixed word, before the table's own check could quote the row
select is(pg_temp.ins(10, a, b, c), 'invalid_value', 'STORY-125 refused: ' || l) from (values
  (repeat('n', 201), null, null, 'a name of 201 characters'), (null, repeat('h', 201), null, 'a heading of 201 characters'), (E'Canary\nIndex', null, null, 'a line break in the name'),
  (null, U&'Canary\202Epanel', null, 'a direction character in the heading'), (null, null, 'Canary Index', 'words of a report where the code belongs'), (null, null, '', 'an empty code'),
  (null, null, repeat('x', 41), 'a code of 41 letters')) t (a, b, c, l);
select is(pg_temp.q(format('update public.lab_values set wait_reason = %L where id = %L returning 1', 'Not A Code', pg_temp.vid(1))), 'error:23514', 'STORY-125 the table refuses such a code too (owner SQL)');

-- ---------- a person's answer leaves them: they say what the paper prints and why the app asked
update public.documents set status = 'ready' where id = pg_temp.id('d3');
select is(pg_temp.patch('a2', 1, $$verification_status = 'confirmed'$$) || ' ' || pg_temp.why(1), 'ok Canary Index|Canary panel|name_unknown', 'STORY-125 confirming a value keeps them');
select is(pg_temp.patch('a2', 2, format('%I = %L', c, 'canary')) like 'permission denied%', true, 'STORY-125 no direct write of ' || c) from col;
select is(pg_temp.qa('a3', format('select count(*) from public.lab_values where id = %L and printed_name = %L', pg_temp.vid(1), 'Canary Index')), '1', 'STORY-125 the family reads them with the value');
select is(pg_temp.qa('a5', format('select count(*) from public.lab_values where id = %L', pg_temp.vid(1))), '0', 'STORY-125 another family does not');
select is(pg_temp.q($$select (select count(*) from public.activity_log l where l::text ilike '%canary%') + (select count(*) from public.change_history h where h::text ilike '%canary%')$$), '0', 'STORY-125 neither the activity log nor the history holds them');

-- ---------- a removal on request empties the printed texts
set local role service_role;
select is(public.erase_reading(pg_temp.vid(1), pg_temp.id('c7'), 'data_request') is not null, true, 'STORY-125 (removal on request)');
reset role;
select is(pg_temp.why(1), '-|-|name_unknown', 'STORY-125 name and heading are gone; the code says nothing about anybody');

select * from finish();
rollback;
