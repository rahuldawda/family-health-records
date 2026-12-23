-- Security S5-A6 R6 (plan review P-M7), shared with S5-A9: the duplicate check of create-upload moves from a GET whose URL held both hashes to a POST-only RPC,
--   public.find_duplicates(p_profile uuid, p_hashes text[]) returns boolean      SECURITY INVOKER, search_path '', execute for `authenticated` only.
--   true when the profile has a live (not trashed) document whose sha256 or source_sha256 is one of the hashes; false otherwise. It returns a boolean and no id. Row-level security applies as the caller: a profile the
--   caller cannot see answers false (never "exists"), so the answer reveals nothing about another family or a hidden profile. A hash that is not 64 lower-case hex characters, and a null or empty array, answer false: never an error.
-- The URL half of R6 (no 64-hex string in any request URL of the function) is a code and review point in docs/testing/s5/S5-A6.md. Synthetic data only.
begin;
select plan(17);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.dup(p_who text, p_profile text, p_hashes text[]) returns text language plpgsql as $f$
declare r text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  select public.find_duplicates(pg_temp.id(p_profile), array_to_json(p_hashes)::text)::text into r; reset role; perform set_config('request.jwt.claims', '', true); return coalesce(r, 'null');
exception when others then reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || sqlstate; end $f$;

-- c1 (owner) has a document saved as repeat('1',64) from a source repeat('a',64); c3 (member) has one saved as repeat('2',64); the other family's c5 has repeat('3',64); c3 also has a trashed one, repeat('4',64)
insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status) values
  (pg_temp.id('c1'), pg_temp.id('a1'), repeat('1', 64), repeat('a', 64), 'application/pdf', 10, 'ready'),
  (pg_temp.id('c3'), pg_temp.id('a3'), repeat('2', 64), repeat('b', 64), 'application/pdf', 10, 'ready'),
  (pg_temp.id('c5'), pg_temp.id('a5'), repeat('3', 64), repeat('c', 64), 'application/pdf', 10, 'ready');
insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, deleted_at, deleted_by) values
  (pg_temp.id('c3'), pg_temp.id('a3'), repeat('4', 64), repeat('d', 64), 'application/pdf', 10, 'ready', now(), pg_temp.id('a3'));

select has_function('public', 'find_duplicates', array['uuid', 'text'], 'STORY-001 R6 public.find_duplicates(uuid, text) exists');
select is((select prorettype::regtype::text from pg_proc where oid = 'public.find_duplicates(uuid, text)'::regprocedure), 'boolean', 'STORY-001 R6 it returns a boolean and no id');
select is((select prosecdef from pg_proc where oid = 'public.find_duplicates(uuid, text)'::regprocedure), false, 'STORY-001 R6 it is SECURITY INVOKER: row-level security decides what the caller can see');
select ok(exists (select 1 from pg_proc p, unnest(coalesce(p.proconfig, '{}')) c where p.oid = 'public.find_duplicates(uuid, text)'::regprocedure and c ~ '^search_path=("")?$'), 'STORY-001 R6 it fixes an empty search_path');
select is(has_function_privilege('anon', 'public.find_duplicates(uuid, text)', 'execute'), false, 'STORY-001 R6 anon cannot run it');
select is(has_function_privilege('authenticated', 'public.find_duplicates(uuid, text)', 'execute'), true, 'STORY-001 R6 a signed-in account can');

select is(pg_temp.dup('a1', 'c1', array[repeat('1', 64)]), 'true', 'STORY-001 R6 the stored file''s hash is found');
select is(pg_temp.dup('a1', 'c1', array[repeat('a', 64)]), 'true', 'STORY-001 R6 the hash of the file as picked (source_sha256) is found');
select is(pg_temp.dup('a1', 'c1', array[repeat('9', 64), repeat('1', 64)]), 'true', 'STORY-001 R6 one match among several hashes is enough');
select is(pg_temp.dup('a1', 'c1', array[repeat('9', 64), repeat('8', 64)]), 'false', 'STORY-001 R6 no match is false');
select is(pg_temp.dup('a1', 'c1', array[repeat('2', 64)]), 'false', 'STORY-001 R6 a file saved for another person is not a repeat for this profile');
select is(pg_temp.dup('a1', 'c3', array[repeat('4', 64)]), 'false', 'STORY-001 R6 a file in the Trash is not a repeat');
select is(pg_temp.dup('a1', 'c5', array[repeat('3', 64)]), 'false', 'STORY-001 R6 a profile of another family answers false, the same as a profile with no match: nothing is revealed');
select is(pg_temp.dup('a3', 'c1', array[repeat('1', 64)]), 'true', 'STORY-001 R6 a member can see the owner''s profile, so a repeat there is found (every role reads the family)');
select is(pg_temp.dup('a1', 'c1', array['NOT-A-HASH', repeat('A', 64), repeat('1', 63)]), 'false', 'STORY-001 R6 text that is not 64 lower-case hex characters is false, never an error');
select is(pg_temp.dup('a1', 'c1', null) || pg_temp.dup('a1', 'c1', '{}'), 'falsefalse', 'STORY-001 R6 a null or an empty list is false');
select is(pg_temp.dup('anon', 'c1', array[repeat('1', 64)]), 'err:42501', 'STORY-001 R6 anon is refused');

select * from finish();
rollback;
