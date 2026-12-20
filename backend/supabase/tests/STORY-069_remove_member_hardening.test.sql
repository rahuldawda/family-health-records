-- STORY-069, security review of PR #26: L22 (open invites of the leaver expire, their claims go), L23 (the profile is found by account too and never left behind),
-- L24 (managed_by naming the leaver is cleared) and M6 (deployment-wide cap on accounts and groups: deployment_full). Not a protected test.
begin;
select plan(18);
\ir fixtures/rls_fixture.psql
\ir fixtures/rls_documents.psql

create function pg_temp.rm(p_actor uuid, p_target uuid) returns text language plpgsql as $$
declare m text; begin set local role service_role; perform public.remove_member(p_actor, p_target, '2026-12-21 10:00:00+00'); reset role; return 'ok'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;

-- invites: M (a3) holds one open invite with a live claim and one already used; the owner has one open invite
insert into public.invites (id, group_id, token_hash, role, created_by, expires_at, used_at) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('m-open', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a3', now() + interval '6 days', null),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('m-used', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a3', now() + interval '6 days', now()),
  ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('o-open', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', now() + interval '6 days', null);
insert into public.invite_claims (email, invite_id, expires_at, google_sub) values
  ('claim-m@example.test', '00000000-0000-0000-0000-0000000000f1', now() + interval '5 minutes', 'sub-m'),
  ('claim-o@example.test', '00000000-0000-0000-0000-0000000000f3', now() + interval '5 minutes', 'sub-o');
-- L23 set-up: M's membership has lost its own_profile_id (cannot happen today; the move must not fail open)
update public.memberships set own_profile_id = null where account_id = '00000000-0000-0000-0000-0000000000a3';

select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3'), 'ok', 'STORY-069 L23 the owner removes M although M''s membership has no own_profile_id');
select isnt((select group_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c3'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-069 L23 P_M still left the family (found by its account)');
select is((select count(*)::int from public.profiles where group_id = '00000000-0000-0000-0000-0000000000b1' and account_id = '00000000-0000-0000-0000-0000000000a3'), 0, 'STORY-069 L23 no profile of M is left in G1');
select is((select count(*)::int from public.documents where profile_id = '00000000-0000-0000-0000-0000000000c3'), 2, 'STORY-069 L23 and its documents went with it');
-- L22
select ok((select expires_at <= now() from public.invites where id = '00000000-0000-0000-0000-0000000000f1'), 'STORY-069 L22 M''s open invite no longer works (expired)');
select is((select count(*)::int from public.invite_claims where invite_id = '00000000-0000-0000-0000-0000000000f1'), 0, 'STORY-069 L22 and the claim on it is deleted');
select ok((select expires_at > now() + interval '5 days' from public.invites where id = '00000000-0000-0000-0000-0000000000f2'), 'STORY-069 L22 an invite M had already used is left alone');
select ok((select expires_at > now() + interval '5 days' from public.invites where id = '00000000-0000-0000-0000-0000000000f3'), 'STORY-069 L22 the owner''s open invite is left alone');
select is((select count(*)::int from public.invite_claims where invite_id = '00000000-0000-0000-0000-0000000000f3'), 1, 'STORY-069 L22 and so is its claim');
-- L24: C created P_X, P_Y, P_K, P_K2 and removing C clears the name
select is((select count(*)::int from public.profiles where managed_by = '00000000-0000-0000-0000-0000000000a2'), 4, 'STORY-069 L24 before: four profiles name C as manager');
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2'), 'ok', 'STORY-069 L24 the owner removes C');
select is((select count(*)::int from public.profiles where managed_by = '00000000-0000-0000-0000-0000000000a2'), 0, 'STORY-069 L24 no profile names C as manager any more');
select is((select count(*)::int from public.profiles where id in ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000ca') and group_id = '00000000-0000-0000-0000-0000000000b1'), 4, 'STORY-069 L24 and the four profiles are still in G1');

-- ---------- M6: the cap. The limits are one function; here it is replaced for this transaction only.
create or replace function app.deployment_limits() returns table (max_accounts integer, max_groups integer) language sql as
  $$ select (select count(*)::int from public.accounts), (select count(*)::int from public.groups) $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f4', 'cap@example.test');
select is(pg_temp.err($q$insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000f4', 'Capped')$q$), 'deployment_full', 'STORY-069 M6 at the account limit a new account is refused: deployment_full');
select lives_ok($q$insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a5', 'Ola Again') on conflict (id) do nothing$q$, 'STORY-069 M6 an insert that is not a new account (on conflict do nothing) is not counted');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000b2', 'member', null) on conflict do nothing;
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000a6'), 'deployment_full', 'STORY-069 M6 at the group limit a removal that would create a group is refused: deployment_full');
select is((select group_id from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a6'), '00000000-0000-0000-0000-0000000000b2'::uuid, 'STORY-069 M6 and nothing moved');
create or replace function app.deployment_limits() returns table (max_accounts integer, max_groups integer) language sql as
  $$ select (select count(*)::int from public.accounts), (select count(*)::int + 1 from public.groups) $$;
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000a6'), 'ok', 'STORY-069 M6 one place below the limit the removal goes through');

select * from finish();
rollback;
