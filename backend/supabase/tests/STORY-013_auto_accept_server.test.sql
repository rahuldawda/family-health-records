-- Security review of PR #120, finding 1 (backend-engineer; not one of the qa-lead's files). STORY-013 AC6 (what may be auto_accepted), STORY-014 (what waits for a person).
-- The server downgrades an `auto_accepted` insert to `pending` (never refuses it) unless the switch is on, the document is a digital PDF, the page has a text layer, marker, normalised value and unit are
-- set, there is no inequality, and the origin is parser. The reason word is kept in source_summary, never a value. Synthetic data only.
begin;
select plan(19);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;

-- d3: P_X by C, `uploading`, one text-layer page (1). Add an OCR page 2. d4: P_X, will become a photo. d1: P_M, will become handwritten.
insert into public.document_pages (document_id, page_no, text_source) values (pg_temp.id('d3'), 2, 'ocr');
-- one signed-in insert as the owner: 'status|summary', or the SQLSTATE
create function pg_temp.ins(p_doc text, p_page int, p_cols text, p_vals text, p_origin text default 'parser', p_acct text default 'a1', p_profile text default 'c7') returns text language plpgsql as $f$
declare s text; r text;
begin
  perform pg_temp.act(pg_temp.id(p_acct));
  begin
    execute format('insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status %s) values (%L, %L, %s, %L, %L, %L %s) returning verification_status || ''|'' || coalesce(source_summary::text, ''-'')',
                   p_cols, pg_temp.id(p_doc), pg_temp.id(p_profile), p_page, 'CANARY-RAW', p_origin, 'auto_accepted', p_vals) into r;
  exception when others then get stacked diagnostics s = returned_sqlstate; r := s; end;
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
end $f$;
\set ok ', marker_code, value_original, value_normalised, unit_normalised'
\set okv ', ''13457-7'', ''187'', 187, ''mg/dL'''

select is((select auto_accept_enabled from app.settings), false, 'STORY-013 setup: the switch is off after migration 20261222080000');
-- the gate is proved with the switch on: this test turns it on, inside its own transaction
update app.settings set auto_accept_enabled = true;
-- only a lab report's values stay accepted (20261222098000)
update public.documents set doc_type = 'lab_report' where id = pg_temp.id('d3');
select is(pg_temp.ins('d3', 1, :'ok' || ', confidence', :'okv' || ', 0.99'), 'auto_accepted|-', 'STORY-013 AC6 a digital PDF, text-layer page, marker, value, unit, no inequality, confidence at the floor, parser: stays auto_accepted');
select is(pg_temp.ins('d3', 1, :'ok', ', ''13457-7'', ''< 5'', 5, ''mg/dL'''), 'pending|{"auto_accept_downgrade": "inequality"}', 'STORY-013 AC6 an inequality (<) becomes pending, with the fixed reason');
select is(pg_temp.ins('d3', 1, :'ok', ', ''13457-7'', '' ' || chr(8805) || ' 3'', 3, ''mg/dL'''), 'pending|{"auto_accept_downgrade": "inequality"}', 'STORY-013 AC6 an inequality (the at-least sign) becomes pending');
select is(pg_temp.ins('d3', 1, :'ok', ', null, ''187'', 187, ''mg/dL'''), 'pending|{"auto_accept_downgrade": "no_marker"}', 'STORY-013 AC6 no marker becomes pending');
select is(pg_temp.ins('d3', 1, :'ok', ', ''13457-7'', ''187'', 187, null'), 'pending|{"auto_accept_downgrade": "no_unit"}', 'STORY-013 AC6 no unit becomes pending');
select is(pg_temp.ins('d3', 1, :'ok', ', ''13457-7'', ''187'', null, ''mg/dL'''), 'pending|{"auto_accept_downgrade": "no_value"}', 'STORY-013 AC6 no normalised value becomes pending');
select is(pg_temp.ins('d3', 2, :'ok', :'okv'), 'pending|{"auto_accept_downgrade": "no_text_layer"}', 'STORY-013 AC6 a value on an OCR page becomes pending');
select is(pg_temp.ins('d3', 7, :'ok', :'okv'), 'pending|{"auto_accept_downgrade": "no_text_layer"}', 'STORY-013 AC6 a value on a page with no page row becomes pending');
update public.documents set mime_type = 'image/jpeg' where id = pg_temp.id('d4');
select is(pg_temp.ins('d4', 1, :'ok', :'okv'), 'pending|{"auto_accept_downgrade": "source_not_digital"}', 'STORY-013 AC6 a photo page (image/jpeg) becomes pending');
update public.documents set is_handwritten = true where id = pg_temp.id('d1');
select is(pg_temp.ins('d1', 1, :'ok', :'okv', 'parser', 'a3', 'c3'), 'pending|{"auto_accept_downgrade": "source_not_digital"}', 'STORY-013 AC6 a handwritten document becomes pending');
select is(pg_temp.ins('d3', 1, '', ''), 'pending|{"auto_accept_downgrade": "no_marker"}', 'STORY-014 a bare auto_accepted insert (no marker) becomes pending: an upload never fails over it');
select is(pg_temp.ins('d3', 1, :'ok', :'okv', 'gemini_nano'), '42501', 'STORY-014 a Gemini Nano auto_accepted insert is still refused by the policy');
select is(pg_temp.ins('d3', 1, :'ok', :'okv', 'parser', 'a4', 'c7'), '42501', 'STORY-014 a viewer is still refused');
-- the reason holds no data: the stored summary of a downgraded row is exactly the fixed word
select is((select count(*)::int from public.lab_values where source_summary::text ~ 'CANARY'), 0, 'STORY-014 no value or raw text reaches the reason');
-- switch off: everything becomes pending
update app.settings set auto_accept_enabled = false;
select is(pg_temp.ins('d3', 1, :'ok', :'okv'), 'pending|{"auto_accept_downgrade": "switch_off"}', 'STORY-013 AC6 with the switch off a valid row becomes pending, not refused');
update app.settings set auto_accept_enabled = true;
-- no signed-in caller (service role or an owner seed): nothing is checked
insert into public.lab_values (id, document_id, profile_id, page_no, raw_text, verification_status) values ('00000000-0000-0000-0000-0000000000f9', pg_temp.id('d3'), pg_temp.id('c7'), 1, 'Synthetic', 'auto_accepted');
select is((select verification_status from public.lab_values where id = '00000000-0000-0000-0000-0000000000f9'), 'auto_accepted', 'STORY-013 owner SQL (no signed-in caller) is not downgraded');
-- shape
select is((select prosecdef::text || (p.proconfig::text ~ 'search_path') || has_function_privilege('anon', p.oid, 'EXECUTE') || has_function_privilege('authenticated', p.oid, 'EXECUTE') from pg_proc p where p.proname = 'lab_values_auto_accept_gate'), 'truetruefalsefalse', 'STORY-013 shape: definer, empty search_path, no EXECUTE for anon or clients');
select is((select (array_agg(tgname::text order by tgname))[1:2] from pg_trigger where tgrelid = 'public.lab_values'::regclass and not tgisinternal and tgname like 'lab_values_%' and tgtype & 4 = 4), array['lab_values_0_client_checks', 'lab_values_a_auto_accept_gate'], 'STORY-013 shape: the gate is the first BEFORE INSERT trigger of lab_values after the client checks of 20261222098000');

select * from finish();
rollback;
