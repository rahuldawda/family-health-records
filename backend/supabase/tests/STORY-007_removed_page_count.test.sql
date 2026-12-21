-- STORY-007 AC6 (S5-A6): a document saved after pages were removed keeps the number it lost. documents.removed_page_count is the count of pages taken out (blank or graph pages), 0 when none; page_count is the
-- number of pages KEPT (the stored copy's pages), at least 1, and the page numbers of document_pages and lab_values refer to the stored copy (STORY-015 AC5), 1 to page_count. The caller inserts both
-- (create-upload, with the caller's rights); the columns exist since slice 4: these cells pin the behaviour the web flow relies on. Contract: docs/testing/s5/S5-A6.md. Synthetic data only.
begin;
select plan(11);
\ir fixtures/rls_fixture.psql

create function pg_temp.id_a1() returns uuid language sql immutable as $f$ select '00000000-0000-0000-0000-0000000000a1'::uuid $f$;
create function pg_temp.as_state(p_account uuid, q text) returns text language plpgsql as $f$
declare s text; begin perform pg_temp.act(p_account); execute q; reset role; return 'ok'; exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $f$;
create function pg_temp.ins(p_tag text, p_cols text default '', p_vals text default '') returns text language sql as $f$
  select format($q$insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes, lab_or_hospital%s) values ('00000000-0000-0000-0000-0000000000c1', md5(random()::text) || md5(random()::text), repeat('b', 64), 'application/pdf', 10, %L%s)$q$, p_cols, p_tag, p_vals) $f$;

select is(pg_temp.as_state(pg_temp.id_a1(), pg_temp.ins('two-removed', ', page_count, removed_page_count', ', 3, 2')), 'ok', 'STORY-007 AC6 a document saved after 2 pages were removed is accepted');
select is((select removed_page_count from public.documents where lab_or_hospital = 'two-removed'), 2, 'STORY-007 AC6 and its removed_page_count reads 2');
select is((select page_count from public.documents where lab_or_hospital = 'two-removed'), 3, 'STORY-007 AC6 and page_count is the 3 pages that were kept');
select is(pg_temp.as_state(pg_temp.id_a1(), pg_temp.ins('none-removed', ', page_count', ', 5')), 'ok', 'STORY-007 AC6 a document with nothing removed is accepted without the column');
select is((select removed_page_count from public.documents where lab_or_hospital = 'none-removed'), 0, 'STORY-007 AC6 and its removed_page_count is 0');
select is(pg_temp.as_state(pg_temp.id_a1(), pg_temp.ins('negative', ', removed_page_count', ', -1')), '23514', 'STORY-007 AC6 a negative count is refused');
select is(pg_temp.as_state(pg_temp.id_a1(), pg_temp.ins('zero-pages', ', page_count', ', 0')), '23514', 'STORY-007 AC6 a stored copy with no page is refused (page_count at least 1)');
select is(pg_temp.as_state(pg_temp.id_a1(), pg_temp.ins('no-count', '', '')), 'ok', 'STORY-007 AC6 a document with no page count yet (a photo, or a count not known) is accepted');
select is((select page_count is null and removed_page_count = 0 from public.documents where lab_or_hospital = 'no-count'), true, 'STORY-007 AC6 and its counts are empty and 0');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'documents' and column_name in ('removed_page_numbers', 'removed_pages', 'removed_page_list')), 0, 'STORY-007 AC6 only the count is stored: which pages were removed is not recorded (OD-013: counts always shown)');
select is((select count(*)::int from public.document_pages p join public.documents d on d.id = p.document_id where d.lab_or_hospital = 'two-removed'), 0, 'STORY-007 AC6 a document row alone has no page rows: they are written by the upload, while it is uploading');

select * from finish();
rollback;
