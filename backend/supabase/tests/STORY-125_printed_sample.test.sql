-- STORY-125, ADR-014 part 5: the sample the paper names at a row is kept as one code, comes with the names for Trends, and a value typed by hand takes that of the rows on its page. Synthetic data only.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

select col_type_is('public', 'lab_values', 'printed_sample', 'text', 'STORY-125 the sample is a text column');
select col_is_null('public', 'lab_values', 'printed_sample', 'STORY-125 it may be empty, as it is for every earlier value');
select is(has_column_privilege(r, 'public.lab_values', 'printed_sample', 'UPDATE'), false, 'STORY-125 ' || r || ' cannot change the sample') from unnest(array['anon', 'authenticated', 'service_role']) r;
select is(has_function_privilege(r, 'public.own_test_names(uuid)', 'execute'), r = 'authenticated', 'STORY-125 ' || r || ' and own_test_names') from unnest(array['anon', 'authenticated']) r;

-- ---------- the app's own reading sends it
update public.documents set status = 'uploading' where id = pg_temp.id('d3');
create function pg_temp.ins(n int, p_sample text, p_page int default 1) returns text language sql as $f$
  select pg_temp.call('a2', format('insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, value_original, unit_original, origin, verification_status, printed_name, printed_sample)
    values (%L, %L, %L, %L, ''Synthetic row'', ''12'', ''zz/mL'', ''parser'', ''pending'', ''Canary Index'', %L)', pg_temp.vid(n), pg_temp.id('d3'), pg_temp.id('c7'), p_page, p_sample)) $f$;
create function pg_temp.sample(n int) returns text language sql as $f$ select coalesce(printed_sample, 'null') from public.lab_values where id = pg_temp.vid(n) $f$;
insert into public.document_pages (document_id, page_no) select pg_temp.id('d3'), g from generate_series(2, 5) g;
select is(pg_temp.ins(1, 'blood') || ' ' || pg_temp.sample(1), 'ok blood', 'STORY-125 the code is stored as sent');
select is(pg_temp.ins(2, null) || ' ' || pg_temp.sample(2), 'ok null', 'STORY-125 an installed app that does not send it still uploads');
select is(pg_temp.ins(3, 'a_fluid_of_a_later_version', 5), 'ok', 'STORY-125 a code this server never heard of does not stop an upload');
select is(pg_temp.ins(10, v), 'invalid_value', 'STORY-125 refused: ' || l) from (values ('Urine, 24 h', 'words of a report'), ('', 'an empty code'), (repeat('x', 41), 'a code of 41 letters')) t (v, l);
select is(pg_temp.ins(4, 'none') || pg_temp.ins(5, 'urine', 2) || pg_temp.ins(6, 'urine', 2) || pg_temp.ins(7, 'urine', 3) || pg_temp.ins(8, 'none', 3), 'okokokokok', '(setup) page 1 blood, page 2 urine, page 3 both, page 4 nothing read');
update public.documents set status = 'ready' where id = pg_temp.id('d3');

-- ---------- a person's save leaves it, and the names for Trends bring it
select is(pg_temp.call('a2', format('select public.save_own_test(%L, null, %L, %L, %L, null, null, null)', pg_temp.vid(n), 'Canary Index', '12', 'zz/mL')), 'ok', '(setup) the same name is kept for a row of ' || s) from (values (1, 'blood'), (5, 'urine')) t (n, s);
select is(pg_temp.qa('a3', format('select string_agg(own_test_name || %L || printed_sample, %L order by printed_sample) from public.own_test_names(%L)', ':', ' ', pg_temp.id('c7'))), 'Canary Index:blood Canary Index:urine', 'STORY-125 the same name in two samples comes with two samples');
select is(pg_temp.qa('a5', format('select count(*) from public.own_test_names(%L)', pg_temp.id('c7'))), '0', 'STORY-125 another family gets nothing');

-- ---------- typed by hand: the sample of the rows on that page
create function pg_temp.typed(n int, p_page int, p_doc text default 'd3', p_marker text default null) returns text language sql as $f$
  select pg_temp.call('a2', format('select public.add_reading(%L, %L, %s, %L, %L, ''12'', ''zz/mL'', 12, ''zz/mL'', null, null, null)', pg_temp.vid(n), pg_temp.id(p_doc), p_page, p_marker, case when p_marker is null then 'Canary Ratio' end)) || ' ' || pg_temp.sample(n) $f$;
select is(pg_temp.typed(21, 1), 'ok blood', 'STORY-125 typed on a page of blood');
select is(pg_temp.typed(22, 2), 'ok urine', 'STORY-125 typed on a page of urine: it does not go into the trend of blood');
select is(pg_temp.typed(23, 3), 'ok unclear', 'STORY-125 typed on a page with two samples: unclear');
select is(pg_temp.typed(24, 4), 'ok unclear', 'STORY-125 typed on a page the app could not read, in a report with urine: unclear');
select is(pg_temp.typed(25, 1, 'd4'), 'ok null', 'STORY-125 typed in a report of which no sample is known: not known');
select is(pg_temp.typed(26, 2, p_marker => 'CHOL'), 'ok null', 'STORY-125 a test of the list needs none');

select * from finish();
rollback;
