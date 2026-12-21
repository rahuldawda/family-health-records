-- Security S5-A6 R4 and R5 (ADR-003 slice 4 addendum M3, OD-005), re-asserted for the new web flow: the page text of a document is written with the caller's rights while the document is still `uploading` and never after it is `ready`;
-- who may write it follows the role matrix (owner and caregiver for any person they may write for, a member for their own, never a viewer); page numbers run 1 to 1000 and a page holds at most 200000 characters (a longer page is
-- refused, never cut); text_source is `text_layer` or `ocr`. A document that never became ready keeps its pages until expire-uploads removes them with the row. Contract: docs/testing/s5/S5-A6.md. Synthetic data only.
begin;
select plan(14);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.state(p_who text, q text) returns text language plpgsql as $f$
declare s text; begin perform pg_temp.act(pg_temp.id(p_who)); execute q; reset role; perform set_config('request.jwt.claims', '', true); return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return s; end $f$;
-- an uploading document of c3 (the member's own) made by the caregiver a2, and a ready one
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status) values
  (pg_temp.id('d1'), pg_temp.id('c3'), pg_temp.id('a2'), repeat('1', 64), repeat('a', 64), 'application/pdf', 10, 'uploading'),
  (pg_temp.id('d2'), pg_temp.id('c3'), pg_temp.id('a2'), repeat('2', 64), repeat('b', 64), 'application/pdf', 10, 'ready'),
  (pg_temp.id('d3'), pg_temp.id('c4'), pg_temp.id('a2'), repeat('3', 64), repeat('c', 64), 'application/pdf', 10, 'uploading');
create function pg_temp.page(p_doc text, p_no int, p_text text default 'Synthetic text') returns text language sql as $f$
  select format($q$insert into public.document_pages (document_id, page_no, text, text_source) values ('%s', %s, %L, 'text_layer')$q$, pg_temp.id(p_doc), p_no, p_text) $f$;

select is(pg_temp.state('a2', pg_temp.page('d1', 1)), 'ok', 'STORY-006 R4 the caregiver who started the upload writes page 1 while it is uploading');
select is(pg_temp.state('a2', pg_temp.page('d1', 2)), 'ok', 'STORY-006 R4 and page 2');
select is(pg_temp.state('a1', pg_temp.page('d1', 3)), 'ok', 'STORY-006 R4 the owner may add pages to the caregiver''s upload (the role matrix)');
select is(pg_temp.state('a3', pg_temp.page('d1', 4)), 'ok', 'STORY-006 R4 the person it is for (a member, their own profile) may too');
select is(pg_temp.state('a4', pg_temp.page('d1', 5)), '42501', 'STORY-006 R4 a viewer never writes a page');
select is(pg_temp.state('a3', pg_temp.page('d3', 1)), '42501', 'STORY-006 R4 a member does not write pages for another person''s upload');
select is(pg_temp.state('a2', pg_temp.page('d2', 1)), '42501', 'STORY-006 R4 nothing is added to a document that is ready');
select is(pg_temp.state('a2', pg_temp.page('d1', 1)), '23505', 'STORY-006 R5 a page number is used once per document');
select is(pg_temp.state('a2', pg_temp.page('d1', 1001)), '23514', 'STORY-006 R5 page numbers stop at 1000');
select is(pg_temp.state('a2', pg_temp.page('d1', 0)), '23514', 'STORY-006 R5 and start at 1');
select is(pg_temp.state('a2', pg_temp.page('d1', 6, repeat('x', 200000))), 'ok', 'STORY-006 R5 a page of 200000 characters is accepted');
select is(pg_temp.state('a2', pg_temp.page('d1', 7, repeat('x', 200001))), '23514', 'STORY-006 R5 one character more is refused, not cut');
select is((select count(*)::int from public.document_pages where document_id = pg_temp.id('d1')), 5, 'STORY-006 R5 the pages written are the pages that stay: the refused ones left nothing');
select is(pg_temp.state('a2', 'insert into public.document_pages (document_id, page_no, text, text_source) values (''' || pg_temp.id('d1') || ''', 8, ''t'', ''handwriting'')'), '23514', 'STORY-006 R5 text_source is text_layer or ocr only');

select * from finish();
rollback;
