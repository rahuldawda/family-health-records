-- S5-A9 backend (STORY-009 AC2, STORY-010 AC1; SEC-A9-01 to 07): public.find_duplicate_documents(p_hashes text, a JSON array) returns jsonb, SECURITY INVOKER, execute for `authenticated` only.
-- It answers what the caller's own SELECT on documents answers: ids, dates and Trash state, never a hash. Synthetic data only.
-- (The file name carries STORY-010 only so it does not collide with the qa-lead's acceptance file for STORY-009; the titles carry STORY-009.)
begin;
select plan(34);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
-- the answer as text, or 'err:<sqlstate>:<message>'
create function pg_temp.fd(p_who text, p_hashes text[]) returns text language plpgsql as $f$
declare r text; m text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  select public.find_duplicate_documents(to_jsonb(p_hashes)::text)::text into r; reset role; perform set_config('request.jwt.claims', '', true); return coalesce(r, 'null');
exception when others then
  get stacked diagnostics m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || sqlstate || ':' || m;
end $f$;
-- the profile ids (last two characters) that matched, sorted
create function pg_temp.who(p_who text, p_hashes text[]) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id(p_who));
  select coalesce(string_agg(right(m ->> 'profile_id', 2), ',' order by m ->> 'profile_id'), '') into r
    from jsonb_array_elements(public.find_duplicate_documents(to_jsonb(p_hashes)::text) -> 'matches') m;
  reset role; perform set_config('request.jwt.claims', '', true); return r;
end $f$;

insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, doc_date) values
  (pg_temp.id('c1'), pg_temp.id('a1'), repeat('1', 64), repeat('a', 64), 'application/pdf', 10, 'ready', '2026-03-04'),
  (pg_temp.id('c3'), pg_temp.id('a3'), repeat('2', 64), repeat('b', 64), 'application/pdf', 10, 'ready', null),
  (pg_temp.id('c5'), pg_temp.id('a5'), repeat('1', 64), repeat('a', 64), 'application/pdf', 10, 'ready', '2026-03-04'),  -- other family, same file
  (pg_temp.id('c9'), pg_temp.id('a2'), repeat('5', 64), repeat('e', 64), 'application/pdf', 10, 'ready', '2026-01-01'),  -- child waiting for approval, managed by the caregiver
  (pg_temp.id('c8'), pg_temp.id('a2'), repeat('6', 64), repeat('f', 64), 'application/pdf', 10, 'ready', '2026-01-02'),  -- managed adult, consent withdrawn
  (pg_temp.id('c1'), pg_temp.id('a1'), repeat('7', 64), repeat('7', 64), 'application/pdf', 10, 'uploading', '2026-01-03'),
  (pg_temp.id('c3'), pg_temp.id('a3'), repeat('8', 64), repeat('8', 64), 'application/pdf', 10, 'ready', '2026-05-05');
insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, doc_date, deleted_at, deleted_by) values
  (pg_temp.id('c3'), pg_temp.id('a3'), repeat('4', 64), repeat('d', 64), 'application/pdf', 10, 'ready', '2026-02-02', '2026-12-13 10:00:00+00', pg_temp.id('a3')),
  (pg_temp.id('c1'), pg_temp.id('a1'), repeat('8', 64), repeat('8', 64), 'application/pdf', 10, 'ready', '2026-06-06', '2026-12-14 10:00:00+00', pg_temp.id('a1'));

-- catalog (SEC-A9-06, 07)
select has_function('public', 'find_duplicate_documents', array['text'], 'STORY-009 AC2 public.find_duplicate_documents(text) exists');
select is((select prorettype::regtype::text from pg_proc where oid = 'public.find_duplicate_documents(text)'::regprocedure), 'jsonb', 'STORY-009 AC2 it returns jsonb');
select is((select prosecdef from pg_proc where oid = 'public.find_duplicate_documents(text)'::regprocedure), false, 'STORY-009 AC2 it is SECURITY INVOKER');
select ok(exists (select 1 from pg_proc p, unnest(coalesce(p.proconfig, '{}')) c where p.oid = 'public.find_duplicate_documents(text)'::regprocedure and c ~ '^search_path=("")?$'), 'STORY-009 AC2 it fixes an empty search_path');
select is(has_function_privilege('anon', 'public.find_duplicate_documents(text)', 'execute'), false, 'STORY-009 AC2 anon cannot run it');
select is(has_function_privilege('authenticated', 'public.find_duplicate_documents(text)', 'execute'), true, 'STORY-009 AC2 a signed-in account can');
select is((select count(*)::int from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
            where i.indrelid = 'public.documents'::regclass and i.indisunique and a.attname in ('sha256', 'source_sha256')), 0, 'STORY-009 AC2 no unique index covers sha256 or source_sha256 (SEC-A9-07)');

-- role visibility (SEC-A9-01): every role finds the owner's file, by sha256 and by source_sha256
select is(pg_temp.who('a1', array[repeat('1', 64)]), 'c1', 'STORY-009 AC2 the owner finds a match by sha256');
select is(pg_temp.who('a2', array[repeat('a', 64)]), 'c1', 'STORY-009 AC2 a caregiver finds a match by source_sha256');
select is(pg_temp.who('a3', array[repeat('1', 64), repeat('a', 64)]), 'c1', 'STORY-009 AC2 a member finds it, and one document is one match');
select is(pg_temp.who('a4', array[repeat('1', 64)]), 'c1', 'STORY-009 AC2 a viewer is answered what the own SELECT answers');
select is(pg_temp.fd('a1', array[repeat('9', 64)]), '{"matches": []}', 'STORY-009 AC2 an unknown hash gives an empty list');
-- other family (SEC-A9-02): c5 has the same hashes
select is(pg_temp.who('a5', array[repeat('1', 64)]), 'c5', 'STORY-009 AC2 the other family sees only its own copy');
select is(pg_temp.who('a6', array[repeat('2', 64)]), '', 'STORY-009 AC2 nobody in another family matches a file of this family');
-- hidden profiles (SEC-A9-03)
select is(pg_temp.who('a1', array[repeat('5', 64)]) || '|' || pg_temp.who('a2', array[repeat('5', 64)]), 'c9|c9', 'STORY-009 AC2 the owner and the creator find the waiting child''s file');
select is(pg_temp.who('a3', array[repeat('5', 64)]) || pg_temp.who('a4', array[repeat('5', 64)]), '', 'STORY-009 AC2 a member and a viewer get nothing for the waiting child');
select is(pg_temp.who('a1', array[repeat('6', 64)]) || '|' || pg_temp.who('a2', array[repeat('6', 64)]), 'c8|c8', 'STORY-009 AC2 the owner and the creator find the withdrawn managed adult''s file');
select is(pg_temp.who('a3', array[repeat('6', 64)]) || pg_temp.who('a4', array[repeat('6', 64)]), '', 'STORY-009 AC2 a member and a viewer get nothing for the withdrawn managed adult');
-- a login profile whose consent is withdrawn is visible to nobody
update public.consent_records set withdrawn_at = now() where account_id = pg_temp.id('a3') and kind = 'family_visibility';
select is(pg_temp.who('a1', array[repeat('2', 64)]) || pg_temp.who('a2', array[repeat('2', 64)]), '', 'STORY-009 AC2 a login profile with withdrawn consent matches for nobody');
update public.consent_records set withdrawn_at = null where account_id = pg_temp.id('a3') and kind = 'family_visibility';
select is(pg_temp.who('a1', array[repeat('2', 64)]), 'c3', 'STORY-009 AC2 the same profile matches again with live consent');

-- shape (SEC-A9-04)
select is((select array_agg(k order by k) from jsonb_object_keys((public.find_duplicate_documents(to_jsonb(array[repeat('1', 64)])::text) -> 'matches') -> 0) k),
          array['deleted_at', 'doc_date', 'document_id', 'in_trash', 'profile_id', 'saved_on'], 'STORY-009 AC2 the keys are exactly the six named ones');
select ok(pg_temp.fd('a1', array[repeat('1', 64), repeat('a', 64)]) !~ '[0-9a-f]{64}', 'STORY-009 AC2 no 64-hex string appears anywhere in the answer');
-- Trash and status (SEC-A9-05)
select is(pg_temp.fd('a1', array[repeat('8', 64)])::jsonb -> 'matches' -> 0 ->> 'in_trash', 'false', 'STORY-009 AC2 a live match comes before a match in the Trash');
select is(pg_temp.fd('a1', array[repeat('8', 64)])::jsonb -> 'matches' -> 1 ->> 'in_trash', 'true', 'STORY-009 AC2 a document in the Trash matches with in_trash true');
select ok((pg_temp.fd('a1', array[repeat('4', 64)])::jsonb -> 'matches' -> 0 ->> 'deleted_at') is not null, 'STORY-009 AC2 the Trash date is returned for a trashed match');
select is(pg_temp.who('a1', array[repeat('7', 64)]), '', 'STORY-009 AC2 a document that is still uploading is not "already saved"');

-- refusals (SEC-A9-06)
select is(pg_temp.fd('a1', array[repeat('1', 64), repeat('2', 64), repeat('3', 64)]), 'err:P0001:bad_request', 'STORY-009 AC2 three entries are refused with the fixed word and no hash');
select is(pg_temp.fd('a1', array['NOT-A-HASH', repeat('A', 64)]) || pg_temp.fd('a1', array[repeat('1', 63), repeat('1', 65)]), '{"matches": []}{"matches": []}', 'STORY-009 AC2 text that is not 64 lower-case hex is ignored, never an error');
select is(pg_temp.fd('a1', null) || pg_temp.fd('a1', '{}'), '{"matches": []}{"matches": []}', 'STORY-009 AC2 a null or empty list gives an empty list');
select is(pg_temp.fd('anon', array[repeat('1', 64)]), 'err:42501:permission denied for function find_duplicate_documents', 'STORY-009 AC2 anon is refused');

-- POST only as a server rule: PostgREST sets request.method; GET and HEAD are refused with a fixed word, POST and no value work
create function pg_temp.fdm(p_method text) returns text language plpgsql as $f$
declare r text; m text;
begin
  perform set_config('request.method', p_method, true); perform pg_temp.act(pg_temp.id('a1'));
  select public.find_duplicate_documents(to_jsonb(array[repeat('1', 64)])::text)::text into r; reset role; perform set_config('request.method', '', true); perform set_config('request.jwt.claims', '', true); return 'ok';
exception when others then
  get stacked diagnostics m = message_text; reset role; perform set_config('request.method', '', true); perform set_config('request.jwt.claims', '', true); return 'err:' || sqlstate || ':' || m;
end $f$;
select is(pg_temp.fdm('GET'), 'err:P0001:method_not_allowed', 'STORY-009 AC2 a GET is refused with the fixed word and no hash');
select is(pg_temp.fdm('HEAD'), 'err:P0001:method_not_allowed', 'STORY-009 AC2 a HEAD is refused');
select is(pg_temp.fdm('POST'), 'ok', 'STORY-009 AC2 a POST works');
select is(pg_temp.fdm(''), 'ok', 'STORY-009 AC2 no request.method (direct SQL) works');

select * from finish();
rollback;
