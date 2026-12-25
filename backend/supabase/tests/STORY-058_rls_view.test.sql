-- STORY-058 cells 1-11 and 14-16 (slice 3, PR 6): every member views every profile in the group; cross-group reads are denied; profiles without a login follow
-- the live-consent rule of CONSENT.md 4.1 and the owner's approval of children (STORY-092). Cell 12 is slice 4 (STORY-069); cell 13 is the existing
-- STORY-058_rls_all_tables.test.sql, which stays unchanged. Uses the shared fixture, which is the fixture STORY-058 defines. Contract:
-- docs/testing/SLICE3_ACCEPTANCE.md section 3.8. Tables in T: profiles. Tables in G: memberships and activity_log (leave_requests joins in slice 4).
-- Visible set = P_O, P_C, P_M, P_V, P_X, P_K2.
begin;
select plan(57);
\ir fixtures/rls_fixture.psql

-- the ids a query returns for an account, as one sorted string; reading runs under the real `authenticated` role with the account's claims
create function pg_temp.q(p_account uuid, p_sql text) returns text language plpgsql as $$
declare r text;
begin
  perform pg_temp.act(p_account);
  execute format($f$select coalesce(string_agg(x::text, ',' order by x::text), '') from (%s) t(x)$f$, p_sql) into r;
  reset role;
  return r;
exception when others then reset role; raise;
end $$;
create function pg_temp.n(p_account uuid, p_sql text) returns int language plpgsql as $$ declare r int; begin perform pg_temp.act(p_account); execute format('select count(*)::int from (%s) t', p_sql) into r; reset role; return r; end $$;
create function pg_temp.ids(variadic p text[]) returns text language sql as $$ select string_agg(('00000000-0000-0000-0000-' || lpad(x, 12, '0')), ',' order by ('00000000-0000-0000-0000-' || lpad(x, 12, '0'))) from unnest(p) x $$;

-- entries for the group tables
insert into public.activity_log (id, group_id, actor_account_id, action, at) values
  ('00000000-0000-0000-0000-0000000001b1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'join', '2026-12-02 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000001b2', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', 'join', '2026-12-02 11:00:00+00'),
  ('00000000-0000-0000-0000-0000000001b3', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'invite', '2026-12-03 11:00:00+00'),
  ('00000000-0000-0000-0000-0000000001b4', '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a5', 'join', '2026-12-02 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000001b5', '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a6', 'join', '2026-12-02 10:30:00+00');

-- ---------- cell 1: View - Owner: the visible set, plus P_Y and P_K
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a1', 'select id from public.profiles'), pg_temp.ids('c1', 'c2', 'c3', 'c4', 'c7', 'c8', 'c9', 'ca'), 'STORY-058 cell 1 the owner reads the visible set plus P_Y and P_K, and nothing from G2');
-- ---------- cell 2: Caregiver (the creator of P_Y and P_K)
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a2', 'select id from public.profiles'), pg_temp.ids('c1', 'c2', 'c3', 'c4', 'c7', 'c8', 'c9', 'ca'), 'STORY-058 cell 2 the caregiver reads the visible set plus P_Y and P_K (C created them)');
-- ---------- cell 3: Member: exactly the visible set, including P_X and others' rows
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a3', 'select id from public.profiles'), pg_temp.ids('c1', 'c2', 'c3', 'c4', 'c7', 'ca'), 'STORY-058 cell 3 a member reads exactly the visible set: P_O, P_C, P_M, P_V, P_X and P_K2');
-- ---------- cell 4: Viewer
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a4', 'select id from public.profiles'), pg_temp.ids('c1', 'c2', 'c3', 'c4', 'c7', 'ca'), 'STORY-058 cell 4 a viewer reads exactly the visible set');
-- ---------- cell 5: group tables
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a1', 'select account_id from public.memberships'), pg_temp.ids('a1', 'a2', 'a3', 'a4'), 'STORY-058 cell 5 the owner reads all four G1 memberships');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a2', 'select account_id from public.memberships'), pg_temp.ids('a1', 'a2', 'a3', 'a4'), 'STORY-058 cell 5 the caregiver too');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a3', 'select account_id from public.memberships'), pg_temp.ids('a1', 'a2', 'a3', 'a4'), 'STORY-058 cell 5 the member too');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a4', 'select account_id from public.memberships'), pg_temp.ids('a1', 'a2', 'a3', 'a4'), 'STORY-058 cell 5 the viewer too');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a1', 'select id from public.activity_log'), pg_temp.ids('01b1', '01b2', '01b3'), 'STORY-058 cell 5 the owner reads the three G1 activity entries');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a2', 'select id from public.activity_log'), pg_temp.ids('01b1', '01b2', '01b3'), 'STORY-058 cell 5 the caregiver too');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a3', 'select id from public.activity_log'), pg_temp.ids('01b1', '01b2', '01b3'), 'STORY-058 cell 5 the member too');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a4', 'select id from public.activity_log'), pg_temp.ids('01b1', '01b2', '01b3'), 'STORY-058 cell 5 the viewer too');

-- ---------- cells 6-9: cross-group, each role, T and G filtered to G2 ids
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', $$select 1 from public.profiles where id in ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000c6')$$), 0, 'STORY-058 cell 6 the owner of G1 reads no G2 profile (P_O2, P_M2)');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', $$select 1 from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b2'$$), 0, 'STORY-058 cell 6 and no G2 membership');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', $$select 1 from public.activity_log where group_id = '00000000-0000-0000-0000-0000000000b2'$$), 0, 'STORY-058 cell 6 and no G2 activity entry');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', $$select 1 from public.groups where id = '00000000-0000-0000-0000-0000000000b2'$$), 0, 'STORY-058 cell 6 and not the G2 group row');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', $$select 1 from public.profiles where id in ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000c6')$$), 0, 'STORY-058 cell 7 the caregiver reads no G2 profile');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', $$select 1 from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b2'$$) + pg_temp.n('00000000-0000-0000-0000-0000000000a2', $$select 1 from public.activity_log where group_id = '00000000-0000-0000-0000-0000000000b2'$$), 0, 'STORY-058 cell 7 and no G2 membership or entry');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.profiles where id in ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000c6')$$), 0, 'STORY-058 cell 8 the member reads no G2 profile');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b2'$$) + pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.activity_log where group_id = '00000000-0000-0000-0000-0000000000b2'$$), 0, 'STORY-058 cell 8 and no G2 membership or entry');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a4', $$select 1 from public.profiles where id in ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-0000000000c6')$$), 0, 'STORY-058 cell 9 the viewer reads no G2 profile');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a4', $$select 1 from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b2'$$) + pg_temp.n('00000000-0000-0000-0000-0000000000a4', $$select 1 from public.activity_log where group_id = '00000000-0000-0000-0000-0000000000b2'$$), 0, 'STORY-058 cell 9 and no G2 membership or entry');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', 'select 1 from public.profiles') > 0 and pg_temp.n('00000000-0000-0000-0000-0000000000a1', 'select 1 from public.memberships') > 0, true, 'STORY-058 cells 6-9 positive control: the same roles do read their own family');

-- ---------- cell 10: reverse. G2's people read only G2, never G1 (including P_X, P_Y, P_K, P_K2)
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a5', 'select id from public.profiles'), pg_temp.ids('c5', 'c6'), 'STORY-058 cell 10 the owner of G2 reads exactly P_O2 and P_M2');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a6', 'select id from public.profiles'), pg_temp.ids('c5', 'c6'), 'STORY-058 cell 10 the member of G2 reads exactly the same two');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a5', $$select 1 from public.profiles where id in ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000c1')$$), 0, 'STORY-058 cell 10 O2 asking for P_X, P_Y, P_K, P_K2 and P_O by id gets 0 rows (no error, no hint that they exist)');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a6', $$select 1 from public.profiles where id in ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000c1')$$), 0, 'STORY-058 cell 10 and so does M2');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a5', 'select account_id from public.memberships'), pg_temp.ids('a5', 'a6'), 'STORY-058 cell 10 O2 reads only the two G2 memberships');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a6', 'select id from public.activity_log'), pg_temp.ids('01b4', '01b5'), 'STORY-058 cell 10 M2 reads only the two G2 activity entries');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a5', $$select 1 from public.activity_log where group_id = '00000000-0000-0000-0000-0000000000b1'$$), 0, 'STORY-058 cell 10 and none of G1''s');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a5', $$select 1 from public.groups$$), 1, 'STORY-058 cell 10 O2 sees one group, their own');

-- ---------- cell 11: anonymous
select is(has_table_privilege('anon', 'public.profiles', 'SELECT'), false, 'STORY-058 cell 11 anon has no SELECT privilege on profiles');
select is(has_table_privilege('anon', 'public.memberships', 'SELECT'), false, 'STORY-058 cell 11 nor on memberships');
select is(has_table_privilege('anon', 'public.activity_log', 'SELECT'), false, 'STORY-058 cell 11 nor on activity_log');
set local role anon;
select throws_ok($$select * from public.profiles$$, '42501', null, 'STORY-058 cell 11 an anonymous select of profiles is refused');
select throws_ok($$select * from public.memberships$$, '42501', null, 'STORY-058 cell 11 of memberships');
select throws_ok($$select * from public.activity_log$$, '42501', null, 'STORY-058 cell 11 of activity_log');
reset role;
-- a signed-in role with no claims at all (no sub) reads nothing either
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.profiles), 0, 'STORY-058 cell 11 a token with no subject reads no profile');
select is((select count(*)::int from public.activity_log), 0, 'STORY-058 cell 11 and no entry');
reset role;

-- ---------- cell 14: a managed adult whose consent is withdrawn (P_Y)
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c8'$$), 0, 'STORY-058 cell 14 a member reads no row of P_Y (consent withdrawn)');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a4', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c8'$$), 0, 'STORY-058 cell 14 nor a viewer');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c8'$$), 1, 'STORY-058 cell 14 the creator C reads P_Y, so the record can be fixed');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c8'$$), 1, 'STORY-058 cell 14 and so does the owner');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'$$), 1, 'STORY-058 cell 14 positive control: P_X (live consent) is read by a member');
-- ---------- cell 15: a child waiting for approval (P_K)
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c9'$$), 0, 'STORY-058 cell 15 a member reads no row of P_K (waiting for the owner)');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a4', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c9'$$), 0, 'STORY-058 cell 15 nor a viewer');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a2', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c9'$$), 1, 'STORY-058 cell 15 the creator C reads it');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a1', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c9'$$), 1, 'STORY-058 cell 15 and the owner');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000ca'$$), 1, 'STORY-058 cell 15 positive control: P_K2 (approved) is read by a member');
-- ---------- cell 16: consent restored inside the test's transaction
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c8', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral', '2026-12-10 10:00:00+00');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c8'$$), 1, 'STORY-058 cell 16 with a new live managed_adult record a member reads P_Y again');
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a4', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c8'$$), 1, 'STORY-058 cell 16 and a viewer too');
update public.profiles set approved_at = '2026-12-11 10:00:00+00', approved_by = '00000000-0000-0000-0000-0000000000a1' where id = '00000000-0000-0000-0000-0000000000c9';
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c9'$$), 1, 'STORY-058 cell 16 and once the owner approves P_K, a member reads it');

-- ---------- edges
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', $$select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000f9'$$), 0, 'STORY-058 edge a query for an id that does not exist returns 0 rows, not an error');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a8', 'solo@example.test');
insert into public.accounts (id, display_name, age_confirmed_at) values ('00000000-0000-0000-0000-0000000000a8', 'Solo Owner', '2026-12-01 09:00:00+00');
insert into public.groups (id, name) values ('00000000-0000-0000-0000-0000000000b3', 'Solo family');
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ('00000000-0000-0000-0000-0000000000c0', '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a8', 'Solo Owner', '1970-01-01');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-0000000000b3', 'owner', '00000000-0000-0000-0000-0000000000c0');
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a8', 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', '2026-12-01 09:00:00+00'), ('00000000-0000-0000-0000-0000000000a8', 'family_visibility', 'self', 'family-4e5f6a7b', 'button', '2026-12-01 09:00:00+00');
select is(pg_temp.q('00000000-0000-0000-0000-0000000000a8', 'select id from public.profiles'), pg_temp.ids('c0'), 'STORY-058 edge a group with only its owner returns one profile');
-- an account that has not confirmed an adult date of birth sees nothing at all (STORY-100 AC6), whatever the policies say
update public.accounts set age_confirmed_at = null where id = '00000000-0000-0000-0000-0000000000a3';
select is(pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select 1 from public.profiles') + pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select 1 from public.memberships') + pg_temp.n('00000000-0000-0000-0000-0000000000a3', 'select 1 from public.activity_log'), 0, 'STORY-058 permissions an account that has not saved an adult date of birth sees nothing at all (STORY-100 AC6)');
update public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00' where id = '00000000-0000-0000-0000-0000000000a3';
-- clients cannot write any of this
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$update public.profiles set approved_at = now() where id = '00000000-0000-0000-0000-0000000000c9'$$, '42501', null, 'STORY-058 the owner cannot approve a child with a query: approval is the function''s job');
select throws_ok($$insert into public.profiles (group_id, full_name) values ('00000000-0000-0000-0000-0000000000b1', 'Direct Insert')$$, '42501', null, 'STORY-058 nobody can insert a profile with a query (no profile without its consent)');
reset role;

select * from finish();
rollback;
