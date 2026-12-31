-- STORY-086 AC9: a login has exactly one Google account. Supabase Auth would add a second one by itself (same email address, or link_identity); the trigger on auth.identities refuses it.
begin;
select plan(12);

select has_trigger('auth', 'identities', 'one_identity_per_user', 'STORY-086 AC9 the trigger is on auth.identities');
select is((select tgenabled::text from pg_trigger where tgname = 'one_identity_per_user' and tgrelid = 'auth.identities'::regclass), 'O', 'STORY-086 AC9 the trigger is on (not disabled)');
select is(has_function_privilege('anon', 'app.one_identity_per_user()', 'EXECUTE'), false, 'STORY-086 AC9 anon cannot call the function');
select is(has_function_privilege('authenticated', 'app.one_identity_per_user()', 'EXECUTE'), false, 'STORY-086 AC9 authenticated cannot call the function');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000086a1', 'member@example.test'),
  ('00000000-0000-0000-0000-0000000086a2', 'other@example.test');
create function pg_temp.add_identity(p_user text, p_sub text, p_provider text default 'google') returns void language sql as $$
  insert into auth.identities (provider_id, user_id, identity_data, provider) values (p_sub, ('00000000-0000-0000-0000-0000000086' || p_user)::uuid, '{}'::jsonb, p_provider) $$;
create function pg_temp.identities(p_user text) returns text language sql as $$
  select string_agg(provider || ':' || provider_id, ',' order by provider, provider_id) from auth.identities where user_id = ('00000000-0000-0000-0000-0000000086' || p_user)::uuid $$;

select lives_ok($$select pg_temp.add_identity('a1', 'sub-86-first')$$, 'STORY-086 AC9 the first Google account of a login is allowed');
select throws_ok($$select pg_temp.add_identity('a1', 'sub-86-second')$$, 'P0001', 'a login has one Google account', 'STORY-086 AC9 a second Google account is refused');
select throws_ok($$select pg_temp.add_identity('a1', 'sub-86-first', 'apple')$$, 'P0001', 'a login has one Google account', 'STORY-086 AC9 an account of another provider is refused too');
select lives_ok($$select pg_temp.add_identity('a2', 'sub-86-other')$$, 'STORY-086 AC9 another person is not affected');
select throws_ok($$update auth.identities set user_id = '00000000-0000-0000-0000-0000000086a1' where provider_id = 'sub-86-other'$$, 'P0001', 'a login has one Google account', 'STORY-086 AC9 nor can an account be moved to a login that has one');
select lives_ok($$update auth.identities set identity_data = '{"email":"new@example.test"}'::jsonb, last_sign_in_at = now() where provider_id = 'sub-86-first'$$, 'STORY-086 AC6 signing in again updates the row as before');
select is(pg_temp.identities('a1'), 'google:sub-86-first', 'STORY-086 AC9 the login still has only the account it was made with');

-- the way back for someone who moved to a new Google account (docs/ops/NEW_GOOGLE_ACCOUNT.md)
delete from auth.identities where provider_id = 'sub-86-first';
select lives_ok($$select pg_temp.add_identity('a1', 'sub-86-second')$$, 'STORY-086 AC9 after the old account is taken off, the new one is the only one');

select * from finish();
rollback;
