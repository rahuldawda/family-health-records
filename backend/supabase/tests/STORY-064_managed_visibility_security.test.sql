-- Security review L11 of slice 3 PR 4 and PR 5 (docs/security/reviews/slice-3-pr4-5.md): the helper behind the profiles policy for people without a login,
-- app.managed_profile_visible, is executable by `authenticated` and used to take the profile's account, creator and approval time as ARGUMENTS, so a signed-in user could ask
-- about any profile id in any family. The fix lets the helper take only the profile id, read the row itself and check the caller's family. This file pins the behaviour, not the
-- exact name: it finds the helper in schema `app` whose name starts with managed_profile_visible, takes one argument and is executable by authenticated; the four-argument version
-- must not be executable by authenticated. Same rule as L8 (STORY-100_security_pr3.test.sql). Uses the shared fixture.
begin;
select plan(29);
\ir fixtures/rls_fixture.psql

-- the client-callable helper: its name and argument types
create temp table _h as
  select p.oid::regprocedure::text as sig, p.proname::text as name
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'app' and p.proname like 'managed_profile_visible%' and p.pronargs = 1
     and has_function_privilege('authenticated', p.oid, 'EXECUTE');
-- the answer for a given account asking about a given profile: 'true', 'false' or 'error' (a failure is not an answer to leak); null when there is no such helper
create function pg_temp.vis(p_account uuid, p_profile uuid) returns text language plpgsql as $$
declare r text; v_sig text := (select sig from _h limit 1);
begin
  if v_sig is null then return null; end if;
  perform pg_temp.act(p_account);
  begin
    execute format('select coalesce(%s(%L)::text, ''null'')', replace(v_sig, '(uuid)', ''), p_profile) into r;
  exception when others then r := 'error';
  end;
  reset role;
  return r;
end $$;

-- another family's managed people, for the "outside my family" asks
insert into public.profiles (id, group_id, full_name, date_of_birth, managed_by, relationship) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b2', 'Elsewhere Adult', '1950-01-01', '00000000-0000-0000-0000-0000000000a5', 'parent'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b2', 'Elsewhere Child', '2016-01-01', '00000000-0000-0000-0000-0000000000a5', 'child');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values
  ('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000d1', 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral', '2026-12-01 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000d2', 'parental', 'parent', 'parental-2ce4c48d', 'button', '2026-12-01 10:00:00+00');
update public.profiles set approved_at = '2026-12-02 10:00:00+00', approved_by = '00000000-0000-0000-0000-0000000000a5' where id = '00000000-0000-0000-0000-0000000000d2';

-- ---------- the helper takes only a profile id and answers only for the caller's own family
select is((select count(*)::int from _h), 1, 'L11 exactly one one-argument managed_profile_visible helper is executable by authenticated');
select is(coalesce((select pronargs::int from pg_proc where oid = (select sig from _h limit 1)::regprocedure), -1), 1, 'L11 it takes one argument, the profile id (the caller cannot hand it an account, a creator or an approval time)');
select is((select arg from (select pg_get_function_arguments((select sig from _h limit 1)::regprocedure) as arg) x) ~* 'uuid', true, 'L11 and that argument is a uuid');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname like 'managed_profile_visible%' and p.pronargs > 1 and has_function_privilege('authenticated', p.oid, 'EXECUTE')), 0, 'L11 no many-argument version is executable by authenticated any more');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname like 'managed_profile_visible%' and has_function_privilege('anon', p.oid, 'EXECUTE')), 0, 'L11 anon can execute none of them');

-- ---------- inside the family it gives the answers the policy needs
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7'), 'true', 'L11 a member asking about P_X (live managed_adult consent): true');
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c8'), 'false', 'L11 a member asking about P_Y (consent withdrawn): false');
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c8'), 'true', 'L11 its creator asking about P_Y: true (so the record can be fixed)');
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c8'), 'true', 'L11 the owner asking about P_Y: true');
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c9'), 'false', 'L11 a member asking about P_K (a child waiting for approval): false');
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c9'), 'false', 'L11 a viewer asking about P_K: false');
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c9'), 'true', 'L11 its creator asking about P_K: true');
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c9'), 'true', 'L11 the owner asking about P_K: true');
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ca'), 'true', 'L11 a member asking about P_K2 (approved, live parental consent): true');

-- ---------- outside the family it never says anything useful, whoever asks and whatever the profile: the answer is never 'true', and it is the same answer as for
-- an id that does not exist (the helper may answer false or null; both read as "no" in the policy), so existence is not revealed
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000d1'), 'true', 'L11 a member of G1 asking about a G2 managed adult WITH a live consent: false (not true)');
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1'), 'true', 'L11 the owner of G1 asking about the same: false');
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000d1'), 'true', 'L11 and a caregiver of G1');
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000d2'), 'true', 'L11 a member of G1 asking about a G2 approved child with live consent: false');
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c5'), 'true', 'L11 asking about a G2 member''s own profile (P_O2): false');
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000c7'), 'true', 'L11 the owner of G2 asking about P_X of G1: false');
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000c9'), 'true', 'L11 and about the waiting child P_K of G1: false (an owner of another family learns nothing about it)');
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000c8'), 'true', 'L11 and a member of G2 about P_Y of G1: false');
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000f9'), 'true', 'L11 a profile id that does not exist is never true');
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', null), 'true', 'L11 a null profile id is never true and is not an error');
select is(pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000d1'), pg_temp.vis('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000f9'), 'L11 an existing profile of another family gets exactly the answer a missing id gets');
-- an account that cannot see its own family (consent withdrawn) cannot use the helper to read about its family either
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where account_id = '00000000-0000-0000-0000-0000000000a4' and kind = 'privacy_notice';
select isnt(pg_temp.vis('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c7'), 'true', 'L11 a member whose consent is withdrawn has no family, so the helper says false even for P_X');
update public.consent_records set withdrawn_at = null where account_id = '00000000-0000-0000-0000-0000000000a4';

-- ---------- the policy still follows the helper: what a member can read is unchanged
create function pg_temp.sees(p_account uuid, p_profile uuid) returns int language plpgsql as $$ declare r int; begin perform pg_temp.act(p_account); select count(*)::int into r from public.profiles where id = p_profile; reset role; return r; end $$;
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7'), 1, 'L11 the policy: a member reads P_X');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c9'), 0, 'L11 the policy: and not the waiting child P_K');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000d1'), 0, 'L11 the policy: and nothing of the other family');

select * from finish();
rollback;
