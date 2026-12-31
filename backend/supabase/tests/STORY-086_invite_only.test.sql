-- STORY-086 AC5 and the database half of AC2, AC3, AC7 (docs/testing/SLICE2_ACCEPTANCE.md section 4).
-- No client role can create accounts, memberships or invite claims, and the Before User Created hook's decision function
-- app.has_live_claim(email, now) is exact at the 10-minute boundary. Run with `supabase test db`.
-- Seed columns used: only those named in SLICE2_ACCEPTANCE.md 4.0; every other column must be nullable or defaulted.
begin;
select plan(69);

-- ---------- schema the tests rely on
select has_table('public', 'accounts', 'STORY-086 accounts exists');
select has_table('public', 'memberships', 'STORY-086 memberships exists');
select has_table('public', 'invite_claims', 'STORY-086 invite_claims exists');
select has_table('public', 'invites', 'STORY-086 invites exists');
select has_column('public', 'invite_claims', 'google_sub', 'STORY-086 E invite_claims.google_sub (the verified Google subject the claim is bound to)');
select has_function('app', 'has_live_claim', array['text', 'timestamp with time zone'], 'STORY-086 app.has_live_claim(email, now) exists');
select has_function('public', 'hook_before_user_created', array['jsonb'], 'STORY-086 the Before User Created hook function exists in public');

-- ---------- seed (as the test superuser)
-- Test helper (rolled back with the test): fills invite_claims.google_sub as 'sub-<local part of the email>' when a seed does not set it,
-- so claim seeds stay short. Real claims get the subject from the verified ID token (prepare-invite).
create function pg_temp.zz_fill_sub() returns trigger language plpgsql as $$ begin new.google_sub := coalesce(new.google_sub, 'sub-' || split_part(new.email, '@', 1)); return new; end $$;
create trigger zz_fill_sub before insert on public.invite_claims for each row execute function pg_temp.zz_fill_sub();
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sister@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b1', 'Test family', '00000000-0000-0000-0000-0000000000a1');
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner', '00000000-0000-0000-0000-0000000000c1');
insert into public.invites (id, group_id, token_hash, role, created_by, expires_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-live', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-used', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days'),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-old', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-19 12:00:00+00');
update public.invites set used_at = '2026-12-19 11:00:00+00', used_by = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000d2';
-- A claim made at 12:00:00 lives 10 minutes: it expires at 12:10:00.
insert into public.invite_claims (email, invite_id, expires_at) values ('sister@example.test', '00000000-0000-0000-0000-0000000000d1', '2026-12-19 12:10:00+00');

-- ---------- AC3 the hook decision at the exact 10-minute boundary (injected clock)
select is(app.has_live_claim('sister@example.test', '2026-12-19 12:09:59+00'), true, 'STORY-086 AC3 a claim 10 minutes - 1 second after it was made is live');
select is(app.has_live_claim('sister@example.test', '2026-12-19 12:00:01+00'), true, 'STORY-086 AC3 a fresh claim is live');
select is(app.has_live_claim('sister@example.test', '2026-12-19 12:10:01+00'), false, 'STORY-086 AC3 a claim 10 minutes + 1 second after it was made is not live');
select is(app.has_live_claim('sister@example.test', '2026-12-20 12:00:00+00'), false, 'STORY-086 AC3 a claim a day later is not live');

-- ---------- AC1/AC2 no claim for this email
select is(app.has_live_claim('stranger@example.test', '2026-12-19 12:05:00+00'), false, 'STORY-086 AC1 an email with no claim is not allowed');
select is(app.has_live_claim('owner@example.test', '2026-12-19 12:05:00+00'), false, 'STORY-086 AC2 a claim for sister does not allow another email');
select is(app.has_live_claim(null, '2026-12-19 12:05:00+00'), false, 'STORY-086 AC1 a null email is not allowed');
select is(app.has_live_claim('', '2026-12-19 12:05:00+00'), false, 'STORY-086 AC1 an empty email is not allowed');

-- ---------- a claim is only live while its invite is (THREAT_MODEL F7: used or expired invite fails)
insert into public.invite_claims (email, invite_id, expires_at) values ('used@example.test', '00000000-0000-0000-0000-0000000000d2', '2026-12-19 12:10:00+00');
insert into public.invite_claims (email, invite_id, expires_at) values ('old@example.test', '00000000-0000-0000-0000-0000000000d3', '2026-12-19 12:10:00+00');
select is(app.has_live_claim('used@example.test', '2026-12-19 12:05:00+00'), false, 'STORY-086 AC4 a claim whose invite was already used is not live');
select is(app.has_live_claim('old@example.test', '2026-12-19 12:05:00+00'), false, 'STORY-086 AC4 a claim whose invite has expired is not live');

-- ---------- AC5 clients cannot write accounts, memberships or invite_claims (privilege and RLS both hold)
select is(has_table_privilege('anon', 'public.invite_claims', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-086 AC5 anon has no privilege on invite_claims');
select is(has_table_privilege('authenticated', 'public.invite_claims', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-086 AC5 authenticated has no privilege on invite_claims');
select is(has_table_privilege('anon', 'public.accounts', 'INSERT, UPDATE, DELETE'), false, 'STORY-086 AC5 anon cannot write accounts');
select is(has_table_privilege('authenticated', 'public.accounts', 'INSERT, UPDATE, DELETE'), false, 'STORY-086 AC5 authenticated cannot write accounts');
select is(has_table_privilege('anon', 'public.memberships', 'INSERT, UPDATE, DELETE'), false, 'STORY-086 AC5 anon cannot write memberships');
select is(has_table_privilege('authenticated', 'public.memberships', 'INSERT, UPDATE, DELETE'), false, 'STORY-086 AC5 authenticated cannot write memberships');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$insert into public.accounts (id, display_name) values (gen_random_uuid(), 'x')$$, '42501', null, 'STORY-086 AC5 anon cannot insert into accounts');
select throws_ok($$insert into public.memberships (account_id, group_id, role) values (gen_random_uuid(), gen_random_uuid(), 'owner')$$, '42501', null, 'STORY-086 AC5 anon cannot insert into memberships');
select throws_ok($$insert into public.invite_claims (email, invite_id, expires_at) values ('stranger@example.test', gen_random_uuid(), now() + interval '10 minutes')$$, '42501', null, 'STORY-086 AC5 anon cannot insert into invite_claims');
select throws_ok($$select * from public.invite_claims$$, '42501', null, 'STORY-086 AC5 anon cannot read invite_claims');
reset role;

-- A signed-in user (even the owner) cannot give themselves or anyone an account, a membership or a claim.
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}', true);
select throws_ok($$insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a2', 'Sita')$$, '42501', null, 'STORY-086 AC5 authenticated cannot insert into accounts');
select throws_ok($$insert into public.memberships (account_id, group_id, role) values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'member')$$, '42501', null, 'STORY-086 AC5 authenticated cannot insert into memberships');
select throws_ok($$insert into public.invite_claims (email, invite_id, expires_at) values ('stranger@example.test', '00000000-0000-0000-0000-0000000000d1', now() + interval '10 minutes')$$, '42501', null, 'STORY-086 AC5 authenticated cannot insert into invite_claims');
select throws_ok($$select * from public.invite_claims$$, '42501', null, 'STORY-086 AC5 authenticated cannot read invite_claims');
reset role;

-- No client can promote or demote through an UPDATE either (the privilege check above, plus the observable state).
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}', true);
do $$ begin update public.memberships set role = 'viewer' where account_id = '00000000-0000-0000-0000-0000000000a1'; exception when insufficient_privilege then null; end $$;
reset role;
select is((select role from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a1'), 'owner', 'STORY-086 AC5 a client UPDATE cannot change a membership role');

-- ---------- invites hold token hashes: no client can read or change them (listing for the owner is a function, STORY-066)
select is(has_table_privilege('anon', 'public.invites', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-086 AC5 anon has no privilege on invites');
select is(has_table_privilege('authenticated', 'public.invites', 'INSERT, UPDATE, DELETE'), false, 'STORY-086 AC5 authenticated cannot write invites (so no client can mint or reuse an invite)');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}', true);
select throws_ok($$insert into public.invites (group_id, token_hash, role, expires_at) values ('00000000-0000-0000-0000-0000000000b1', sha256(convert_to('forged', 'UTF8')), 'owner', now() + interval '7 days')$$, '42501', null, 'STORY-086 AC5 even the owner cannot insert an invite row directly');
do $$ begin update public.invites set used_at = null where id = '00000000-0000-0000-0000-0000000000d2'; exception when insufficient_privilege then null; end $$;
reset role;
select isnt((select used_at from public.invites where id = '00000000-0000-0000-0000-0000000000d2'), null, 'STORY-086 AC5 a client cannot un-use a used invite');

-- ---------- the hook function is not callable through the API (it is for Supabase Auth only)
select is(has_function_privilege('anon', 'public.hook_before_user_created(jsonb)', 'EXECUTE'), false, 'STORY-086 the hook is not executable by anon');
select is(has_function_privilege('authenticated', 'public.hook_before_user_created(jsonb)', 'EXECUTE'), false, 'STORY-086 the hook is not executable by authenticated');
select is(has_function_privilege('anon', 'app.has_live_claim(text, timestamptz)', 'EXECUTE'), false, 'STORY-086 has_live_claim is not executable by anon (no enumeration of claims)');
select is(has_function_privilege('authenticated', 'app.has_live_claim(text, timestamptz)', 'EXECUTE'), false, 'STORY-086 has_live_claim is not executable by authenticated');

-- ---------- the hook function called directly (event shape: {"user":{"email":...},"metadata":{...}}); it must never raise,
-- and it rejects with {"error":{"http_code":403,"message":"invite_only"}}. A missing http_code would make Auth answer 500, so it is pinned.
insert into public.invite_claims (email, invite_id, expires_at) values
  ('hookok@example.test', '00000000-0000-0000-0000-0000000000d1', now() + interval '10 minutes'),
  ('usedlive@example.test', '00000000-0000-0000-0000-0000000000d2', now() + interval '10 minutes'),
  ('oldlive@example.test', '00000000-0000-0000-0000-0000000000d3', now() + interval '10 minutes'),
  ('lateclaim@example.test', '00000000-0000-0000-0000-0000000000d1', now() - interval '1 second');
select ok(not (public.hook_before_user_created('{"user":{"email":"hookok@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-hookok"}},"metadata":{}}'::jsonb) ? 'error'), 'STORY-086 the hook allows a claimed email (no error key)');
select is(public.hook_before_user_created('{"user":{"email":"stranger@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-stranger"}},"metadata":{}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 AC1 the hook rejects a stranger with http_code 403');
select ok(public.hook_before_user_created('{"user":{"email":"stranger@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-stranger"}},"metadata":{}}'::jsonb) #>> '{error,message}' like '%invite_only%', 'STORY-086 AC1 the rejection message contains invite_only');
select is(public.hook_before_user_created('{"metadata":{}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 AC1 an event with no user is rejected, not an exception');
select is(public.hook_before_user_created('{"user":{"app_metadata":{}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 AC1 a user with no email is rejected');
select is(public.hook_before_user_created('{"user":{"email":"hookok@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-someone-else"}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 E the same email with a different Google subject is rejected (the claim is bound to the sub; hook field user.user_metadata.provider_id)');
select ok(public.hook_before_user_created('{"user":{"email":"hookok@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-someone-else"}}}'::jsonb) #>> '{error,message}' like '%invite_only%', 'STORY-086 E the subject mismatch says invite_only');
select is(public.hook_before_user_created('{"user":{"email":"hookok@example.test","app_metadata":{"provider":"google"}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 E an event with no provider_id is rejected');
select is(public.hook_before_user_created('{"user":{"email":"hookok@example.test","app_metadata":{"provider":"apple"},"user_metadata":{"provider_id":"sub-hookok"}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 H1 a claimed email arriving through provider apple is rejected (hook field user.app_metadata.provider, confirmed on GoTrue v2.199.0)');
select is(public.hook_before_user_created('{"user":{"email":"hookok@example.test","user_metadata":{"provider_id":"sub-hookok"}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 H1 a claimed email with no provider in the event is rejected');
select is(public.hook_before_user_created(null) #>> '{error,http_code}', '403', 'STORY-086 AC7 a null event is rejected (fail closed), not an exception');
select is(public.hook_before_user_created('{"user":{"email":"usedlive@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-usedlive"}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 AC4 the hook refuses a claim whose invite was used');
select is(public.hook_before_user_created('{"user":{"email":"oldlive@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-oldlive"}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 AC4 the hook refuses a claim whose invite expired');
select is(public.hook_before_user_created('{"user":{"email":"lateclaim@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-lateclaim"}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 AC3 the hook refuses a claim that has expired');
select is(public.hook_before_user_created('{"user":{"email":"hookok@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-lateclaim"}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 E a Google subject whose claim is for another email is rejected');
insert into public.invite_claims (email, invite_id, expires_at, google_sub) values ('nosub@example.test', '00000000-0000-0000-0000-0000000000d1', now() + interval '10 minutes', '');
select is(public.hook_before_user_created('{"user":{"email":"nosub@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":""}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 E an empty subject is rejected, also when the claim has an empty one');
select is(public.hook_before_user_created('{"user":{"email":"HookOK@Example.Test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-hookok"}}}'::jsonb), '{}'::jsonb, 'STORY-086 the hook finds the claim of an email written in capitals');
select is(has_function_privilege('supabase_auth_admin', 'public.hook_before_user_created(jsonb)', 'EXECUTE'), true, 'STORY-086 Supabase Auth (supabase_auth_admin) can execute the hook');
select is(has_table_privilege('supabase_auth_admin', 'public.invite_claims', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-086 supabase_auth_admin has no direct privilege on invite_claims (the hook is security definer)');
select is(to_regclass('public.spike_hook_events'), null, 'STORY-086 the spike table spike_hook_events is not in the schema');

-- ---------- M7 least privilege
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'app') and p.prosecdef
              and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c in ('search_path=""', 'search_path=')))
          , 0, 'STORY-086 every SECURITY DEFINER function in public and app sets search_path to empty');
select is((select coalesce(array_agg(n.nspname || '.' || p.proname order by p.proname), '{}'::text[])
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'app') and has_function_privilege('anon', p.oid, 'EXECUTE')),
          array['public.ping'], 'STORY-086 the only function anon can execute is public.ping()');
select is(has_table_privilege('anon', 'public.rate_limit_hits', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-086 anon has no privilege on rate_limit_hits');
select is(has_table_privilege('authenticated', 'public.rate_limit_hits', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-086 authenticated has no privilege on rate_limit_hits');
select is(has_table_privilege('authenticated', 'public.invites', 'SELECT'), false, 'STORY-086 authenticated cannot read invites (token hashes)');
select is(has_any_column_privilege('authenticated', 'public.memberships', 'UPDATE'), false, 'STORY-086 L2 authenticated has no UPDATE on any memberships column');
select is(has_any_column_privilege('authenticated', 'public.accounts', 'UPDATE, INSERT'), false, 'STORY-086 L2 authenticated has no UPDATE or INSERT on any accounts column');
select is(has_any_column_privilege('authenticated', 'public.invite_claims', 'SELECT, UPDATE, INSERT'), false, 'STORY-086 L2 authenticated has no privilege on any invite_claims column');

-- Passes whether or not the backend makes google_sub NOT NULL: if the column refuses null, the claim keeps its subject and the hook below must
-- still reject an event whose subject differs, so the assertion stays meaningful either way.
do $$ begin update public.invite_claims set google_sub = null where email = 'hookok@example.test'; exception when not_null_violation then update public.invite_claims set google_sub = 'sub-not-the-event-subject' where email = 'hookok@example.test'; end $$;
select is(public.hook_before_user_created('{"user":{"email":"hookok@example.test","app_metadata":{"provider":"google"},"user_metadata":{"provider_id":"sub-hookok"}}}'::jsonb) #>> '{error,http_code}', '403', 'STORY-086 E a claim with no google_sub allows nobody (fail closed)');

select * from finish();
rollback;
