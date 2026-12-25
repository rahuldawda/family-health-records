-- STORY-108 (S5-A12), final security review L-b, M-C, L-c (migration 20261222107000) and the switch: what a signed-in client may put into lab_values, and giving an upload up. Synthetic data only.
begin;
select plan(20);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
select is((select auto_accept_enabled from app.settings), true, 'STORY-117 OD-040 the switch is on after migration 20261222110000');
-- the switch on for the rest of this file, so that each check is proved by itself
update app.settings set auto_accept_enabled = true;
update public.documents set doc_type = 'lab_report', doc_date = date '2026-03-12' where id = pg_temp.id('d3');
insert into public.document_pages (document_id, page_no, text_source) values (pg_temp.id('d3'), 1, 'text_layer') on conflict do nothing;

-- one signed-in insert: an acceptable value with `p_set` columns replaced. Returns 'status|taken_on|summary', or the error message
create function pg_temp.ins(p_set jsonb default '{}') returns text language plpgsql as $f$
declare r text; m text;
  v jsonb := jsonb_build_object('document_id', pg_temp.id('d3'), 'profile_id', (select profile_id from public.documents where id = pg_temp.id('d3')), 'page_no', 1, 'raw_text', 'Synthetic 187',
    'origin', 'parser', 'verification_status', 'auto_accepted', 'marker_code', 'CHOL_TOTAL', 'value_original', '187', 'value_normalised', '187', 'unit_normalised', 'mg/dL', 'confidence', 1) || p_set;
begin
  perform pg_temp.act(pg_temp.id('a1'));
  begin
    execute format('insert into public.lab_values (%1$s) select %1$s from jsonb_populate_record(null::public.lab_values, %2$L::jsonb) returning verification_status || ''|'' || coalesce(taken_on::text, ''-'') || ''|'' || coalesce(source_summary::text, ''-'')',
      (select string_agg(quote_ident(k), ',') from jsonb_object_keys(v) k), v) into r;
  exception when others then get stacked diagnostics m = message_text; r := m; end;
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
end $f$;

select is(pg_temp.ins(), 'auto_accepted|2026-03-12|-', 'STORY-108 control: an acceptable value of a lab report stays accepted, dated by its document');
select is(pg_temp.ins('{"taken_on":"1800-01-01","source_summary":{"written":"by a client"}}'), 'auto_accepted|2026-03-12|-', 'STORY-108 L-b the date is the document''s and source_summary is not taken from a client');
select is(pg_temp.ins('{"value_normalised":"NaN"}'), 'invalid_value', 'STORY-108 L-b NaN');
select is(pg_temp.ins('{"value_normalised":"Infinity"}'), 'invalid_value', 'STORY-108 L-b Infinity');
select is(pg_temp.ins('{"value_normalised":"1e200"}'), 'invalid_value', 'STORY-108 L-b a huge number');
select is(pg_temp.ins('{"ref_low":"-Infinity"}'), 'invalid_value', 'STORY-108 L-b an infinite bound');
select is(pg_temp.ins('{"ref_high":"1e200"}'), 'invalid_value', 'STORY-108 L-b a huge bound');
select is(pg_temp.ins('{"value_original":"18\u00077"}'), 'invalid_value', 'STORY-108 L-b a control character in the value');
select is(pg_temp.ins('{"raw_text":"a\u202Eb"}'), 'invalid_value', 'STORY-108 L-b a direction character in the source line');
update public.documents set doc_date = date '2999-01-01' where id = pg_temp.id('d3');
select is(pg_temp.ins(), 'invalid_value', 'STORY-108 L-b a date out of range');
update public.documents set doc_date = null, doc_type = 'discharge_summary' where id = pg_temp.id('d3');
select is(pg_temp.ins('{"taken_on":"2026-01-01"}'), 'pending|-|{"auto_accept_downgrade": "not_lab_report"}', 'STORY-108 M-C another document never auto-accepts, and a document without a date gives its values none');
select is(pg_temp.ins('{"origin":"gemini_nano"}'), 'new row violates row-level security policy for table "lab_values"', 'STORY-108 M-C the lab-report rule lets no other origin past the policy');
update public.documents set doc_type = 'lab_report' where id = pg_temp.id('d3');

-- L-c: giving an upload up
create function pg_temp.abandon(p_acct text) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  r := public.abandon_upload(pg_temp.id('d3'))->>'abandoned';
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
end $f$;
update public.documents set uploaded_by = pg_temp.id('a2') where id = pg_temp.id('d3');
select is(pg_temp.abandon('a4'), 'false', 'STORY-108 L-c a viewer gives nobody''s upload up');
select is(pg_temp.abandon('a3'), 'false', 'STORY-108 L-c a member gives no other person''s upload up');
select is(pg_temp.abandon('a2'), 'true', 'STORY-108 L-c the person who started it gives it up');
select is(public.mark_upload_ready(pg_temp.id('d3')), false, 'STORY-108 L-c it can no longer become ready');
select ok((select public.list_expired_uploads()::text) like '%' || pg_temp.id('d3')::text || '%', 'STORY-108 L-c and the nightly expiry takes it');
update public.documents set status = 'ready' where id = pg_temp.id('d3');
select is(pg_temp.abandon('a1'), 'false', 'STORY-108 L-c a ready report is not touched');
select ok(not has_function_privilege('anon', 'public.abandon_upload(uuid)', 'EXECUTE'), 'STORY-108 L-c no call without signing in');

select * from finish();
rollback;
