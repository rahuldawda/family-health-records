-- STORY-125, the five low findings of the security review of 1 Jan 2027: a call sent again is the same only when everything that is stored is the same (L1); the code of a listed test has the form of a
-- code (L2); nothing unseen in a name (L3); the number of an own test always follows from its text (L4); a result has something to read (L5). Synthetic data only; the test names are invented.
begin;
select no_plan();
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
\ir fixtures/trash_docs.psql
\ir fixtures/corrections.psql

create function pg_temp.row(n int) returns text language sql as $f$
  select coalesce((select concat_ws('|', verification_status, coalesce(own_test_name, '-'), coalesce(marker_code, '-'), coalesce(value_original, '-'), coalesce(value_normalised::text, '-'), coalesce(unit_normalised, '-'),
                   coalesce(ref_low::text, '-'), coalesce(ref_high::text, '-'), 'p' || page_no, 'v' || version) from public.lab_values where id = pg_temp.vid(n)), 'none') $f$;
create function pg_temp.counts() returns text language sql as $f$
  select (select count(*) from public.lab_values) || '/' || (select count(*) from public.change_history) || '/' || (select count(*) from public.activity_log) $f$;
create function pg_temp.add(n int, p_marker text default 'CHOL', p_own text default null, p_value text default '182', p_norm numeric default 182, p_nunit text default 'mg/dL', p_low numeric default 125,
                            p_high numeric default 200, p_page int default 1) returns text language sql as $f$
  select pg_temp.call('a2', format('select public.add_reading(%L::uuid, %L::uuid, %L::integer, %L, %L, %L, %L, %L::numeric, %L, %L, %L::numeric, %L::numeric)', pg_temp.vid(n), pg_temp.id('d3'), p_page,
                                   case when p_own is null then p_marker end, p_own, p_value, 'mg/dL', p_norm, p_nunit, '125 - 200', p_low, p_high)) $f$;
create function pg_temp.own(n int, p_name text default 'Canary Index', p_value text default '9', p_version int default 0, p_code text default null) returns text language sql as $f$
  select pg_temp.call('a2', format('select public.save_own_test(%L::uuid, %s, %L, %L, %L, null, null, null, %L)', pg_temp.vid(n), p_version, p_name, p_value, 'zz/mL', p_code)) $f$;
create function pg_temp.fix(n int, p_version int, p_value text, p_norm text, p_marker text, p_unit text default 'zz/mL') returns text language sql as $f$
  select pg_temp.call('a2', format('select public.correct_reading(%L::uuid, %s, %L, %L, %L::numeric, %L, %L, %L)', pg_temp.vid(n), p_version, p_value, p_unit, p_norm, p_unit, p_marker, 'read_wrong')) $f$;
-- one answer in a batch: 'ok:<version>' or the code
create function pg_temp.one(n int, p jsonb) returns text language plpgsql as $f$
declare r jsonb; m text;
begin
  perform pg_temp.act(pg_temp.id('a2'));
  r := public.answer_readings(pg_temp.id('d3'), jsonb_build_array(jsonb_build_object('id', pg_temp.vid(n), 'version', 0) || p)) -> 0;
  reset role; perform set_config('request.jwt.claims', '', true);
  return case when (r->>'ok')::boolean then 'ok:' || (r->>'version') else r->>'code' end;
exception when others then get stacked diagnostics m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return 'CALL ' || m; end $f$;
create function pg_temp.ldl(p_more jsonb default '{}') returns jsonb language sql as $f$
  select jsonb_build_object('answer', 'change', 'marker_code', 'LDL', 'value_original', '9', 'unit_original', 'mg/dL', 'value_normalised', 9, 'unit_normalised', 'mg/dL', 'ref_range_text', '2 - 5', 'ref_low', 2, 'ref_high', 5) || p_more $f$;
create function pg_temp.mine(p_more jsonb default '{}') returns jsonb language sql as $f$
  select jsonb_build_object('answer', 'own', 'own_test_name', 'Canary Index', 'value_original', '9', 'unit_original', 'zz/mL', 'ref_range_text', '2 - 5', 'ref_low', 2, 'ref_high', 5) || p_more $f$;
select pg_temp.mk(n, 'd3', 'pending') from generate_series(1, 40) n;
insert into public.document_pages (document_id, page_no) values (pg_temp.id('d3'), 2);

-- ---------- L1: sent again with anything else than what was stored
select is(pg_temp.one(1, pg_temp.ldl()) || ' ' || pg_temp.one(2, pg_temp.mine()) || ' ' || pg_temp.one(3, pg_temp.ldl() - 'ref_range_text' - 'ref_low' - 'ref_high') || ' ' || pg_temp.add(101), 'ok:1 ok:1 ok:1 ok', '(setup) the first time');
create temp table once as select pg_temp.counts() || ' ' || pg_temp.row(1) || ' ' || pg_temp.row(2) || ' ' || pg_temp.row(3) || ' ' || pg_temp.row(101) c;
select is(pg_temp.one(1, pg_temp.ldl()) || ' ' || pg_temp.one(2, pg_temp.mine()) || ' ' || pg_temp.one(3, pg_temp.ldl() - 'ref_range_text' - 'ref_low' - 'ref_high') || ' ' || pg_temp.add(101), 'ok:1 ok:1 ok:1 ok', 'STORY-125 L1 the same call again is still "saved"');
select is(pg_temp.one(1, pg_temp.ldl('{"value_normalised": 9.0, "ref_high": 5.00}')), 'ok:1', 'STORY-125 L1 a number is compared as a number');
select is(pg_temp.one(1, pg_temp.ldl(x)), 'changed_meanwhile', 'STORY-125 L1 a listed test, sent again with ' || l)
  from (values ('{"value_normalised": 348}'::jsonb, 'another number'), ('{"value_normalised": null}', 'no number'), ('{"unit_normalised": "mmol/L"}', 'another unit of the number'), ('{"ref_low": 1}', 'another lower limit'), ('{"ref_high": 50}', 'another upper limit'), ('{"ref_high": null}', 'no upper limit')) t (x, l);
select is(pg_temp.one(2, pg_temp.mine(x)), 'changed_meanwhile', 'STORY-125 L1 an own test, sent again with ' || l)
  from (values ('{"ref_low": 1}'::jsonb, 'another lower limit'), ('{"ref_high": 50}', 'another upper limit'), ('{"unit_original": "zz/L"}', 'another unit')) t (x, l);
select is(r, 'changed_meanwhile', 'STORY-125 L1 a typed value, sent again with ' || l)
  from (values (pg_temp.add(101, p_norm => 1820), 'another number'), (pg_temp.add(101, p_nunit => 'mmol/L'), 'another unit of the number'), (pg_temp.add(101, p_low => 1), 'another lower limit'), (pg_temp.add(101, p_high => 500), 'another upper limit'), (pg_temp.add(101, p_page => 2), 'another page')) t (r, l);
select is(pg_temp.counts() || ' ' || pg_temp.row(1) || ' ' || pg_temp.row(2) || ' ' || pg_temp.row(3) || ' ' || pg_temp.row(101), c, 'STORY-125 L1 and nothing changed') from once;

-- ---------- L2: the form of a code, in every way in. The list itself is the app's dictionary (ADR-014)
create temp table code (n serial, v text, l text);
insert into code (v, l) values ('{"a": 1}', 'an object'), ('Canary Index', 'words of a report'), ('', 'empty'), (repeat('M', 41), '41 letters'), (E'CHOL\n', 'a line break'), ('कैनरी', 'another script');
select is(pg_temp.add(110 + n, p_marker => v), 'invalid_name', 'STORY-125 L2 add_reading: ' || l) from code order by n;
select is(pg_temp.one(4, pg_temp.ldl(jsonb_build_object('marker_code', v))), 'invalid_value', 'STORY-125 L2 answer_readings: ' || l) from code order by n;
select is(pg_temp.one(4, pg_temp.ldl('{"marker_code": {"a": 1}}')), 'invalid_value', 'STORY-125 L2 answer_readings: an object that is not text');
select is(pg_temp.fix(4, 0, '9', '9', v), 'invalid_value', 'STORY-125 L2 correct_reading: ' || l) from code order by n;
select is(pg_temp.patch('a2', 4, format('marker_code = %L, verification_status = ''confirmed''', v)), 'invalid_value', 'STORY-125 L2 a direct write: ' || l) from code where l <> '41 letters' order by n;   -- up to 100 letters there: STORY-059
select is(pg_temp.row(4) || ' ' || pg_temp.entries(4), 'pending|-|CHOL|1820|1820|mg/dL|-|-|p1|v0 0', 'STORY-125 L2 and the value is as it was');
update public.documents set status = 'uploading' where id = pg_temp.id('d3');
create function pg_temp.ins(n int, p_marker text, p_name text default null) returns text language sql as $f$
  select pg_temp.call('a2', format('insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, value_original, origin, verification_status, marker_code, printed_name, printed_heading)
    values (%L, %L, %L, 1, ''Synthetic row'', ''12'', ''parser'', ''pending'', %L, %L, %L)', pg_temp.vid(n), pg_temp.id('d3'), pg_temp.id('c7'), p_marker, p_name, p_name)) $f$;
select is(pg_temp.ins(120 + n, v), 'invalid_value', 'STORY-125 L2 the app''s own reading: ' || l) from code where l <> '41 letters' order by n;   -- up to 100 letters there: STORY-108
select is(pg_temp.ins(130, 'CHOL') || pg_temp.ins(131, null) || pg_temp.ins(132, 'A.code-of_a.later.version'), 'okokok', 'STORY-125 L2 a code of the list, no code, and a code this server never heard of are taken');
-- what the paper prints is cleaned, so that one soft hyphen does not stop an upload
select is(pg_temp.ins(133, null, U&'Cana\00ADry \200EIndex\2028'), 'ok', 'STORY-125 L3 a printed name with characters nobody sees does not stop an upload');
select is((select printed_name || '|' || printed_heading from public.lab_values where id = pg_temp.vid(133)), 'Canary Index|Canary Index', 'STORY-125 L3 and is kept without them');
update public.documents set status = 'ready' where id = pg_temp.id('d3');

-- ---------- L3: a typed name
create temp table unseen (n serial, c text, l text);
insert into unseen (c, l) values (U&'\200E', 'U+200E left-to-right mark'), (U&'\200F', 'U+200F right-to-left mark'), (U&'\061C', 'U+061C Arabic letter mark'), (U&'\2028', 'U+2028 line separator'), (U&'\2029', 'U+2029 paragraph separator'),
  (U&'\202E', 'U+202E override'), (U&'\2067', 'U+2067 isolate'), (U&'\00AD', 'U+00AD soft hyphen'), (U&'\034F', 'U+034F grapheme joiner'), (U&'\180E', 'U+180E'), (U&'\200B', 'U+200B zero width space'), (U&'\2060', 'U+2060 word joiner'),
  (U&'\2064', 'U+2064'), (U&'\206F', 'U+206F'), (U&'\3164', 'U+3164 filler'), (U&'\FE0F', 'U+FE0F variation mark'), (U&'\FEFF', 'U+FEFF'), (U&'\FFF9', 'U+FFF9'), (U&'\+0E0041', 'U+E0041 tag'), (E'\u0085', 'U+0085');
select is(pg_temp.own(5, 'Canary ' || c || 'Index'), 'invalid_name', 'STORY-125 L3 save_own_test: ' || l) from unseen order by n;
select is(pg_temp.one(5, pg_temp.mine(jsonb_build_object('own_test_name', 'Canary ' || c || 'Index'))), 'invalid_name', 'STORY-125 L3 answer_readings: ' || l) from unseen order by n;
select is(pg_temp.add(140 + n, p_own => 'Canary ' || c || 'Index'), 'invalid_name', 'STORY-125 L3 add_reading: ' || l) from unseen order by n;
select is(pg_temp.state(format('update public.lab_values set marker_code = null, own_test_name = %L where id = %L', 'Canary ' || c || 'Index', pg_temp.vid(5))), '23514', 'STORY-125 L3 the table: ' || l) from unseen order by n;
select is(pg_temp.own(5, v), 'invalid_name', 'STORY-125 L3 only ' || l || ': no name') from (values (U&'\200C\200D', 'joiners'), (U&'\00A0\3000', 'wide spaces')) t (v, l);
-- joiners are spelling in Indian scripts; other letters and signs of names are untouched
select is(pg_temp.own(n, v) || ' ' || split_part(pg_temp.row(n), '|', 2), 'ok ' || v, 'STORY-125 L3 taken as typed: ' || l)
  from (values (6, U&'\0915\094D\200D\0937 \091C\093E\0901\091A', 'a Hindi name with a joiner'), (7, U&'\0D28\0D4D\200D \0C95\0CCD\200C\0CB7', 'Malayalam and Kannada with joiners'), (8, 'விதி பரிசோதனை', 'Tamil'), (9, U&'\03B2-2 Canary (Gl. 50%) #', 'Greek letters and signs')) t (n, v, l);

-- ---------- L4: what is right for an own test: its number is the one in its text, whoever writes it
select is(pg_temp.own(20) || ' ' || pg_temp.row(20), 'ok confirmed|Canary Index|-|9|9|zz/mL|-|-|p1|v1', '(setup) an own test');
create temp table own20 as select pg_temp.counts() || ' ' || pg_temp.row(20) c;
select is(pg_temp.fix(20, 1, v, n, null), 'not_allowed', 'STORY-125 L4 correct_reading without a test does not change an own test: ' || l)
  from (values ('9', '900', 'another number than the text'), ('10', '10', 'even when the two agree'), ('9', null, 'the number taken away')) t (v, n, l);
select is(pg_temp.patch('a2', 20, 'value_normalised = 900'), 'reason_required', 'STORY-125 L4 nor does a direct write');
select is(pg_temp.counts() || ' ' || pg_temp.row(20), c, 'STORY-125 L4 nothing changed, and no history entry says it did') from own20;
select is(pg_temp.own(20, p_value => '10', p_version => 1, p_code => 'read_wrong') || ' ' || pg_temp.row(20), 'ok confirmed|Canary Index|-|10|10|zz/mL|-|-|p1|v2', 'STORY-125 L4 save_own_test changes it, and the number follows from the text');
select is(pg_temp.fix(20, 2, '182', '182', 'CHOL', 'mg/dL') || ' ' || pg_temp.row(20), 'ok confirmed|-|CHOL|182|182|mg/dL|-|-|p1|v3', 'STORY-125 L4 correct_reading still gives it a test of the list, and the own name goes');
select is((select count(*) from public.lab_values where own_test_name is not null and value_normalised is distinct from app.typed_number(value_original)), 0::bigint, 'STORY-125 L4 no own test holds another number than its text');

-- ---------- L5: a result with nothing to read
create temp table nil (n serial, v text, l text);
insert into nil (v, l) values (' ', 'a space'), (U&'\00A0', 'a no-break space'), (U&'\200B', 'a zero width space'), (U&' \3000\200D ', 'wide space and joiner');
select is(pg_temp.add(170 + n, p_value => v, p_norm => null, p_nunit => null), 'invalid_value', 'STORY-125 L5 add_reading, a listed test: ' || l) from nil order by n;
select is(pg_temp.add(180 + n, p_own => 'Canary Index', p_value => v), 'invalid_value', 'STORY-125 L5 add_reading, an own test: ' || l) from nil order by n;
select is(pg_temp.one(21, pg_temp.ldl(jsonb_build_object('value_original', v))), 'invalid_value', 'STORY-125 L5 answer_readings: ' || l) from nil order by n;
select is(pg_temp.fix(21, 0, v, null, 'CHOL'), 'invalid_value', 'STORY-125 L5 correct_reading: ' || l) from nil order by n;
select is(pg_temp.row(21), 'pending|-|CHOL|1820|1820|mg/dL|-|-|p1|v0', 'STORY-125 L5 the value is as it was');
select is((select count(*) from public.lab_values where id between pg_temp.vid(111) and pg_temp.vid(116) or id between pg_temp.vid(121) and pg_temp.vid(126) or id between pg_temp.vid(140) and pg_temp.vid(190)), 0::bigint, 'STORY-125 none of the refused values was stored');

select * from finish();
rollback;
