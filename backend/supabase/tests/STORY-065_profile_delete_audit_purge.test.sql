-- CI run 1 follow-ups (qa-lead, 20 Dec 2026), the database half. Two things the backend fixed in 7b378bf that no test pinned yet:
--   I14  Deleting a profile that an open, email-bound handover invite points at must succeed: the foreign key sets claim_profile_id to null, and the invite then ends
--        with BOTH columns null (claim_profile_id and handover_email_hmac), so the table check invites_handover_email_only_for_handover is never tripped. Unrelated
--        bound invites keep their hash.
--   L12  remove_orphan_auth_users also removes Auth audit rows older than an hour whose user id (payload->>'actor_id' or payload->'traits'->>'user_id') is no longer in
--        auth.users (Auth can write a refresh row after an under-18 refusal deleted the person's rows). Never: a live user's rows, rows of the last hour, the all-zero
--        service id, an id that is not a uuid, a row with no id.
-- Uses the shared fixture. Contract: docs/testing/SLICE3_ACCEPTANCE.md sections 3.4 and 3.5.
begin;
select plan(24);
\ir fixtures/rls_fixture.psql

create function pg_temp.hmac(c text) returns bytea language sql as $$ select decode(repeat(c, 32), 'hex') $$;
create function pg_temp.hash_of(p_token text) returns bytea language sql as $$ select handover_email_hmac from public.invites where token_hash = sha256(convert_to(p_token, 'UTF8')) $$;
create function pg_temp.claim_of(p_token text) returns uuid language sql as $$ select claim_profile_id from public.invites where token_hash = sha256(convert_to(p_token, 'UTF8')) $$;
create function pg_temp.n_invites(p_token text) returns int language sql as $$ select count(*)::int from public.invites where token_hash = sha256(convert_to(p_token, 'UTF8')) $$;
create function pg_temp.audit(p_actor text, p_traits_user text, p_age interval) returns void language plpgsql as $$
begin
  insert into auth.audit_log_entries (instance_id, id, payload, created_at, ip_address)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(),
          json_build_object('action', 'token_refreshed', 'actor_id', p_actor, 'log_type', 'token', 'traits', case when p_traits_user is null then '{}'::json else json_build_object('user_id', p_traits_user) end),
          now() - p_age, '203.0.113.9');
end $$;
create function pg_temp.n_actor(p_actor text) returns int language sql as $$ select count(*)::int from auth.audit_log_entries where payload->>'actor_id' = p_actor $$;
create function pg_temp.n_trait(p_user text) returns int language sql as $$ select count(*)::int from auth.audit_log_entries where payload->'traits'->>'user_id' = p_user $$;

-- ---------- I14 deleting a profile with a bound handover invite
insert into public.profiles (id, group_id, full_name, date_of_birth, managed_by, relationship) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000b1', 'Delete Me Elder', '1950-01-01', '00000000-0000-0000-0000-0000000000a2', 'parent'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000b1', 'Keep Me Elder', '1951-01-01', '00000000-0000-0000-0000-0000000000a2', 'parent'),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000b1', 'Delete Me Too', '1952-01-01', '00000000-0000-0000-0000-0000000000a2', 'parent');
insert into public.invites (group_id, token_hash, role, claim_profile_id, created_by, expires_at, handover_email_hmac) values
  ('00000000-0000-0000-0000-0000000000b1', sha256(convert_to('bound-del', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days', pg_temp.hmac('ab')),
  ('00000000-0000-0000-0000-0000000000b1', sha256(convert_to('bound-keep', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days', pg_temp.hmac('cd')),
  ('00000000-0000-0000-0000-0000000000b1', sha256(convert_to('unbound-del', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days', null),
  ('00000000-0000-0000-0000-0000000000b1', sha256(convert_to('plain', 'UTF8')), 'member', null, '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days', null);
select is(pg_temp.hash_of('bound-del'), pg_temp.hmac('ab'), 'I14 setup: the invite for the profile to delete holds a hash');
select lives_ok($$delete from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'$$, 'I14 deleting a profile with an open bound handover invite succeeds');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'), 0, 'I14 and the profile is gone');
select is(pg_temp.n_invites('bound-del'), 1, 'I14 the invite row is kept');
select is(pg_temp.claim_of('bound-del'), null, 'I14 it no longer points at any profile');
select is(pg_temp.hash_of('bound-del'), null, 'I14 and it holds no email hash any more (both columns end null together)');
select is(pg_temp.hash_of('bound-keep'), pg_temp.hmac('cd'), 'I14 a bound invite for another profile keeps its hash');
select is(pg_temp.claim_of('bound-keep'), '00000000-0000-0000-0000-0000000000e2'::uuid, 'I14 and its profile');
select lives_ok($$delete from public.profiles where id = '00000000-0000-0000-0000-0000000000e3'$$, 'I14 deleting a profile with an unbound invite still succeeds');
select is(pg_temp.claim_of('unbound-del'), null, 'I14 and that invite ends with no profile');
select is(pg_temp.n_invites('plain'), 1, 'I14 an ordinary invite is untouched');
select throws_ok($$insert into public.invites (group_id, token_hash, role, created_by, expires_at, handover_email_hmac) values ('00000000-0000-0000-0000-0000000000b1', sha256(convert_to('bad-insert', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days', pg_temp.hmac('ef'))$$, '23514', null, 'I14 the table check still refuses a new invite that has a hash but no profile');
select lives_ok($$update public.invites set handover_email_hmac = pg_temp.hmac('ef') where token_hash = sha256(convert_to('plain', 'UTF8'))$$, 'I14 setting a hash on an invite with no profile cannot abort anything...');
select is(pg_temp.hash_of('plain'), null, 'I14 ...and it is never kept: an invite with no profile holds no hash');
select lives_ok($$update public.invites set claim_profile_id = null where token_hash = sha256(convert_to('bound-keep', 'UTF8'))$$, 'I14 detaching a bound invite from its profile directly is accepted');
select is(pg_temp.hash_of('bound-keep'), null, 'I14 and clears the hash the same way');

-- ---------- L12 stale Auth audit rows of users that no longer exist
select pg_temp.audit('00000000-0000-0000-0000-0000000001f1', null, interval '2 hours');                                     -- ghost, by actor, old
select pg_temp.audit('00000000-0000-0000-0000-0000000001f2', '00000000-0000-0000-0000-0000000001f2', interval '2 hours');  -- ghost, by actor and traits, old
select pg_temp.audit('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000001f3', interval '2 hours');  -- service actor, ghost in traits.user_id, old
select pg_temp.audit('00000000-0000-0000-0000-0000000001f4', null, interval '30 minutes');                                  -- ghost, but recent
select pg_temp.audit('00000000-0000-0000-0000-000000000000', null, interval '2 hours');                                     -- the all-zero service id, old
select pg_temp.audit('not-a-uuid', null, interval '2 hours');                                                               -- not a uuid, old
select pg_temp.audit('00000000-0000-0000-0000-0000000000a1', null, interval '2 hours');                                     -- a live user, old
select pg_temp.audit('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', interval '2 days');    -- a live user by traits, older
insert into auth.audit_log_entries (instance_id, id, payload, created_at, ip_address)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), '{"action":"login"}'::json, now() - interval '2 hours', '203.0.113.9'); -- no id at all
select is(pg_temp.n_actor('00000000-0000-0000-0000-0000000001f1'), 1, 'L12 setup: the ghost rows exist');
set local role service_role;
select lives_ok($$select public.remove_orphan_auth_users()$$, 'L12 the orphan purge runs');
reset role;
select is(pg_temp.n_actor('00000000-0000-0000-0000-0000000001f1') + pg_temp.n_actor('00000000-0000-0000-0000-0000000001f2') + pg_temp.n_trait('00000000-0000-0000-0000-0000000001f3'), 0,
          'L12 the old rows of ids that are not in auth.users are removed (by actor_id and by traits.user_id)');
select is(pg_temp.n_actor('00000000-0000-0000-0000-0000000001f4'), 1, 'L12 a row from the last hour stays, even for an unknown id (Auth may still be writing)');
select is(pg_temp.n_actor('00000000-0000-0000-0000-000000000000'), 1, 'L12 the all-zero service id is never removed as an actor (the row whose traits name a ghost goes, the plain one stays)');
select is(pg_temp.n_actor('not-a-uuid'), 1, 'L12 an id that is not a uuid is never removed');
select is(pg_temp.n_actor('00000000-0000-0000-0000-0000000000a1'), 2, 'L12 the rows of a live user stay, however old');
select is((select count(*)::int from auth.audit_log_entries where payload->>'action' = 'login' and payload->>'actor_id' is null and created_at < now() - interval '1 hour'), 1, 'L12 a row with no user id stays');

select * from finish();
rollback;
