-- STORY-009 AC-2 (database side), S5-A9 acceptance (qa-lead, 22 Dec 2026; docs/testing/s5/S5-A9.md, security SEC-A9-01 to SEC-A9-07 in docs/security/S5-A9-plan.md).
--   public.find_duplicate_documents(p_hashes text, a JSON array) returns jsonb   SECURITY INVOKER, stable, search_path '', execute for `authenticated` only, called by POST.
--   Answer: {"matches": [{document_id, profile_id, doc_date, saved_on, in_trash, deleted_at}, ...]}: at most 10, the ones not in the Trash first, newest first. Only status = 'ready' rows.
--   Never a hash. Row-level security applies as the caller (documents_select_visible), so it adds no visibility: Trash rows of a visible profile are returned, hidden profiles and other families never.
--   At most 2 entries (more raises P0001 bad_request, no value in the message); an entry that is not 64 lower-case hex characters is ignored; null and the empty array answer {"matches": []}.
-- Synthetic data only. Hashes are repeats of one hex digit. The Trash date of the sentence (deleted_at plus 30 days) is the app's rule, tested in core.
begin;
select plan(90);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.did(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
-- the answer as the caller gets it; an error becomes {"err": sqlstate, "msg": message}
create function pg_temp.fd(p_who text, p_hashes text[]) returns jsonb language plpgsql as $f$
declare r jsonb;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  r := public.find_duplicate_documents(to_jsonb(p_hashes)::text); reset role; perform set_config('request.jwt.claims', '', true); return r;
exception when others then
  declare s text := sqlstate; m text := sqlerrm; begin reset role; perform set_config('request.jwt.claims', '', true); return jsonb_build_object('err', s, 'msg', m); end;
end $f$;
-- the document ids of the answer, sorted, as text
create function pg_temp.ids(j jsonb) returns text language sql immutable as $f$ select coalesce(string_agg(m ->> 'document_id', ',' order by m ->> 'document_id'), '') from jsonb_array_elements(coalesce(j -> 'matches', '[]'::jsonb)) m $f$;
create function pg_temp.profiles(j jsonb) returns text language sql immutable as $f$ select coalesce(string_agg(m ->> 'profile_id', ',' order by m ->> 'document_id'), '') from jsonb_array_elements(coalesce(j -> 'matches', '[]'::jsonb)) m $f$;
-- what a plain SELECT answers for the same caller (the function must add nothing and miss nothing): ready rows whose sha256 or source_sha256 is in the list
create function pg_temp.sel(p_who text, p_hashes text[]) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.act(pg_temp.id(p_who));
  select coalesce(string_agg(id::text, ',' order by id::text), '') into r from public.documents where status = 'ready' and (sha256 = any (p_hashes) or source_sha256 = any (p_hashes));
  reset role; perform set_config('request.jwt.claims', '', true); return r;
end $f$;

-- ---------- seed (the service role; created_at is kept as given outside a signed-in insert)
-- c1 owner: D1 sha 1 / source a.   c3 member: D2 sha 2 / source b.   c5 (family two): D3 sha 3 / source c.
-- c3: D4 in the Trash (sha 4 / d, deleted 13 Dec 2026), D5 still uploading (sha 8 / c..c1).   c7 (managed adult, live agreement): D6 sha 5 / e.
-- c8 (managed adult, agreement withdrawn, managed by the caregiver): D7 sha 6 / f.   c9 (child waiting for the owner): D8 sha 7 / 0.   c8: D9 in the Trash (sha e..e1).
-- c5: D10 in the Trash (family two, sha f..f1).   c4 (the viewer's own profile): D11 sha 0..0b / source 0..0c (hidden after the viewer withdraws consent, below).
-- c3: twelve copies of sha 9 (six live, six in the Trash) for the cap and the order.
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, doc_date, created_at) values
  (pg_temp.did('d1'), pg_temp.id('c1'), pg_temp.id('a1'), repeat('1', 64), repeat('a', 64), 'application/pdf', 10, 'ready', '2026-06-14', '2026-06-15 10:00:00+00'),
  (pg_temp.did('d2'), pg_temp.id('c3'), pg_temp.id('a3'), repeat('2', 64), repeat('b', 64), 'application/pdf', 10, 'ready', null, '2026-07-02 10:00:00+00'),
  (pg_temp.did('d3'), pg_temp.id('c5'), pg_temp.id('a5'), repeat('3', 64), repeat('c', 64), 'application/pdf', 10, 'ready', '2026-05-01', '2026-05-02 10:00:00+00'),
  (pg_temp.did('d5'), pg_temp.id('c3'), pg_temp.id('a3'), repeat('8', 64), repeat('c', 63) || '1', 'application/pdf', 10, 'uploading', null, '2026-12-01 10:00:00+00'),
  (pg_temp.did('d6'), pg_temp.id('c7'), pg_temp.id('a2'), repeat('5', 64), repeat('e', 64), 'application/pdf', 10, 'ready', '2026-01-20', '2026-01-21 10:00:00+00'),
  (pg_temp.did('d7'), pg_temp.id('c8'), pg_temp.id('a2'), repeat('6', 64), repeat('f', 64), 'application/pdf', 10, 'ready', '2026-02-10', '2026-02-11 10:00:00+00'),
  (pg_temp.did('d8'), pg_temp.id('c9'), pg_temp.id('a2'), repeat('7', 64), repeat('0', 64), 'application/pdf', 10, 'ready', '2026-03-10', '2026-03-11 10:00:00+00'),
  (pg_temp.did('db'), pg_temp.id('c4'), pg_temp.id('a4'), repeat('0', 63) || 'b', repeat('0', 63) || 'c', 'application/pdf', 10, 'ready', '2026-04-10', '2026-04-11 10:00:00+00');
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, doc_date, created_at, deleted_at, deleted_by) values
  (pg_temp.did('d4'), pg_temp.id('c3'), pg_temp.id('a3'), repeat('4', 64), repeat('d', 64), 'application/pdf', 10, 'ready', '2026-09-09', '2026-09-10 10:00:00+00', '2026-12-13 10:00:00+00', pg_temp.id('a3')),
  (pg_temp.did('d9'), pg_temp.id('c8'), pg_temp.id('a2'), repeat('e', 63) || '1', repeat('d', 63) || '2', 'application/pdf', 10, 'ready', '2026-08-08', '2026-08-09 10:00:00+00', '2026-12-10 10:00:00+00', pg_temp.id('a2')),
  (pg_temp.did('da'), pg_temp.id('c5'), pg_temp.id('a5'), repeat('f', 63) || '1', repeat('d', 63) || '3', 'application/pdf', 10, 'ready', '2026-08-08', '2026-08-09 10:00:00+00', '2026-12-10 10:00:00+00', pg_temp.id('a5'));
-- twelve copies on c3: live ones created on 1 to 6 Nov, trashed ones on 7 to 12 Nov (so "newest first" and "not in the Trash first" are different orders)
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status, doc_date, created_at, deleted_at, deleted_by)
  select pg_temp.did('9' || to_hex(n)), pg_temp.id('c3'), pg_temp.id('a3'), repeat('9', 64), repeat('a', 62) || '0' || to_hex(n), 'application/pdf', 10, 'ready', null,
         ('2026-11-' || lpad(n::text, 2, '0') || ' 10:00:00+00')::timestamptz, case when n > 6 then '2026-12-01 10:00:00+00'::timestamptz end, case when n > 6 then pg_temp.id('a3') end
    from generate_series(1, 12) n;
-- the viewer's own consent is withdrawn: nobody can read the viewer's profile (a login profile whose own consent is gone)
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where account_id = pg_temp.id('a4') and kind = 'family_visibility';

-- ---------- the catalogue (SEC-A9-06)
select has_function('public', 'find_duplicate_documents', array['text'], 'STORY-009 AC-2 public.find_duplicate_documents(text) exists');
select is((select prorettype::regtype::text from pg_proc where oid = 'public.find_duplicate_documents(text)'::regprocedure), 'jsonb', 'STORY-009 AC-2 it returns jsonb (an object, because the app''s post() helper reads object bodies)');
select is((select prosecdef from pg_proc where oid = 'public.find_duplicate_documents(text)'::regprocedure), false, 'STORY-009 AC-2 SEC-A9-06 it is SECURITY INVOKER: row-level security decides what the caller can see');
select ok(exists (select 1 from pg_proc p, unnest(coalesce(p.proconfig, '{}')) c where p.oid = 'public.find_duplicate_documents(text)'::regprocedure and c ~ '^search_path=("")?$'), 'STORY-009 AC-2 SEC-A9-06 it fixes an empty search_path');
select is(has_function_privilege('anon', 'public.find_duplicate_documents(text)', 'execute'), false, 'STORY-009 AC-2 SEC-A9-06 anon cannot run it');
select is(has_function_privilege('authenticated', 'public.find_duplicate_documents(text)', 'execute'), true, 'STORY-009 AC-2 SEC-A9-06 a signed-in account can');
select is((select count(*)::int from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = 'public.find_duplicate_documents(text)'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE'), 0, 'STORY-009 AC-2 SEC-A9-06 PUBLIC has no execute');
select is((select provolatile::text from pg_proc where oid = 'public.find_duplicate_documents(text)'::regprocedure), 's', 'STORY-009 AC-2 it is STABLE (a read)');
select is((select count(*)::int from pg_proc where proname = 'find_duplicate_documents' and pronamespace = 'public'::regnamespace), 1, 'STORY-009 AC-2 there is no overload of that name (PostgREST picks an overload by argument names)');
select has_function('public', 'find_duplicates', array['uuid', 'text[]'], 'STORY-009 AC-2 guard: the backstop public.find_duplicates(uuid, text[]) of create-upload is still there, unchanged');
select is((select prorettype::regtype::text from pg_proc where oid = 'public.find_duplicates(uuid, text[])'::regprocedure), 'boolean', 'STORY-009 AC-2 guard: it still returns a boolean');

-- ---------- SEC-A9-01: every role finds a match by sha256 and, separately, by source_sha256
select is(pg_temp.fd('a1', array[repeat('1', 64)]) -> 'matches' -> 0 ->> 'document_id', pg_temp.did('d1')::text, 'STORY-009 AC-2 SEC-A9-01 the owner finds the document by sha256 (document id)');
select is(pg_temp.fd('a1', array[repeat('1', 64)]) -> 'matches' -> 0 ->> 'profile_id', pg_temp.id('c1')::text, 'STORY-009 AC-2 SEC-A9-01 the owner gets the profile it belongs to');
select is(pg_temp.fd('a2', array[repeat('a', 64)]) -> 'matches' -> 0 ->> 'document_id', pg_temp.did('d1')::text, 'STORY-009 AC-2 SEC-A9-01 the caregiver finds the owner''s document by source_sha256 (the file as it was picked)');
select is(pg_temp.fd('a3', array[repeat('1', 64)]) -> 'matches' -> 0 ->> 'profile_id', pg_temp.id('c1')::text, 'STORY-009 AC-2 SEC-A9-01 a member finds a document of another person: the match is group-wide, as the matrix lets every role view every profile');
select is(pg_temp.fd('a3', array[repeat('b', 64)]) -> 'matches' -> 0 ->> 'document_id', pg_temp.did('d2')::text, 'STORY-009 AC-2 SEC-A9-01 a member finds the own document by source_sha256');
select is(pg_temp.fd('a1', array[repeat('2', 64)]) -> 'matches' -> 0 ->> 'profile_id', pg_temp.id('c3')::text, 'STORY-009 AC-2 SEC-A9-01 the owner finds the member''s document by sha256');
select is(pg_temp.fd('a2', array[repeat('2', 64)]) -> 'matches' -> 0 ->> 'document_id', pg_temp.did('d2')::text, 'STORY-009 AC-2 SEC-A9-01 the caregiver finds the member''s document by sha256');
select is(pg_temp.ids(pg_temp.fd('a1', array[repeat('b', 64), repeat('1', 64)])), pg_temp.did('d1')::text || ',' || pg_temp.did('d2')::text, 'STORY-009 AC-2 SEC-A9-01 two hashes in one call give both matches, one entry per document');
select is(jsonb_array_length(pg_temp.fd('a1', array[repeat('1', 64), repeat('a', 64)]) -> 'matches'), 1, 'STORY-009 AC-2 SEC-A9-01 a document that matches through both of its hashes is listed once');
select is(pg_temp.ids(pg_temp.fd('a4', array[repeat('1', 64)])), '', 'STORY-009 AC-2 SEC-A9-01 premise: the viewer''s own consent is withdrawn in this fixture, so the viewer reads nothing at all; a viewer with live consent is checked further down');
select is(pg_temp.fd('a1', array[repeat('7', 63) || 'z']), '{"matches": []}'::jsonb, 'STORY-009 AC-2 SEC-A9-01 an unknown hash gives {"matches": []}');
select is(pg_temp.fd('a1', array[repeat('0', 64), repeat('7', 64)]) -> 'matches' -> 0 ->> 'profile_id', pg_temp.id('c9')::text, 'STORY-009 AC-2 SEC-A9-01 the owner sees a child waiting for approval (the owner always reads managed people)');
select is(pg_temp.fd('a1', array[repeat('0', 64), repeat('0', 64)]) -> 'matches' -> 0 ->> 'document_id', pg_temp.did('d8')::text, 'STORY-009 AC-2 SEC-A9-01 the same hash twice in the list is not an error and finds the match once');

-- ---------- SEC-A9-02: another family
select is(pg_temp.ids(pg_temp.fd('a1', array[repeat('3', 64), repeat('c', 64)])) || pg_temp.ids(pg_temp.fd('a2', array[repeat('3', 64), repeat('c', 64)])) || pg_temp.ids(pg_temp.fd('a3', array[repeat('3', 64), repeat('c', 64)])), '', 'STORY-009 AC-2 SEC-A9-02 a file saved in the second family gives no match to the owner, caregiver or member of the first');
select is(pg_temp.ids(pg_temp.fd('a5', array[repeat('3', 64)])), pg_temp.did('d3')::text, 'STORY-009 AC-2 SEC-A9-02 the second family''s owner finds it (the control: the data is there)');
select is(pg_temp.ids(pg_temp.fd('a5', array[repeat('1', 64), repeat('2', 64)])) || pg_temp.ids(pg_temp.fd('a6', array[repeat('1', 64), repeat('a', 64)])), '', 'STORY-009 AC-2 SEC-A9-02 and the first family''s files give nothing to the second family');

-- ---------- SEC-A9-03: hidden profiles
select is(pg_temp.ids(pg_temp.fd('a2', array[repeat('6', 64), repeat('7', 64)])), pg_temp.did('d7')::text || ',' || pg_temp.did('d8')::text, 'STORY-009 AC-2 SEC-A9-03 the caregiver who created them matches the withdrawn managed adult and the child waiting for approval');
select is(pg_temp.ids(pg_temp.fd('a1', array[repeat('6', 64), repeat('7', 64)])), pg_temp.did('d7')::text || ',' || pg_temp.did('d8')::text, 'STORY-009 AC-2 SEC-A9-03 the owner matches them too');
select is(pg_temp.ids(pg_temp.fd('a3', array[repeat('6', 64), repeat('7', 64)])), '', 'STORY-009 AC-2 SEC-A9-03 a member gets none of them');
select is(pg_temp.ids(pg_temp.fd('a3', array[repeat('0', 64), repeat('f', 64)])), '', 'STORY-009 AC-2 SEC-A9-03 a member gets none of them by source_sha256 either');
select is(pg_temp.ids(pg_temp.fd('a4', array[repeat('6', 64), repeat('7', 64)])), '', 'STORY-009 AC-2 SEC-A9-03 a viewer, called by hand, gets none of them');
select is(pg_temp.ids(pg_temp.fd('a1', array[repeat('0', 63) || 'b', repeat('0', 63) || 'c'])) || pg_temp.ids(pg_temp.fd('a2', array[repeat('0', 63) || 'b', repeat('0', 63) || 'c'])) || pg_temp.ids(pg_temp.fd('a3', array[repeat('0', 63) || 'b', repeat('0', 63) || 'c'])), '', 'STORY-009 AC-2 SEC-A9-03 a login profile whose own consent is withdrawn matches for nobody (owner, caregiver, member)');
select is(pg_temp.sel('a1', array[repeat('0', 63) || 'b']), '', 'STORY-009 AC-2 SEC-A9-03 premise: a plain select of the owner does not see that document either, so the function adds nothing');
-- another caregiver: the member becomes a caregiver (rolled back to the savepoint) and still does not see another creator's hidden people
savepoint other_caregiver;
update public.memberships set role = 'caregiver' where account_id = pg_temp.id('a3');
select is(pg_temp.ids(pg_temp.fd('a3', array[repeat('6', 64), repeat('7', 64)])), '', 'STORY-009 AC-2 SEC-A9-03 another caregiver does not match a withdrawn managed adult or a waiting child that a different caregiver created');
rollback to savepoint other_caregiver;

-- ---------- SEC-A9-04: the shape of the answer, and no hash anywhere in it
select is((select array_agg(k order by k) from (select distinct jsonb_object_keys(m) k from jsonb_array_elements(pg_temp.fd('a1', array[repeat('1', 64), repeat('4', 64)]) -> 'matches') m) s), array['deleted_at', 'doc_date', 'document_id', 'in_trash', 'profile_id', 'saved_on'], 'STORY-009 AC-2 SEC-A9-04 the keys of every match are exactly deleted_at, doc_date, document_id, in_trash, profile_id, saved_on');
select is((select array_agg(k order by k) from jsonb_object_keys(pg_temp.fd('a1', array[repeat('1', 64)])) k), array['matches'], 'STORY-009 AC-2 SEC-A9-04 the answer is an object whose only key is matches');
select is(pg_temp.fd('a1', array[repeat('1', 64)]) -> 'matches' -> 0 ->> 'doc_date', '2026-06-14', 'STORY-009 AC-2 SEC-A9-04 doc_date is the report''s date');
select is(pg_temp.fd('a1', array[repeat('1', 64)]) -> 'matches' -> 0 ->> 'saved_on', '2026-06-15', 'STORY-009 AC-2 SEC-A9-04 saved_on is the day it was added');
select is(pg_temp.fd('a3', array[repeat('2', 64)]) -> 'matches' -> 0 -> 'doc_date', 'null'::jsonb, 'STORY-009 AC-2 SEC-A9-04 a report with no date has doc_date null and still has saved_on');
select is((select bool_or(position(h in t) > 0) from (select pg_temp.fd(w, array[repeat('1', 64), repeat('a', 64)])::text t from unnest(array['a1', 'a2', 'a3']) w) r, (select sha256 h from public.documents union select source_sha256 from public.documents) hs), false, 'STORY-009 AC-2 SEC-A9-04 no hash of any document of the fixture appears in the answer (owner, caregiver, member)');
select is((select bool_or(t ~ '[0-9a-f]{64}' or t ~* 'sha256') from (select pg_temp.fd(w, array[h1, h2])::text t from unnest(array['a1', 'a2', 'a3']) w, (values (repeat('1', 64), repeat('4', 64)), (repeat('9', 64), repeat('e', 64)), (repeat('d', 64), repeat('2', 64))) v (h1, h2)) r), false, 'STORY-009 AC-2 SEC-A9-04 for every role the answer as text holds no 64-hex run and not the word sha256');

-- ---------- SEC-A9-05: Trash, uploading, the cap and the order
select is(pg_temp.fd('a1', array[repeat('4', 64)]) -> 'matches' -> 0 ->> 'in_trash', 'true', 'STORY-009 AC-2 SEC-A9-05 a document in the Trash matches with in_trash true');
select is((pg_temp.fd('a1', array[repeat('4', 64)]) -> 'matches' -> 0 ->> 'deleted_at')::timestamptz, '2026-12-13 10:00:00+00'::timestamptz, 'STORY-009 AC-2 SEC-A9-05 and deleted_at is the table''s value');
select is(pg_temp.fd('a1', array[repeat('1', 64)]) -> 'matches' -> 0 ->> 'in_trash', 'false', 'STORY-009 AC-2 SEC-A9-05 a live document has in_trash false');
select is(pg_temp.fd('a1', array[repeat('1', 64)]) -> 'matches' -> 0 -> 'deleted_at', 'null'::jsonb, 'STORY-009 AC-2 SEC-A9-05 and deleted_at null');
select is(pg_temp.ids(pg_temp.fd('a1', array[repeat('8', 64), repeat('c', 63) || '1'])), '', 'STORY-009 AC-2 SEC-A9-05 a document still uploading does not match, by either hash');
select is(jsonb_array_length(pg_temp.fd('a1', array[repeat('9', 64)]) -> 'matches'), 10, 'STORY-009 AC-2 SEC-A9-05 twelve matches return ten');
select is((select string_agg(m ->> 'in_trash', ',') from jsonb_array_elements(pg_temp.fd('a1', array[repeat('9', 64)]) -> 'matches') m), 'false,false,false,false,false,false,true,true,true,true', 'STORY-009 AC-2 SEC-A9-05 the six that are not in the Trash come first, then four from the Trash');
select is((select string_agg(m ->> 'document_id', ',') from jsonb_array_elements(pg_temp.fd('a1', array[repeat('9', 64)]) -> 'matches') m),
          (select string_agg(pg_temp.did('9' || to_hex(n))::text, ',') from (select n from generate_series(6, 1, -1) n union all select n from generate_series(12, 9, -1) n) o),
          'STORY-009 AC-2 SEC-A9-05 inside each group the newest comes first (live: 6 Nov back to 1 Nov; then Trash: 12 Nov to 9 Nov)');
select is(jsonb_array_length(pg_temp.fd('a4', array[repeat('9', 64)]) -> 'matches'), 0, 'STORY-009 AC-2 SEC-A9-05 premise: the viewer with withdrawn consent reads nothing, so the cap is counted on what the caller can read');

-- ---------- the same set as a plain select, and Trash rows
select is(pg_temp.ids(pg_temp.fd('a1', array[repeat('1', 64), repeat('2', 64)])), pg_temp.sel('a1', array[repeat('1', 64), repeat('2', 64)]), 'STORY-009 AC-2 role visibility: the owner''s document ids equal what a plain select returns (hash pair 1 and 2)');
select is(pg_temp.ids(pg_temp.fd('a2', array[repeat('1', 64), repeat('2', 64)])), pg_temp.sel('a2', array[repeat('1', 64), repeat('2', 64)]), 'STORY-009 AC-2 role visibility: the caregiver, pair 1 and 2');
select is(pg_temp.ids(pg_temp.fd('a3', array[repeat('1', 64), repeat('2', 64)])), pg_temp.sel('a3', array[repeat('1', 64), repeat('2', 64)]), 'STORY-009 AC-2 role visibility: the member, pair 1 and 2');
select is(pg_temp.ids(pg_temp.fd('a1', array[repeat('5', 64), repeat('e', 63) || '1'])), pg_temp.sel('a1', array[repeat('5', 64), repeat('e', 63) || '1']), 'STORY-009 AC-2 role visibility: the owner, a managed adult''s document and a Trash document of a hidden-to-others profile');
select is(pg_temp.ids(pg_temp.fd('a2', array[repeat('5', 64), repeat('e', 63) || '1'])), pg_temp.sel('a2', array[repeat('5', 64), repeat('e', 63) || '1']), 'STORY-009 AC-2 role visibility: the caregiver, same pair');
select is(pg_temp.ids(pg_temp.fd('a3', array[repeat('5', 64), repeat('e', 63) || '1'])), pg_temp.sel('a3', array[repeat('5', 64), repeat('e', 63) || '1']), 'STORY-009 AC-2 role visibility: the member, same pair');
select is(pg_temp.ids(pg_temp.fd('a3', array[repeat('4', 64), repeat('d', 64)])), pg_temp.did('d4')::text, 'STORY-009 AC-2 Trash rows: a Trash document of a visible profile is returned to a member (the select policy has no deleted_at condition)');
select is(pg_temp.ids(pg_temp.fd('a2', array[repeat('e', 63) || '1'])) || '|' || pg_temp.ids(pg_temp.fd('a3', array[repeat('e', 63) || '1'])), pg_temp.did('d9')::text || '|', 'STORY-009 AC-2 Trash rows: a Trash document of a profile hidden from the member is returned to its creator and not to the member');
select is(pg_temp.ids(pg_temp.fd('a1', array[repeat('f', 63) || '1'])) || pg_temp.ids(pg_temp.fd('a3', array[repeat('f', 63) || '1'])), '', 'STORY-009 AC-2 Trash rows: a Trash document of another family is returned to nobody in this family');
select is(pg_temp.ids(pg_temp.fd('a5', array[repeat('f', 63) || '1'])), pg_temp.did('da')::text, 'STORY-009 AC-2 Trash rows: and to its own family''s owner (the control)');
-- a viewer whose consent is live (consent restored for this check): reads the Trash row by hand, and finds the live row
savepoint viewer_live;
update public.consent_records set withdrawn_at = null where account_id = pg_temp.id('a4') and kind = 'family_visibility';
select is(pg_temp.ids(pg_temp.fd('a4', array[repeat('4', 64), repeat('1', 64)])), pg_temp.did('d1')::text || ',' || pg_temp.did('d4')::text, 'STORY-009 AC-2 SEC-A9-01 a viewer with live consent, called by hand, matches a live and a Trash document (Trash is read-only for a viewer, not hidden)');
select is(pg_temp.ids(pg_temp.fd('a4', array[repeat('0', 63) || 'b'])), pg_temp.did('db')::text, 'STORY-009 AC-2 SEC-A9-03 and once the consent is back, the same login profile matches again (the earlier silence was the withdrawal)');
rollback to savepoint viewer_live;

-- ---------- SEC-A9-06: the input rules
select is(pg_temp.fd('a1', array[repeat('1', 64), repeat('2', 64), repeat('3', 64)]) ->> 'err', 'P0001', 'STORY-009 AC-2 SEC-A9-06 three entries raise P0001');
select is(pg_temp.fd('a1', array[repeat('1', 64), repeat('2', 64), repeat('3', 64)]) ->> 'msg', 'bad_request', 'STORY-009 AC-2 SEC-A9-06 with the fixed message bad_request');
select is((select bool_or(position(h in m) > 0) from (select pg_temp.fd('a1', array[repeat('1', 64), repeat('2', 64), repeat('3', 64)]) ->> 'msg' m) x, unnest(array[repeat('1', 64), repeat('2', 64), repeat('3', 64)]) h), false, 'STORY-009 AC-2 SEC-A9-06 the message holds no hash');
select is(pg_temp.ids(pg_temp.fd('a1', array[repeat('1', 64), repeat('2', 64)])), pg_temp.did('d1')::text || ',' || pg_temp.did('d2')::text, 'STORY-009 AC-2 SEC-A9-06 two entries are fine (the stored copy and the original)');
select is(pg_temp.fd('a1', array[repeat('1', 63), repeat('1', 65)]), '{"matches": []}'::jsonb, 'STORY-009 AC-2 SEC-A9-06 an entry of 63 or 65 characters is ignored, never an error');
select is(pg_temp.fd('a1', array[upper(repeat('1', 62)) || 'AB', 'NOT-A-HASH']), '{"matches": []}'::jsonb, 'STORY-009 AC-2 SEC-A9-06 an entry in upper case or not hex is ignored, never an error');
select is(pg_temp.ids(pg_temp.fd('a1', array['NOT-A-HASH', repeat('1', 64)])), pg_temp.did('d1')::text, 'STORY-009 AC-2 SEC-A9-06 a valid hash beside a junk entry still matches');
select is(pg_temp.fd('a1', null)::text || pg_temp.fd('a1', '{}')::text, '{"matches": []}{"matches": []}', 'STORY-009 AC-2 SEC-A9-06 null and the empty array answer {"matches": []}');
select is(pg_temp.fd('anon', array[repeat('1', 64)]) ->> 'err', '42501', 'STORY-009 AC-2 SEC-A9-06 anon is refused');

-- ---------- SEC-A9-07: no unique constraint or index on the hashes, so "Save anyway" can save a second copy
select is((select count(*)::int from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey) where i.indrelid = 'public.documents'::regclass and i.indisunique and a.attname in ('sha256', 'source_sha256')), 0, 'STORY-009 AC-2 SEC-A9-07 no unique index on documents covers sha256 or source_sha256, alone or with other columns');
select is((select count(*)::int from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey) where c.conrelid = 'public.documents'::regclass and c.contype in ('u', 'x') and a.attname in ('sha256', 'source_sha256')), 0, 'STORY-009 AC-2 SEC-A9-07 and no unique or exclusion constraint does');
select is((select count(*)::int from public.documents where profile_id = pg_temp.id('c3') and sha256 = repeat('9', 64)), 12, 'STORY-009 AC-2 SEC-A9-07 twelve rows with one sha256 in one profile inserted fine (seeded above)');

-- ---------- SEC-A9-08 (qa-lead, with the signature change): the argument is text, so the function itself must refuse what is not a JSON array of at most 2 entries, and answer POST only
create function pg_temp.raw(p_text text, p_method text default '') returns jsonb language plpgsql as $f$
declare r jsonb;
begin
  perform pg_temp.act(pg_temp.id('a1'));
  perform set_config('request.method', p_method, true);
  r := public.find_duplicate_documents(p_text); reset role; perform set_config('request.jwt.claims', '', true); perform set_config('request.method', '', true); return r;
exception when others then
  declare s text := sqlstate; m text := sqlerrm; begin reset role; perform set_config('request.jwt.claims', '', true); return jsonb_build_object('err', s, 'msg', m); end;
end $f$;
select is(pg_temp.raw(t) - 'matches', '{"err": "P0001", "msg": "bad_request"}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 ' || what || ' is bad_request, with no value in the answer')
  from (values ('a bare hash that is not JSON', repeat('a', 64)), ('a Postgres array literal', '{' || repeat('1', 64) || '}'), ('truncated JSON', '["' || repeat('1', 64)),
               ('a JSON string', '"' || repeat('1', 64) || '"'), ('a JSON object', '{"sha256": "' || repeat('1', 64) || '"}'), ('a JSON number', '1'), ('JSON null', 'null'), ('an empty string', ''),
               ('an array of 1000 hashes', (select jsonb_agg(repeat('1', 64))::text from generate_series(1, 1000)))) v (what, t);
select is(pg_temp.raw('["' || repeat('1', 1000000) || '"]'), '{"matches": []}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 an entry of a million characters is ignored');
select is(pg_temp.raw('[1, {"sha256": "' || repeat('1', 64) || '"}]'), '{"matches": []}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 entries that are not strings are ignored');
select is(pg_temp.raw('[["' || repeat('1', 64) || '"]]'), '{"matches": []}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 a hash inside a nested array is ignored');
select is(pg_temp.ids(pg_temp.raw('["' || repeat('1', 64) || '"]', 'POST')), pg_temp.did('d1')::text, 'STORY-009 AC-2 SEC-A9-08 control: the same hash in a JSON array, by POST, matches');
select is(pg_temp.raw('["' || repeat('1', 64) || '"]', m) - 'matches', '{"err": "P0001", "msg": "method_not_allowed"}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 ' || m || ' is refused before any hash is read')
  from unnest(array['GET', 'HEAD']) m;

select * from finish();
rollback;
