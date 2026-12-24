-- STORY-108 (S5-A12) acceptance, qa-lead; security finding M1 on PR #120. Now that an app writes lab_values: a signed-in client's `auto_accepted` insert is stored as `pending` when its confidence is missing or below
-- the floor, or its page was read by OCR (`document_pages.text_source` accepts 'embedded_ocr'). 0.99 is the floor of packages/core/src/extraction/thresholds.json (digital). A finished report takes no more values,
-- and a viewer or a member acting for another person writes none. Synthetic data only.
begin;
select plan(11);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
-- the server switch ships off and only a lab report auto-accepts: both are set up inside this transaction
update app.settings set auto_accept_enabled = true;
update public.documents set doc_type = 'lab_report' where id = '00000000-0000-0000-0000-0000000000d3';
create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
-- one signed-in insert of an otherwise acceptable value: 'status|summary', or the SQLSTATE
create function pg_temp.ins(p_page int, p_confidence text, p_acct text default 'a1') returns text language plpgsql as $f$
declare s text; r text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  begin
    execute format('insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status, marker_code, value_original, value_normalised, unit_normalised, confidence)
      values (%L, %L, %s, ''Synthetic'', ''parser'', ''auto_accepted'', ''13457-7'', ''187'', 187, ''mg/dL'', %s) returning verification_status || ''|'' || coalesce(source_summary::text, ''-'')', pg_temp.id('d3'), pg_temp.id('c7'), p_page, p_confidence) into r;
  exception when others then get stacked diagnostics s = returned_sqlstate; r := s; end;
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
end $f$;

select lives_ok($$ insert into public.document_pages (document_id, page_no, text_source) values (pg_temp.id('d3'), 2, 'embedded_ocr') $$, 'STORY-108 AC-5 M1 a page can be recorded as read from an embedded OCR layer');
select is(pg_temp.ins(1, '0.99'), 'auto_accepted|-', 'STORY-108 AC-4 control: at the floor, on a text-layer page, it stays auto_accepted');
select is(pg_temp.ins(1, '1'), 'auto_accepted|-', 'STORY-108 AC-4 control: full confidence stays auto_accepted');
select is(pg_temp.ins(1, 'null'), 'pending|{"auto_accept_downgrade": "low_confidence"}', 'STORY-108 AC-4 M1 no confidence becomes pending');
select is(pg_temp.ins(1, '0.3'), 'pending|{"auto_accept_downgrade": "low_confidence"}', 'STORY-108 AC-4 M1 low confidence becomes pending');
select is(pg_temp.ins(1, '0.989'), 'pending|{"auto_accept_downgrade": "low_confidence"}', 'STORY-108 AC-4 M1 just below the floor becomes pending');
select ok(pg_temp.ins(2, '1') like 'pending|%no_text_layer%', 'STORY-108 AC-5 M1 full confidence on an embedded OCR page becomes pending');
select is(pg_temp.ins(1, '1', 'a4'), '42501', 'STORY-108 permissions: a viewer writes no value');
select is(pg_temp.ins(1, '1', 'a3'), '42501', 'STORY-108 permissions: a member writes no value for another person');
select is((select count(*)::int from public.lab_values where document_id = pg_temp.id('d3') and verification_status = 'auto_accepted' and coalesce(confidence, 0) < 0.99::real), 0, 'STORY-108 AC-4 M1 nothing below the floor is stored as auto_accepted');
update public.documents set status = 'ready' where id = pg_temp.id('d3');
select is(pg_temp.ins(1, '1'), '42501', 'STORY-108 AC-11 a finished report takes no second set of values');

select * from finish();
rollback;
