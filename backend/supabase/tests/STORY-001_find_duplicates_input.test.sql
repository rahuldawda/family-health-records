-- STORY-001 R6 (follow-up, security Low): a wrong shape of p_hashes must never put a hash in an error, which goes to the caller and to the database log.
-- With p_hashes text[], a bare string or a JSON string is cast by Postgres before the function runs: `malformed array literal: "<hash>"`. With p_hashes text the function checks the shape itself and answers a fixed word.
-- Also: an upload that never finished (status `uploading`) is not a stored report, so it is not a duplicate.
-- FAILS until the fix (find_duplicates(uuid, text), ready documents only, like find_duplicate_documents of S5-A9). Synthetic data only; no assertion prints a hash.
begin;
select plan(10);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
-- the answer, or the error's word; 'leaked' when the error text holds the hash
create function pg_temp.dup(p_hashes text, p_method text default '') returns text language plpgsql as $f$
declare r text; m text;
begin
  perform pg_temp.act(pg_temp.id('a1'));
  perform set_config('request.method', p_method, true);
  execute format('select public.find_duplicates(%L, %L)::text', pg_temp.id('c1'), p_hashes) into r;
  reset role; return r;
exception when others then
  get stacked diagnostics m = message_text; reset role;
  return case when position(repeat('1', 64) in m) > 0 then 'leaked' else m end;
end $f$;

insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status) values
  (pg_temp.id('c1'), pg_temp.id('a1'), repeat('1', 64), repeat('a', 64), 'application/pdf', 10, 'ready');

select has_function('public', 'find_duplicates', array['uuid', 'text'], 'STORY-001 R6 p_hashes is text: the function, not Postgres, reads it');
select hasnt_function('public', 'find_duplicates', array['uuid', 'text[]'], 'STORY-001 R6 and the text[] form is gone');
select is(pg_temp.dup('["' || repeat('1', 64) || '"]'), 'true', 'STORY-001 R6 a JSON array, as the Edge Function posts it, still finds the file');
select is(pg_temp.dup(repeat('1', 64)), 'bad_request', 'STORY-001 R6 a bare hash is bad_request and is not echoed');
select is(pg_temp.dup('"' || repeat('1', 64) || '"'), 'bad_request', 'STORY-001 R6 a JSON string is bad_request');
select is(pg_temp.dup('{"sha256":"' || repeat('1', 64) || '"}'), 'bad_request', 'STORY-001 R6 a JSON object is bad_request');
select is(pg_temp.dup(repeat('1', 64), 'GET'), 'method_not_allowed', 'STORY-001 R6 over GET nothing is read');
select is(pg_temp.dup(null), 'false', 'STORY-001 R6 no value answers false, as before');

-- an unfinished upload is not a duplicate; a finished one is. Asked in whichever form the function has, so that each case fails for its own reason before the fix.
create function pg_temp.found(p_hash text) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id('a1'));
  execute format('select public.find_duplicates(%L, %L)::text', pg_temp.id('c1'),
    case when to_regprocedure('public.find_duplicates(uuid,text)') is null then '{' || p_hash || '}' else '["' || p_hash || '"]' end) into r;
  reset role; return r;
end $f$;
insert into public.documents (profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status) values
  (pg_temp.id('c1'), pg_temp.id('a1'), repeat('5', 64), repeat('e', 64), 'application/pdf', 10, 'uploading');
select is(pg_temp.found(repeat('5', 64)) || ' ' || pg_temp.found(repeat('e', 64)), 'false false', 'STORY-001 an upload that never finished is not a duplicate, by either hash');
select is(pg_temp.found(repeat('1', 64)) || ' ' || pg_temp.found(repeat('a', 64)), 'true true', 'STORY-001 (control) a finished one still is');
select * from finish();
rollback;
