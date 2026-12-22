-- STORY-099 AC5 (slice 4, PR S4-7): R2 bytes in use are the sum of documents.size_bytes for live AND trashed documents with storage_provider = 'r2'.
-- Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-7.
--   public.storage_bytes_in_use(p_provider text) returns bigint     -- 'r2' or 'b2'; SECURITY DEFINER, empty search_path; service_role only (the routing function and ops-usage call it)
--     every family together (it is a measure of the provider's bucket), never null (0 when nothing is stored); any other provider: P0001 invalid_provider
-- Uses the shared fixture and the documents fixture: nine documents of 1001 to 1009 bytes (sum 9045), all made 'ready' here.
begin;
select plan(18);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql
update public.documents set status = 'ready';

create function pg_temp.bytes(p text) returns text language plpgsql as $$
declare r bigint; m text;
begin set local role service_role; r := public.storage_bytes_in_use(p); reset role; return r::text;
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;

select has_function('public', 'storage_bytes_in_use', array['text'], 'STORY-099 AC5 public.storage_bytes_in_use(text) exists');
select is(has_function_privilege('anon', 'public.storage_bytes_in_use(text)', 'EXECUTE') or has_function_privilege('authenticated', 'public.storage_bytes_in_use(text)', 'EXECUTE'), false, 'STORY-099 AC5 no client can call it (it measures every family together)');
select is(has_function_privilege('service_role', 'public.storage_bytes_in_use(text)', 'EXECUTE'), true, 'STORY-099 AC5 service_role can');
select is((select prosecdef and proconfig = array['search_path=""'] from pg_proc where proname = 'storage_bytes_in_use' and pronamespace = 'public'::regnamespace), true, 'STORY-099 AC5 SECURITY DEFINER with an empty search_path');

select is(pg_temp.bytes('r2'), '9045', 'STORY-099 AC5 all nine fixture documents are on r2 by default: 1001 + ... + 1009 = 9045, across both families');
select is(pg_temp.bytes('b2'), '0', 'STORY-099 AC5 nothing is on b2, and the answer is 0, not null');

-- trashed documents count
update public.documents set deleted_at = now(), deleted_by = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000d3';
select is(pg_temp.bytes('r2'), '9045', 'STORY-099 AC5 a document in the trash (1003 bytes) still counts: the file is still in the bucket');
-- the provider column decides
update public.documents set storage_provider = 'b2' where id = '00000000-0000-0000-0000-0000000000d4';
select is(pg_temp.bytes('r2'), '8041', 'STORY-099 AC5 a document recorded on b2 (1004 bytes) no longer counts for r2');
select is(pg_temp.bytes('b2'), '1004', 'STORY-099 AC5 and counts for b2');
update public.documents set deleted_at = now(), deleted_by = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000d4';
select is(pg_temp.bytes('b2'), '1004', 'STORY-099 AC5 a trashed b2 document counts for b2 too');
-- a purged document (its row is gone) does not count
update public.lab_values set source_deleted = true, page_no = null; -- what the purge does before the row goes (S5-A10, TL-4)
delete from public.documents where id = '00000000-0000-0000-0000-0000000000d1';
select is(pg_temp.bytes('r2'), '7040', 'STORY-099 AC5 a purged document (1001 bytes, the row deleted) is no longer counted');
-- sizes beyond 32 bits
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status) values
  ('00000000-0000-0000-0000-0000000000db', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', repeat('b', 64), repeat('c', 64), 'application/pdf', 5000000000, 'ready');
select is(pg_temp.bytes('r2'), '5000007040', 'STORY-099 AC5 a 5 GB total does not overflow (bigint)');
-- the fixture's other-family document is counted: it is one bucket
select is((select count(*)::int from public.documents d join public.profiles p on p.id = d.profile_id where p.group_id = '00000000-0000-0000-0000-0000000000b2'), 1, 'STORY-099 AC5 (setup check) one remaining document belongs to the other family');
delete from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c5';
select is(pg_temp.bytes('r2'), '5000006034', 'STORY-099 AC5 removing the other family''s 1006 bytes lowers the same total: the measure is of the whole bucket');
-- other providers and nothing at all
select is(pg_temp.bytes('s3'), 'invalid_provider', 'STORY-099 AC5 any provider other than r2 and b2 is refused');
select is(pg_temp.bytes(null), 'invalid_provider', 'STORY-099 AC5 and so is null');
select is(pg_temp.bytes('R2'), 'invalid_provider', 'STORY-099 AC5 and a different case');
delete from public.documents;
select is(pg_temp.bytes('r2') || '/' || pg_temp.bytes('b2'), '0/0', 'STORY-099 AC5 with no documents both are 0');

select * from finish();
rollback;
