-- STORY-117 (OD-036, OD-040) AC1, 2, 5, 6: the server switch is ON after the migrations; a value that passes every check of the gate goes into the chart without a person, a value
-- that fails one waits, the switch can be turned off, and nothing stored earlier is moved. Synthetic data only.
begin;
select plan(32);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;

-- AC1: nothing else is changed before this: no statement of this file has touched the switch
select is((select auto_accept_enabled from app.settings), true, 'STORY-117 AC1 the server switch is on after all migrations');

-- d3 (P_X = c7) is an open upload with a text-layer page 1; page 2 is read from a picture. d4 will be a photo, d1 handwritten, d2 a discharge summary.
update public.documents set doc_type = 'lab_report', doc_date = date '2026-01-15' where id in (pg_temp.id('d1'), pg_temp.id('d3'), pg_temp.id('d4'));
update public.documents set doc_type = 'discharge_summary' where id = pg_temp.id('d2');
update public.documents set mime_type = 'image/jpeg' where id = pg_temp.id('d4');
update public.documents set is_handwritten = true where id = pg_temp.id('d1');
insert into public.document_pages (document_id, page_no, text_source) values (pg_temp.id('d3'), 2, 'ocr');

-- one value saved by the signed-in owner as the apps save it: 'status|reason', or the SQLSTATE. `tag` names the row in raw_text, the other arguments are the one thing that differs.
create function pg_temp.save(tag text, p_doc text default 'd3', p_profile text default 'c7', p_page int default 1, p_marker text default '2093-3', p_text text default '187',
                             p_value numeric default 187, p_unit text default 'mg/dL', p_confidence real default 1) returns text language plpgsql as $f$
declare r text; s text;
begin
  perform pg_temp.act(pg_temp.id('a1'));
  begin
    insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status, marker_code, value_original, unit_original, value_normalised, unit_normalised, confidence)
      values (pg_temp.id(p_doc), pg_temp.id(p_profile), p_page, tag, 'parser', 'auto_accepted', p_marker, p_text, p_unit, p_value, p_unit, p_confidence)
      returning verification_status || '|' || coalesce(source_summary->>'auto_accept_downgrade', '-') into r;
  exception when others then get stacked diagnostics s = returned_sqlstate; r := s; end;
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
end $f$;
-- is the row with this tag in the chart of its person, as the apps ask for it
create function pg_temp.charted(tag text) returns boolean language plpgsql as $f$
declare v_id uuid; v_profile uuid; r boolean;
begin
  select id, profile_id into v_id, v_profile from public.lab_values where raw_text = tag;
  perform pg_temp.act(pg_temp.id('a1'));
  select exists (select 1 from public.chart_values(v_profile) c where c.id = v_id) into r;
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
end $f$;

-- ---------- AC1 and AC2: saved while the report is being uploaded
select is(pg_temp.save('sure'), 'auto_accepted|-', 'STORY-117 AC1 a value that passes every check is stored as auto_accepted');
select is(pg_temp.save('floor', p_confidence => 0.99), 'auto_accepted|-', 'STORY-117 AC1 and at the confidence floor');
create temp table doubts (tag text, got text, want text);
insert into doubts values
  ('photo', pg_temp.save('photo', 'd4'), 'source_not_digital'),
  ('handwritten', pg_temp.save('handwritten', 'd1', 'c3'), 'source_not_digital'),
  ('picture page', pg_temp.save('picture page', p_page => 2), 'no_text_layer'),
  ('no marker', pg_temp.save('no marker', p_marker => null), 'no_marker'),
  ('no value', pg_temp.save('no value', p_value => null), 'no_value'),
  ('no unit', pg_temp.save('no unit', p_unit => null), 'no_unit'),
  ('inequality', pg_temp.save('inequality', p_text => '< 5', p_value => 5), 'inequality'),
  ('low confidence', pg_temp.save('low confidence', p_confidence => 0.98), 'low_confidence'),
  ('no confidence', pg_temp.save('no confidence', p_confidence => null), 'low_confidence'),
  ('not a lab report', pg_temp.save('not a lab report', 'd2', 'c3'), 'not_lab_report');
select is(got, 'pending|' || want, 'STORY-117 AC2 ' || tag || ': waits for a person') from doubts;
update public.documents set status = 'ready' where id in (select document_id from public.lab_values);

select ok(pg_temp.charted('sure'), 'STORY-117 AC1 chart_values returns it, with no other step');
select ok(pg_temp.charted('floor'), 'STORY-117 AC1 and the one at the floor');
select ok(not pg_temp.charted(tag), 'STORY-117 AC2 ' || tag || ': is in no chart') from doubts;

-- ---------- AC5: the service role turns it off, without an app update
select lives_ok($$set local role service_role; update app.settings set auto_accept_enabled = false; reset role$$, 'STORY-117 AC5 the service role turns the switch off');
reset role;
update public.documents set status = 'uploading' where id = pg_temp.id('d3');
select is(pg_temp.save('after off'), 'pending|switch_off', 'STORY-117 AC5 a new value waits');
update public.documents set status = 'ready' where id = pg_temp.id('d3');
select ok(not pg_temp.charted('after off'), 'STORY-117 AC5 and is in no chart');
select is((select verification_status from public.lab_values where raw_text = 'sure'), 'auto_accepted', 'STORY-117 AC5 a value accepted before stays auto_accepted: drawn as unverified');
select ok(pg_temp.charted('sure'), 'STORY-117 AC5 and stays in the chart');

-- ---------- AC6: the switch goes on again: what was stored while it was off stays where it is (the statement of the switch-on migration)
update app.settings set auto_accept_enabled = true;
select is((select verification_status from public.lab_values where raw_text = 'after off'), 'pending', 'STORY-117 AC6 a value stored while the switch was off stays in "Values to check"');
select ok(not pg_temp.charted('after off'), 'STORY-117 AC6 and is in no chart');

select * from finish();
rollback;
