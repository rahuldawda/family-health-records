-- STORY-091 AC8, policy.keep.p3 ("we remove your name and email from Google within 3 days"): the nightly job remove_orphan_auth_users also deletes every invite
-- claim that expired more than 24 hours ago, whoever it belongs to. prepare-invite writes the claim before the sign-in exists; when the sign-in then breaks off, no
-- auth user has that email. A claim that is live, or expired 24 hours ago or less, stays. The result still counts the removed sign-ins only.
-- Synthetic data (example.test), rolled back. now() stands still inside a transaction, so the limits are exact.
begin;
select plan(28);
\ir fixtures/rls_fixture.psql

create function pg_temp.claims(p_name text) returns int language sql as $$ select count(*)::int from public.invite_claims where email = p_name || '@example.test' $$;
create function pg_temp.seed(p_name text, p_expires timestamptz) returns void language sql as $$
  insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub)
  values (p_name || '@example.test', '00000000-0000-0000-0000-0000000000d1', p_expires, 'Synthetic ' || p_name, 'sub-' || p_name) $$;
create function pg_temp.run(p_now timestamptz default now()) returns int language plpgsql as $$
declare n int; begin set local role service_role; n := public.remove_orphan_auth_users(p_now); reset role; return n; end $$;

insert into public.invites (id, group_id, token_hash, role, created_by, expires_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-claims', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days');
-- two sign-ins that never joined: one 30 hours old (an orphan), one 1 hour old (still joining)
insert into auth.users (id, email, created_at) values
  ('00000000-0000-0000-0000-0000000001a1', 'oldorphan@example.test', now() - interval '30 hours'),
  ('00000000-0000-0000-0000-0000000001a2', 'joining@example.test', now() - interval '1 hour');

select pg_temp.seed('nosignin', now() - interval '24 hours 1 second');  -- the sign-in broke off: no auth user
select pg_temp.seed('longago', now() - interval '30 days');             -- the same, left by the old job
select pg_temp.seed('m', now() - interval '25 hours');                  -- a member (fixture) who opened a second invite
select pg_temp.seed('oldorphan', now() + interval '5 minutes');         -- an old orphan who is trying again now
select pg_temp.seed('joining', now() + interval '5 minutes');           -- signed in, in the middle of joining
select pg_temp.seed('notyet', now() + interval '10 minutes');           -- claim just written, no sign-in yet
select pg_temp.seed('justexpired', now() - interval '1 second');
select pg_temp.seed('atlimit', now() - interval '24 hours');
select is((select count(*)::int from auth.users where email in ('nosignin@example.test', 'longago@example.test')), 0, 'STORY-091 AC8 setup: no sign-in exists for the broken-off attempts');
select is(pg_temp.claims('nosignin') + pg_temp.claims('longago') + pg_temp.claims('m'), 3, 'STORY-091 AC8 setup: their claims exist');

-- ---------- what goes, what stays
select is(pg_temp.run(), 1, 'STORY-091 AC8 the job returns the number of sign-ins removed (the one old orphan), not of claims');
select is(pg_temp.claims('nosignin'), 0, 'STORY-091 AC8 a claim that expired more than 24 hours ago is deleted although no sign-in has its email');
select is(pg_temp.claims('longago'), 0, 'STORY-091 AC8 and so is one left from long ago');
select is(pg_temp.claims('m'), 0, 'STORY-091 AC8 and the expired claim of a member');
select is((select count(*)::int from auth.users u join public.accounts a on a.id = u.id where u.email = 'm@example.test'), 1, 'STORY-091 AC8 the member keeps the sign-in and the account');
select is(pg_temp.claims('notyet'), 1, 'STORY-091 AC8 a live claim with no sign-in yet stays');
select is(pg_temp.claims('joining'), 1, 'STORY-091 AC8 the live claim of someone in the middle of joining stays');
select is((select count(*)::int from auth.users where email = 'joining@example.test'), 1, 'STORY-091 AC8 and so does that sign-in');
select is((select count(*)::int from auth.users where email = 'oldorphan@example.test'), 0, 'STORY-091 AC8 the old orphan sign-in is removed');
select is(pg_temp.claims('oldorphan'), 1, 'STORY-091 L10 but the live claim of a new attempt with the same email stays');
select is(pg_temp.claims('justexpired'), 1, 'STORY-091 AC8 a claim that expired a second ago stays');
select is(pg_temp.claims('atlimit'), 1, 'STORY-091 AC8 a claim that expired exactly 24 hours ago stays');
select ok(app.has_live_claim('notyet@example.test') and app.has_live_claim('joining@example.test'), 'STORY-091 AC8 the sign-in gate still accepts the live claims');
select is((select count(*)::int from public.invites where id = '00000000-0000-0000-0000-0000000000d1' and used_at is null and expires_at > now()), 1, 'STORY-091 AC8 the invite is untouched and can be opened again');
select is(pg_temp.run(), 0, 'STORY-091 AC8 a second run removes no sign-in');

-- ---------- the longest stay, with the claim prepare-invite really writes and no sign-in after it: under 3 days with one run a day
set local role service_role;
select lives_ok($$select public.prepare_invite_claim(sha256(convert_to('tok-claims', 'UTF8')), 'worst@example.test', 'Synthetic Worst', 'sub-worst', now())$$, 'STORY-091 AC8 setup: prepare-invite writes a claim');
reset role;
select is((select expires_at from public.invite_claims where email = 'worst@example.test'), now() + interval '10 minutes', 'STORY-091 AC8 setup: it lives 10 minutes');
select pg_temp.run(now() + interval '24 hours 10 minutes');
select is(pg_temp.claims('worst'), 1, 'STORY-091 AC8 the unluckiest run comes at the limit itself and leaves the claim');
select pg_temp.run(now() + interval '48 hours 10 minutes');
select is(pg_temp.claims('worst'), 0, 'STORY-091 AC8 the next daily run, 48 hours and 10 minutes after the claim was made, deletes it');
select ok(not exists (select 1 from public.invite_claims where display_name like 'Synthetic %'), 'STORY-091 AC8 no name or email of any of these attempts is left');

-- ---------- the definition keeps its security settings and its shape
select is((select p.prosecdef from pg_proc p where p.oid = 'public.remove_orphan_auth_users(timestamptz)'::regprocedure), true, 'STORY-091 AC8 the function is security definer');
select is((select p.proconfig from pg_proc p where p.oid = 'public.remove_orphan_auth_users(timestamptz)'::regprocedure), array['search_path=""'], 'STORY-091 AC8 with an empty search_path');
select is((select p.prorettype::regtype::text from pg_proc p where p.oid = 'public.remove_orphan_auth_users(timestamptz)'::regprocedure), 'integer', 'STORY-091 AC8 it returns an integer, as the Edge Function expects');
select is(has_function_privilege('service_role', 'public.remove_orphan_auth_users(timestamptz)', 'EXECUTE'), true, 'STORY-091 AC8 service_role may run it');
select is(has_function_privilege('authenticated', 'public.remove_orphan_auth_users(timestamptz)', 'EXECUTE'), false, 'STORY-091 AC8 authenticated may not');
select is(has_function_privilege('anon', 'public.remove_orphan_auth_users(timestamptz)', 'EXECUTE'), false, 'STORY-091 AC8 anon may not');

select * from finish();
rollback;
