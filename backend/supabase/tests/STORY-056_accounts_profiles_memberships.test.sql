-- STORY-056 AC1-AC9: accounts, profiles and memberships are separate records, with the slice 3 data-minimisation rules.
-- Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3 (PR 1). Uses the shared fixture (section 4).
begin;
select plan(62);
\ir fixtures/rls_fixture.psql

-- ---------- AC1 a profile with no linked account saves
select lives_ok($$insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', null, 'No Login Person')$$, 'STORY-056 AC1 a profile with account_id null saves');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000f1'), null, 'STORY-056 AC1 and it stays without an account');
select is((select count(*)::int from public.profiles where account_id is null and group_id = '00000000-0000-0000-0000-0000000000b1'), 5, 'STORY-056 AC1 the fixture family holds five people without a login (the four managed people and the new one)');

-- ---------- AC2 accounts are 1:1 with auth.users, key = auth user id, on delete cascade
select is((select count(*)::int from pg_constraint c where c.conrelid = 'public.accounts'::regclass and c.contype = 'p' and (select array_agg(a.attname::text) from pg_attribute a where a.attrelid = c.conrelid and a.attnum = any (c.conkey)) = array['id']), 1, 'STORY-056 AC2 the primary key of accounts is id');
select is((select count(*)::int from pg_constraint c where c.conrelid = 'public.accounts'::regclass and c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype = 'c' and (select array_agg(a.attname::text) from pg_attribute a where a.attrelid = c.conrelid and a.attnum = any (c.conkey)) = array['id']), 1, 'STORY-056 AC2 accounts.id is a foreign key to auth.users with on delete cascade');
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a6';
select is((select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a6'), 0, 'STORY-056 AC2 deleting the auth user deletes the account');
select is((select count(*)::int from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a6'), 0, 'STORY-056 AC2 and its membership goes with it');
select isnt((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000c6'), 0, 'STORY-056 AC2 the profile row stays (a person is not a login); only its account_id is cleared');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c6'), null, 'STORY-056 AC2 the profile no longer points at the deleted account');
select ok(pg_temp.rejects($$insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-00000000dead', 'Ghost')$$), 'STORY-056 AC2 an account for an auth user that does not exist is rejected');

-- ---------- AC3 roles
select is((select array_agg(distinct role order by role) from public.memberships), array['caregiver', 'member', 'owner', 'viewer'], 'STORY-056 AC3 memberships hold the four roles');
select has_column('public', 'memberships', 'own_profile_id', 'STORY-056 AC3 memberships.own_profile_id');
select has_column('public', 'memberships', 'group_id', 'STORY-056 AC4 memberships keep group_id (REQ-207: more groups later without moving data)');
select ok(pg_temp.rejects($$insert into public.memberships (account_id, group_id, role) values ('00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000b2', 'admin')$$), 'STORY-056 AC3 a role outside owner, caregiver, member, viewer is rejected');
select ok(pg_temp.rejects($$insert into public.memberships (account_id, group_id, role) values ('00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000b2', null)$$), 'STORY-056 AC3 a missing role is rejected');

-- ---------- AC4 one group per person
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'late@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a7', 'Late Person');
select lives_ok($$insert into public.memberships (account_id, group_id, role) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'viewer')$$, 'STORY-056 AC4 setup: a first membership is accepted');
select is(pg_temp.state($$insert into public.memberships (account_id, group_id, role) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b2', 'viewer')$$), '23505', 'STORY-056 AC4 a second membership for the same account, in another group, is rejected (unique violation)');
select is(pg_temp.state($$insert into public.memberships (account_id, group_id, role) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'member')$$), '23505', 'STORY-056 AC4 and in the same group');
delete from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a7';

-- ---------- AC5 at most one owner per group; no client can delete or demote the owner
select is(pg_temp.state($$insert into public.memberships (account_id, group_id, role) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'owner')$$), '23505', 'STORY-056 AC5 a second owner in a group is rejected');
select is(pg_temp.state($$update public.memberships set role = 'owner' where account_id = '00000000-0000-0000-0000-0000000000a2'$$), '23505', 'STORY-056 AC5 promoting a caregiver to a second owner is rejected');
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b1' and role = 'owner'), 1, 'STORY-056 AC5 G1 still has exactly one owner');
select is(has_table_privilege('authenticated', 'public.memberships', 'INSERT'), false, 'STORY-056 AC5 authenticated cannot INSERT into memberships');
select is(has_table_privilege('authenticated', 'public.memberships', 'UPDATE'), false, 'STORY-056 AC5 authenticated cannot UPDATE memberships (no demote)');
select is(has_table_privilege('authenticated', 'public.memberships', 'DELETE'), false, 'STORY-056 AC5 authenticated cannot DELETE memberships (no removal of the owner)');
select is(has_any_column_privilege('authenticated', 'public.memberships', 'INSERT, UPDATE'), false, 'STORY-056 AC5 nor through a column privilege');
select is(has_table_privilege('anon', 'public.memberships', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-056 AC5 anon has no access to memberships');
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$update public.memberships set role = 'caregiver' where account_id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'STORY-056 AC5 the owner cannot demote themselves with a direct update');
select throws_ok($$delete from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'STORY-056 AC5 the owner cannot delete their own membership directly');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$update public.memberships set role = 'owner' where account_id = '00000000-0000-0000-0000-0000000000a2'$$, '42501', null, 'STORY-056 AC5 a caregiver cannot make themselves owner');
select throws_ok($$delete from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a1'$$, '42501', null, 'STORY-056 AC5 a caregiver cannot delete the owner');
reset role;
select is((select role from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a1'), 'owner', 'STORY-056 AC5 the owner is still the owner after all of that');

-- ---------- AC6 a profile belongs to exactly one group; an account is the own profile of at most one membership
select ok(pg_temp.rejects($$insert into public.profiles (id, group_id, full_name) values ('00000000-0000-0000-0000-0000000000f2', null, 'Nowhere')$$), 'STORY-056 AC6 a profile with no group is rejected');
select is(pg_temp.state($$insert into public.profiles (group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', 'Second Own Profile')$$), '23505', 'STORY-056 AC6 an account cannot have two profiles of its own');
select is(pg_temp.state($$insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'viewer', '00000000-0000-0000-0000-0000000000c3')$$), '23505', 'STORY-056 AC6 a profile that is already someone''s own profile cannot be the own profile of a second membership');

-- ---------- AC7 data minimisation: the exact column list of profiles
select is((select array_agg(column_name::text order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'profiles'),
  array['account_id', 'approved_at', 'approved_by', 'date_of_birth', 'full_name', 'group_id', 'id', 'managed_by', 'relationship'],
  'STORY-056 AC7 profiles has exactly these columns: id, group_id, account_id, managed_by, full_name, date_of_birth, relationship, approved_at, approved_by (any other column fails this test)');
select hasnt_column('public', 'profiles', 'sex', 'STORY-056 AC7 / S3-Q4 the slice 2 column profiles.sex is dropped');
select hasnt_column('public', 'profiles', 'is_minor', 'STORY-056 AC7 there is no stored is_minor: age depends on today and is computed, never stored');
select col_type_is('public', 'profiles', 'date_of_birth', 'date', 'STORY-056 AC7 date_of_birth is a date');
select col_type_is('public', 'profiles', 'relationship', 'text', 'STORY-056 AC7 relationship is text');
select col_type_is('public', 'profiles', 'approved_at', 'timestamp with time zone', 'STORY-056 AC7 approved_at (the owner''s approval of a child profile) is a timestamptz');
select col_type_is('public', 'profiles', 'approved_by', 'uuid', 'STORY-056 AC7 approved_by is a uuid');
select is((select count(*)::int from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum where d.adrelid = 'public.profiles'::regclass and a.attname in ('date_of_birth', 'relationship', 'approved_at', 'approved_by', 'managed_by')), 0, 'STORY-056 AC7 the new columns have no default (the bootstrap profile must hold only the name and the family, STORY-086 AC8)');
select lives_ok($$insert into public.profiles (group_id, full_name, relationship) values ('00000000-0000-0000-0000-0000000000b1', 'Rel Parent', 'parent'), ('00000000-0000-0000-0000-0000000000b1', 'Rel Spouse', 'spouse_or_partner'), ('00000000-0000-0000-0000-0000000000b1', 'Rel Child', 'child'), ('00000000-0000-0000-0000-0000000000b1', 'Rel Sibling', 'sibling'), ('00000000-0000-0000-0000-0000000000b1', 'Rel Grand', 'grandparent'), ('00000000-0000-0000-0000-0000000000b1', 'Rel Other', 'other')$$, 'STORY-056 AC7 the six relationship values are accepted: parent, spouse_or_partner, child, sibling, grandparent, other');
select ok(pg_temp.rejects($$insert into public.profiles (group_id, full_name, relationship) values ('00000000-0000-0000-0000-0000000000b1', 'Rel Cousin', 'cousin')$$), 'STORY-056 AC7 any other relationship is rejected');
select ok(pg_temp.rejects($$insert into public.profiles (group_id, account_id, full_name, relationship) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a7', 'Has Login', 'parent')$$), 'STORY-056 AC7 relationship is set only on a profile without an account: an insert with both is rejected');
select lives_ok($$insert into public.profiles (group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a7', 'Has Login')$$, 'STORY-056 AC7 an own profile with no relationship saves');

-- ---------- AC8 date of birth
select ok(pg_temp.rejects($$insert into public.profiles (group_id, full_name, date_of_birth) values ('00000000-0000-0000-0000-0000000000b1', 'Future Person', current_date + 2)$$), 'STORY-056 AC8 a date of birth in the future is rejected on insert');
select ok(pg_temp.rejects($$update public.profiles set date_of_birth = current_date + 2 where id = '00000000-0000-0000-0000-0000000000c7'$$), 'STORY-056 AC8 and on update');
select ok(pg_temp.rejects($$insert into public.profiles (group_id, full_name, date_of_birth) values ('00000000-0000-0000-0000-0000000000b1', 'Future Person', '2999-01-01')$$), 'STORY-056 AC8 a date far in the future is rejected');
select lives_ok($$insert into public.profiles (group_id, full_name, date_of_birth) values ('00000000-0000-0000-0000-0000000000b1', 'Yesterday Baby', current_date - 1)$$, 'STORY-056 AC8 a date of birth yesterday is accepted');
select lives_ok($$insert into public.profiles (group_id, full_name, date_of_birth) values ('00000000-0000-0000-0000-0000000000b1', 'No Date', null)$$, 'STORY-056 AC8 a missing date of birth is accepted (the age question is asked by STORY-100 and STORY-092, not by the table)');

-- ---------- AC9 the coverage guard: every table keeps RLS enabled and forced (the existing STORY-058_rls_all_tables.test.sql runs unchanged)
select has_table('public', 'activity_log', 'STORY-056 AC9 activity_log exists');
select is((select relrowsecurity from pg_class where oid = 'public.activity_log'::regclass), true, 'STORY-056 AC9 RLS is enabled on activity_log');
select is((select relforcerowsecurity from pg_class where oid = 'public.activity_log'::regclass), true, 'STORY-056 AC9 RLS is forced on activity_log');
select is((select pg_get_userbyid(relowner)::text from pg_class where oid = 'public.activity_log'::regclass) in ('anon', 'authenticated', 'service_role', 'authenticator'), false, 'STORY-056 AC9 no client role owns activity_log');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0, 'STORY-056 AC9 no table in public has RLS disabled');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relforcerowsecurity and c.relname not in ('memberships', 'profiles')), 0, 'STORY-056 AC9 RLS is forced on every table except memberships and profiles');

-- ---------- edge: a new group with only its owner and the owner's profile is valid
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a8', 'solo@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a8', 'Solo Owner');
insert into public.groups (id, name) values ('00000000-0000-0000-0000-0000000000b3', 'Solo family');
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000c0', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a8', 'Solo Owner');
select lives_ok($$insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-0000000000b3', 'owner', '00000000-0000-0000-0000-0000000000c0')$$, 'STORY-056 edge a new group with only its owner and the owner''s profile is valid');
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b3'), 1, 'STORY-056 edge and holds one membership');

-- ---------- the slice 2 shapes the migration must not break
select col_is_pk('public', 'memberships', 'id', 'STORY-056 memberships.id stays the primary key');
select has_column('public', 'accounts', 'ui_mode', 'STORY-056 accounts.ui_mode (slice 2) is still there');
select has_column('public', 'accounts', 'deletion_requested_at', 'STORY-056 accounts.deletion_requested_at (slice 2) is still there');

select * from finish();
rollback;
