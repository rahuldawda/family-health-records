-- STORY-025 AC-6 (S5-B9): the timeline read of a profile, through row-level security. "Given the timeline query for a profile, when called by a viewer of the group, then all that
-- profile's non-trashed documents are returned; a non-member gets none." The apps read `documents` directly (plain read, no new function, plan row S5-B9):
--   select id, profile_id, uploaded_by, doc_type, doc_date, lab_or_hospital, labels, is_handwritten, removed_page_count, created_at
--     from public.documents where profile_id = $1 and deleted_at is null
--    order by doc_date desc nulls last, created_at desc, id desc limit 50
-- (the keyset form adds a "(doc_date, created_at, id) <" bound). Tests below run that read as each role. Plan: docs/testing/s5/S5-B9.md. Synthetic data only; rolled back.
-- Guards (labelled "guard"): the RLS cases pass today because the policies exist; they pin them for the build. The order and column cases need nothing new either: S5-B9 has no migration.
begin;
select plan(22);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
-- the timeline read as one account, for one profile: ids in the order the app shows them, as text; 'err:<sqlstate>' on an error
create function pg_temp.timeline(p_who text, p_profile text, p_limit int default 50) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id(p_who));
  select coalesce(string_agg(x.id::text, ',' order by x.doc_date desc nulls last, x.created_at desc, x.id desc), '') into r from (
    select d.id, d.doc_date, d.created_at from public.documents d
     where d.profile_id = pg_temp.id(p_profile) and d.deleted_at is null
     order by d.doc_date desc nulls last, d.created_at desc, d.id desc limit p_limit) x;
  reset role; perform set_config('request.jwt.claims', '', true); return r;
exception when others then reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || sqlstate; end $f$;
create function pg_temp.n(p_who text, p_profile text) returns int language plpgsql as $f$
declare r int;
begin
  perform pg_temp.act(pg_temp.id(p_who));
  select count(*) into r from public.documents d where d.profile_id = pg_temp.id(p_profile) and d.deleted_at is null;
  reset role; perform set_config('request.jwt.claims', '', true); return r;
exception when others then reset role; perform set_config('request.jwt.claims', '', true); return -1; end $f$;

-- P_M (c3, the member's profile) gets dated documents on the dates of the story (2016-03-01, 2024-07-10, 2024-01-05, 2019-11-20), one undated, a same-date pair added at different times,
-- a trashed one. d1 and d2 of the shared fixture are also P_M's (undated, not trashed).
insert into public.documents (id, profile_id, uploaded_by, doc_date, created_at, sha256, source_sha256, mime_type, size_bytes, status) values
  (pg_temp.id('f1'), pg_temp.id('c3'), pg_temp.id('a3'), '2016-03-01', '2026-01-01 10:00+00', repeat('b', 64), repeat('b', 64), 'application/pdf', 10, 'ready'),
  (pg_temp.id('f2'), pg_temp.id('c3'), pg_temp.id('a3'), '2024-07-10', '2026-01-02 10:00+00', repeat('c', 64), repeat('c', 64), 'application/pdf', 10, 'ready'),
  (pg_temp.id('f3'), pg_temp.id('c3'), pg_temp.id('a3'), '2024-01-05', '2026-01-03 10:00+00', repeat('d', 64), repeat('d', 64), 'application/pdf', 10, 'ready'),
  (pg_temp.id('f4'), pg_temp.id('c3'), pg_temp.id('a2'), '2019-11-20', '2026-01-04 10:00+00', repeat('e', 64), repeat('e', 64), 'application/pdf', 10, 'ready'),
  (pg_temp.id('f5'), pg_temp.id('c3'), pg_temp.id('a3'), '2019-11-20', '2026-01-05 10:00+00', repeat('f', 64), repeat('f', 64), 'application/pdf', 10, 'ready');
insert into public.documents (id, profile_id, uploaded_by, doc_date, created_at, sha256, source_sha256, mime_type, size_bytes, status, deleted_at, deleted_by) values
  (pg_temp.id('f6'), pg_temp.id('c3'), pg_temp.id('a3'), '2025-05-05', '2026-01-06 10:00+00', repeat('0', 64), repeat('1', 64), 'application/pdf', 10, 'ready', now(), pg_temp.id('a3'));
delete from public.activity_log;

-- ---------- AC-6: who reads what
select is(pg_temp.n('a4', 'c3'), 7, 'STORY-025 AC-6 guard: a viewer of the group gets every non-trashed document of the profile (5 dated, d1 and d2 undated; the trashed one is left out)');
select is(pg_temp.n('a1', 'c3'), 7, 'STORY-025 AC-6 guard: the owner gets the same 7');
select is(pg_temp.n('a2', 'c3'), 7, 'STORY-025 AC-6 guard: a caregiver gets the same 7');
select is(pg_temp.n('a3', 'c3'), 7, 'STORY-025 AC-6 guard: a member reading their own profile gets the same 7');
select is(pg_temp.n('a4', 'c4'), 1, 'STORY-025 AC-6 guard: every role reads every profile: the viewer reads the profile P_V (one document, d5)');
select is(pg_temp.n('a5', 'c3'), 0, 'STORY-025 AC-6 a non-member (the owner of the other family) gets none of the profile');
select is(pg_temp.n('a6', 'c3'), 0, 'STORY-025 AC-6 a member of the other family gets none');
select is(pg_temp.n('a3', 'c5'), 0, 'STORY-025 AC-6 and the first family gets none of the other family''s profile');
select is(pg_temp.timeline('a5', 'c3'), '', 'STORY-025 AC-6 the non-member read returns no ids at all, not an error');
-- trashed
select is(pg_temp.timeline('a4', 'c3') like '%' || pg_temp.id('f6')::text || '%', false, 'STORY-025 AC-6 a trashed document is not in the timeline read');
select ok(pg_temp.timeline('a3', 'c3') !~ pg_temp.id('f6')::text, 'STORY-025 AC-6 the trashed document is not returned to the uploader either');
-- hidden profiles (STORY-058 cells 14-15): P_Y (c8, consent withdrawn) and P_K (c9, child waiting): only their creator and the owner read them
select is(pg_temp.n('a3', 'c8'), 0, 'STORY-025 AC-6 a member gets none of the withdrawn managed adult P_Y');
select is(pg_temp.n('a4', 'c9'), 0, 'STORY-025 AC-6 a viewer gets none of the waiting child P_K');
select is(pg_temp.n('a2', 'c9'), 1, 'STORY-025 AC-6 guard: the caregiver who created P_K reads their document');
select is(pg_temp.n('a1', 'c8'), 1, 'STORY-025 AC-6 guard: the owner reads the withdrawn managed adult''s document');

-- ---------- AC-1 to AC-3 in the database read: the order the app shows
-- dated: 2024-07-10 (f2), 2024-01-05 (f3), 2019-11-20 later added first (f5, then f4), 2016-03-01 (f1); then the undated ones, later added first (d2 then d1 by created_at; tie broken by id desc)
select is(
  (select string_agg(x, ',') from (select unnest(string_to_array(pg_temp.timeline('a4', 'c3'), ',')) x limit 5) q),
  pg_temp.id('f2')::text || ',' || pg_temp.id('f3')::text || ',' || pg_temp.id('f5')::text || ',' || pg_temp.id('f4')::text || ',' || pg_temp.id('f1')::text,
  'STORY-025 AC-1 AC-2 the read puts 2024-07-10, 2024-01-05, the 2019 pair (later added first) and 2016-03-01 in that order');
select ok(array_position(string_to_array(pg_temp.timeline('a4', 'c3'), ','), pg_temp.id('f1')::text) < array_position(string_to_array(pg_temp.timeline('a4', 'c3'), ','), pg_temp.id('d1')::text)
      and array_position(string_to_array(pg_temp.timeline('a4', 'c3'), ','), pg_temp.id('f1')::text) < array_position(string_to_array(pg_temp.timeline('a4', 'c3'), ','), pg_temp.id('d2')::text),
  'STORY-025 AC-3 the undated documents come after the oldest dated one');
select is(pg_temp.timeline('a4', 'c3'), pg_temp.timeline('a4', 'c3'), 'STORY-025 AC-2 the order is the same on every read');
select is(pg_temp.timeline('a3', 'c3'), pg_temp.timeline('a4', 'c3'), 'STORY-025 AC-6 every role gets the same order');

-- ---------- the keyset: a run of 120 documents on one day pages without a gap or a repeat
insert into public.documents (profile_id, uploaded_by, doc_date, created_at, sha256, source_sha256, mime_type, size_bytes, status)
  select pg_temp.id('c4'), pg_temp.id('a2'), '2025-06-01', timestamptz '2026-02-01 00:00+00' + (g % 7) * interval '1 second',
         lpad(to_hex(g), 64, '0'), lpad(to_hex(g + 1000), 64, '0'), 'application/pdf', 10, 'ready'
    from generate_series(1, 120) g;
create temp table keyset_page1 on commit drop as
  select id, doc_date, created_at from public.documents where profile_id = pg_temp.id('c4') and deleted_at is null order by doc_date desc nulls last, created_at desc, id desc limit 50;
create temp table keyset_page2 on commit drop as
  select d.id from public.documents d, (select doc_date, created_at, id from keyset_page1 order by doc_date desc nulls last, created_at desc, id desc offset 49 limit 1) last
   where d.profile_id = pg_temp.id('c4') and d.deleted_at is null and (d.doc_date, d.created_at, d.id) < (last.doc_date, last.created_at, last.id)
   order by d.doc_date desc nulls last, d.created_at desc, d.id desc limit 50;
select is((select count(*) from keyset_page1), 50::bigint, 'STORY-025 AC-6 the first page holds 50');
select is((select count(*) from keyset_page2 where id in (select id from keyset_page1)), 0::bigint, 'STORY-025 AC-6 the keyset page repeats no row of the first page, even with 120 rows on one day and equal timestamps');
select is((select count(*) from keyset_page2), 50::bigint, 'STORY-025 AC-6 the keyset page holds the next 50, no gap (121 rows exist: 1 fixture + 120)');

select * from finish();
rollback;
