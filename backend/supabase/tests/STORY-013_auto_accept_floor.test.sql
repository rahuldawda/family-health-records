-- Security review of PR #120, M1 (backend-engineer; not one of the qa-lead's files). STORY-013 AC6: the server's own check of the confidence floor and of an embedded OCR layer.
-- A signed-in client's `auto_accepted` insert stays so only with a confidence at or over 0.99 (the digital floor of thresholds.json) on a `text_layer` page; otherwise it is downgraded to `pending`
-- with a fixed word. Everything else about the row is at its best here, so the word names the one thing that differs. Synthetic data only.
begin;
select plan(13);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
-- the server switch is off after the migrations; the floor is proved with it on, inside this transaction
update app.settings set auto_accept_enabled = true;
create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;

-- only a lab report's values stay accepted (20261222095000)
update public.documents set doc_type = 'lab_report' where id = '00000000-0000-0000-0000-0000000000d3';
-- one signed-in statement as the owner: its result, or the SQLSTATE
create function pg_temp.run(q text) returns text language plpgsql as $f$
declare s text; r text;
begin
  perform pg_temp.act(pg_temp.id('a1'));
  begin
    execute q into r;
  exception when others then get stacked diagnostics s = returned_sqlstate; r := s; end;
  reset role; perform set_config('request.jwt.claims', '', true);
  return r;
end $f$;
-- an insert of an otherwise acceptable value on d3 (P_X, `uploading`): 'status|summary'
create function pg_temp.ins(p_page int, p_confidence text) returns text language sql as $f$
  select pg_temp.run(format($q$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status, marker_code, value_original, value_normalised, unit_normalised, confidence)
    values (%L, %L, %s, 'Synthetic', 'parser', 'auto_accepted', '13457-7', '187', 187, 'mg/dL', %s) returning verification_status || '|' || coalesce(source_summary::text, '-')$q$,
    pg_temp.id('d3'), pg_temp.id('c7'), p_page, p_confidence))
$f$;

-- the page check: the three words are accepted, anything else is refused (d3 page 1 is the fixture's text-layer page)
select is(pg_temp.run(format($q$insert into public.document_pages (document_id, page_no, text_source) values (%L, 2, 'embedded_ocr') returning text_source$q$, pg_temp.id('d3'))), 'embedded_ocr', 'STORY-013 AC6 a client may record a page as embedded_ocr');
select is(pg_temp.run(format($q$insert into public.document_pages (document_id, page_no, text_source) values (%L, 3, 'ocr') returning text_source$q$, pg_temp.id('d3'))), 'ocr', 'STORY-013 AC6 and as ocr');
select is(pg_temp.run(format($q$insert into public.document_pages (document_id, page_no, text_source) values (%L, 4, 'guessed') returning text_source$q$, pg_temp.id('d3'))), '23514', 'STORY-013 AC6 any other text_source is refused by the check');

select is(pg_temp.ins(1, '0.99'), 'auto_accepted|-', 'STORY-013 AC6 a confidence at the floor stays auto_accepted (the floor is inclusive)');
select is(pg_temp.ins(1, '1'), 'auto_accepted|-', 'STORY-013 AC6 a confidence of 1 stays auto_accepted');
select is(pg_temp.ins(1, '0.9899'), 'pending|{"auto_accept_downgrade": "low_confidence"}', 'STORY-013 AC6 a hair under the floor becomes pending');
select is(pg_temp.ins(1, '0.3'), 'pending|{"auto_accept_downgrade": "low_confidence"}', 'STORY-013 AC6 a low confidence becomes pending');
select is(pg_temp.ins(1, 'null'), 'pending|{"auto_accept_downgrade": "low_confidence"}', 'STORY-013 AC6 no confidence becomes pending');
select is(pg_temp.ins(2, '1'), 'pending|{"auto_accept_downgrade": "no_text_layer"}', 'STORY-013 AC6 a value on an embedded-OCR page becomes pending, whatever its confidence');
select is(pg_temp.ins(3, '1'), 'pending|{"auto_accept_downgrade": "no_text_layer"}', 'STORY-013 AC6 a value on an OCR page becomes pending, whatever its confidence');
select is(pg_temp.ins(1, '''NaN'''), '23514', 'STORY-013 AC6 a confidence that is not a number is refused, never auto_accepted');
-- a value sent as pending is not touched, whatever its confidence
select is(pg_temp.run(format($q$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, confidence) values (%L, %L, 1, 'Synthetic', 'parser', 0.1) returning verification_status || '|' || coalesce(source_summary::text, '-')$q$, pg_temp.id('d3'), pg_temp.id('c7'))), 'pending|-', 'STORY-013 AC6 a pending insert gets no reason word');
-- the word goes into a summary object the client already sent, beside its keys
select is(pg_temp.run(format($q$insert into public.lab_values (document_id, profile_id, page_no, raw_text, origin, verification_status, marker_code, value_original, value_normalised, unit_normalised, source_summary)
  values (%L, %L, 1, 'Synthetic', 'parser', 'auto_accepted', '13457-7', '187', 187, 'mg/dL', '{"k": 1}') returning source_summary::text$q$, pg_temp.id('d3'), pg_temp.id('c7'))), '{"auto_accept_downgrade": "low_confidence"}', 'STORY-013 AC6 only the server''s reason is stored: a client''s summary is not taken (S5-A12 L-b)');

select * from finish();
rollback;
