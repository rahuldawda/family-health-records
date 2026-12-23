-- STORY-101 AC6 and AC14, compliance finding H1: the `consent_withdraw` and `consent_undo` entries of the activity log are read only by the family owner
-- and the profile's creator (managed_by). Another caregiver, a member and a viewer see no row at all, not a redacted one; another family sees none.
-- Every other action stays visible to the whole family. Shared fixture; synthetic people only. P_X (c7) is managed by C (a2).
begin;
select plan(13);
\ir fixtures/rls_fixture.psql

-- a second caregiver C2 in G1 who created nothing
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'c2@example.test');
insert into public.accounts (id, display_name, age_confirmed_at) values ('00000000-0000-0000-0000-0000000000a7', 'Cara Caregiver', '2026-12-01 09:00:00+00');
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a7', 'Cara Caregiver', '1982-01-01');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'caregiver', '00000000-0000-0000-0000-0000000000cb');
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at)
  select '00000000-0000-0000-0000-0000000000a7', k.kind, 'self', k.tv, 'button', '2026-12-01 09:00:00+00' from (values ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b')) k (kind, tv);

-- what an account reads of the log, as 'consent_withdraw,consent_undo' style counts: consent entries | other entries
create function pg_temp.seen(p_account uuid) returns text language plpgsql as $$
declare c int; o int;
begin
  perform pg_temp.act(p_account);
  select count(*) filter (where action in ('consent_withdraw', 'consent_undo')), count(*) filter (where action not in ('consent_withdraw', 'consent_undo')) into c, o from public.activity_log;
  reset role;
  return c || '|' || o;
end $$;

\set o '00000000-0000-0000-0000-0000000000a1'
\set c '00000000-0000-0000-0000-0000000000a2'
\set m '00000000-0000-0000-0000-0000000000a3'
\set v '00000000-0000-0000-0000-0000000000a4'
\set o2 '00000000-0000-0000-0000-0000000000a5'
\set m2 '00000000-0000-0000-0000-0000000000a6'
\set c2 '00000000-0000-0000-0000-0000000000a7'
\set px '00000000-0000-0000-0000-0000000000c7'

-- the creator withdraws P_X's consent and undoes it; one ordinary entry (a join) in the same family and one in the other family
select is((select count(*)::int from public.activity_log), 0, 'STORY-101 AC14 (setup) the log starts empty');
select lives_ok($$select public.withdraw_managed_consent('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7', '2026-12-20 10:00:00+00')$$, 'STORY-101 AC14 (setup) the creator withdraws');
select lives_ok($$select public.undo_managed_consent_withdrawal('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7', 'oral', true, 'managed-985a8bdb', '2026-12-20 11:00:00+00')$$, 'STORY-101 AC14 (setup) the creator undoes it');
insert into public.activity_log (group_id, actor_account_id, action, at) values
  ('00000000-0000-0000-0000-0000000000b1', :'m', 'join', '2026-12-20 09:00:00+00'),
  ('00000000-0000-0000-0000-0000000000b2', :'m2', 'join', '2026-12-20 09:00:00+00');
select is((select count(*)::int from public.activity_log where action in ('consent_withdraw', 'consent_undo')), 2, 'STORY-101 AC14 (setup) both entries exist');

select is(pg_temp.seen(:'o'), '2|1', 'STORY-101 AC6 H1 the owner sees both consent entries and the ordinary one');
select is(pg_temp.seen(:'c'), '2|1', 'STORY-101 AC6 H1 the creator (a caregiver) sees both consent entries and the ordinary one');
select is(pg_temp.seen(:'c2'), '0|1', 'STORY-101 AC6 H1 another caregiver sees no consent entry, and still sees the ordinary one');
select is(pg_temp.seen(:'m'), '0|1', 'STORY-101 AC6 H1 a member sees no consent entry, and still sees the ordinary one');
select is(pg_temp.seen(:'v'), '0|1', 'STORY-101 AC6 H1 a viewer sees no consent entry, and still sees the ordinary one');
select is(pg_temp.seen(:'o2'), '0|1', 'STORY-101 AC6 H1 the other family''s owner sees no consent entry, only their own family''s log');
select is(pg_temp.seen(:'m2'), '0|1', 'STORY-101 AC6 H1 the other family''s member sees no consent entry');

-- the helper answers only inside the caller's family: handed P_X by the other family's member it says false (an owner always gets true, whatever the id, so it tells nobody anything)
create function pg_temp.helper_as(p_account uuid, p_profile uuid) returns boolean language plpgsql as $$
declare r boolean;
begin perform pg_temp.act(p_account); r := app.can_read_consent_entry(p_profile); reset role; return r; end $$;
select is(pg_temp.helper_as(:'m2', :'px'), false, 'STORY-101 AC6 H1 the helper says no to another family''s member');
-- the helper is not callable by anon
select is(has_function_privilege('anon', 'app.can_read_consent_entry(uuid)', 'execute'), false, 'STORY-101 AC6 H1 anon cannot execute the helper');

select * from finish();
rollback;
