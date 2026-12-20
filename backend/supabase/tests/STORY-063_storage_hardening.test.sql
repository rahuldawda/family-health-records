-- Security review of PR #24 (docs/security/reviews/slice-4-s4-7.md): M1 (size bound), L1 (who may complete), L2 (24-hour window). Backend-written, not protected. Run with `supabase test db`.
-- The function-level fixes (signed length and type, magic bytes, too_large, the sign-download limit, the endpoint rules) need the functions server: STORY-063.storage-hardening.int.test.ts.
begin;
select plan(16);
\ir fixtures/rls_fixture.psql
select set_config('request.jwt.claims', '', true);

\set o '00000000-0000-0000-0000-0000000000a1'
\set c '00000000-0000-0000-0000-0000000000a2'
\set m '00000000-0000-0000-0000-0000000000a3'
\set v '00000000-0000-0000-0000-0000000000a4'
\set o2 '00000000-0000-0000-0000-0000000000a5'
\set pm '00000000-0000-0000-0000-0000000000c3'
\set d1 '00000000-0000-0000-0000-0000000005d1'
\set d2 '00000000-0000-0000-0000-0000000005d2'
\set d3 '00000000-0000-0000-0000-0000000005d3'

-- M1: a claimed size above 5 GiB is refused by the table, the REST API included
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, created_at) values
  (:'d1', :'pm', :'m', repeat('a', 64), repeat('b', 64), 'application/pdf', 5368709120, 'uploading', now() - interval '1 hour'),
  (:'d2', :'pm', :'m', repeat('a', 64), repeat('b', 64), 'application/pdf', 100, 'uploading', now() - interval '25 hours');
select is(pg_temp.state(format('insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes) values (%L, repeat(''a'', 64), repeat(''b'', 64), ''application/pdf'', 5368709121)', :'pm')), '23514', 'M1 refused: a document claiming 5 GiB + 1 byte');
select is(pg_temp.state(format('insert into public.documents (profile_id, sha256, source_sha256, mime_type, size_bytes) values (%L, repeat(''a'', 64), repeat(''b'', 64), ''application/pdf'', 9007199254740993)', :'pm')), '23514', 'M1 refused: a size above 2^53');
select is((select size_bytes from public.documents where id = :'d1'), 5368709120::bigint, 'M1 allowed: exactly 5 GiB');
select is(public.storage_bytes_in_use('r2') >= 5368709120, true, 'M1 the routing measure still adds up with the largest allowed row');

-- L1: who may finish an upload
create function pg_temp.can(p_actor uuid, p_doc uuid) returns boolean language plpgsql as $$
declare r boolean;
begin perform pg_temp.act(p_actor); r := public.can_i_complete_upload(p_doc); reset role; return r; end $$;
select is(pg_temp.can(:'m', :'d1'), true, 'L1 allowed: the member who started the upload');
select is(pg_temp.can(:'o', :'d1'), true, 'L1 allowed: the owner, for a member''s upload');
select is(pg_temp.can(:'c', :'d1'), false, 'L1 refused: a caregiver who did not start it');
select is(pg_temp.can(:'v', :'d1'), false, 'L1 refused: a viewer');
select is(pg_temp.can(:'o2', :'d1'), false, 'L1 refused: another family''s owner');
select is(pg_temp.can(:'o', '00000000-0000-0000-0000-0000000005ff'), false, 'L1 an unknown document is false, not an error');
select is(has_function_privilege('anon', 'public.can_i_complete_upload(uuid)', 'EXECUTE'), false, 'L1 anon cannot call it');
select is((select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname = 'can_i_write_document'), 0, 'the old broader check is gone from the public API');

-- L2: an upload older than 24 hours cannot become ready (the nightly expiry may be deleting its object)
create function pg_temp.ready(p_doc uuid) returns boolean language plpgsql as $$
declare r boolean;
begin set local role service_role; r := public.mark_upload_ready(p_doc); reset role; return r; end $$;
select is(pg_temp.ready(:'d2'), false, 'L2 refused: a 25-hour-old upload is not marked ready');
select is((select status from public.documents where id = :'d2'), 'uploading', 'L2 and its row is unchanged');
select is(pg_temp.ready(:'d1'), true, 'L2 allowed: a one-hour-old upload becomes ready');
select is(pg_temp.ready(:'d1'), false, 'L2 and a second call changes nothing and says so');

select * from finish();
rollback;
