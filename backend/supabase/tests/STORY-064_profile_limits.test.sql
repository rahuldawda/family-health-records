-- Security review L10 of slice 3 PR 4 and PR 5 (docs/security/reviews/slice-3-pr4-5.md; team-lead decision 20 Dec 2026): public.create_managed_profile allows 20 profiles
-- an hour per account (P0001 `rate_limited`) and at most 50 profiles WITHOUT an account per family (P0001 `too_many_profiles`; people with a sign-in do not count). Order:
-- the existing checks first (not_found, forbidden, invalid_name, invalid_date, invalid_relationship, consent_missing), then the cap, then the hourly counter. A refused call
-- writes nothing and does not use up the hour; the limiter stores no account id. The clock is p_now, as everywhere. Uses the shared fixture (4 managed profiles in G1 to start).
begin;
select plan(31);
\ir fixtures/rls_fixture.psql

create function pg_temp.mk(p_actor uuid, p_group uuid, p_name text, p_now timestamptz, p_method text default 'oral', p_tv text default 'managed-985a8bdb', p_dob date default '1948-08-08', p_att boolean default true) returns text language plpgsql as $$
declare m text;
begin
  set local role service_role;
  perform public.create_managed_profile(p_actor, p_group, p_name, p_dob, 'grandparent', p_tv, p_method, p_att, p_now);
  reset role;
  return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m;
end $$;
create function pg_temp.n_managed(p_group uuid) returns int language sql as $$ select count(*)::int from public.profiles where group_id = p_group and account_id is null $$;
create function pg_temp.fill_to(p_group uuid, p_target int, p_by uuid) returns void language plpgsql as $$
begin
  insert into public.profiles (group_id, full_name, date_of_birth, managed_by, relationship)
  select p_group, 'Filler ' || i, '1950-01-01', p_by, 'other' from generate_series(1, greatest(p_target - pg_temp.n_managed(p_group), 0)) i;
end $$;
create function pg_temp.run(p_actor uuid, p_group uuid, p_prefix text, p_n int, p_now timestamptz) returns int language plpgsql as $$
declare ok int := 0;
begin
  for i in 1..p_n loop if pg_temp.mk(p_actor, p_group, p_prefix || i, p_now) = 'no error' then ok := ok + 1; end if; end loop;
  return ok;
end $$;

-- ---------- the hourly limit: 20 an hour per account
select is(pg_temp.n_managed('00000000-0000-0000-0000-0000000000b1'), 4, 'L10 setup: the fixture family has 4 people without an account');
select is(pg_temp.run('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Hour ', 20, '2026-12-20 12:00:00+00'), 20, 'L10 the owner can add 20 people in an hour');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Hour 21', '2026-12-20 12:00:00+00'), 'rate_limited', 'L10 the 21st in the same hour is refused with rate_limited');
select is((select count(*)::int from public.profiles where full_name = 'Hour 21'), 0, 'L10 and no profile was written');
select is((select count(*)::int from public.consent_records where subject_profile_id in (select id from public.profiles where full_name like 'Hour %')), 20, 'L10 nor a consent record: exactly the 20 that were made');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Hour 22', '2026-12-20 12:45:00+00'), 'rate_limited', 'L10 later in the same hour: still refused');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Next Hour', '2026-12-20 14:00:00+00'), 'no error', 'L10 two hours later the limit has reset');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'By Caregiver', '2026-12-20 12:00:00+00'), 'no error', 'L10 the limit is per account: a caregiver of the same family can still add');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b2', 'Other Family', '2026-12-20 12:00:00+00'), 'no error', 'L10 and so can the owner of another family');
select is((select count(*)::int from public.rate_limit_hits where row_to_json(rate_limit_hits)::text like '%00000000-0000-0000-0000-0000000000a1%'), 0, 'L10 the limiter stores no account id in clear (only a key hash)');
select is((select count(*)::int from public.activity_log), 0, 'L10 nothing in the activity log (adding a person is not an action word)');

-- ---------- refused calls do not use up the hour
select is((select count(*)::int from (select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '', '2026-12-20 16:00:00+00') r from generate_series(1, 25)) x where r = 'invalid_name'), 25, 'L10 25 refused calls (empty name) are all invalid_name');
select is((select count(*)::int from (select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Bad Consent', '2026-12-20 16:00:00+00', 'button') r from generate_series(1, 25)) x where r = 'consent_missing'), 25, 'L10 and 25 with a method the kind does not allow are all consent_missing');
select is((select count(*)::int from (select pg_temp.mk('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', 'By Member', '2026-12-20 16:00:00+00') r from generate_series(1, 25)) x where r = 'forbidden'), 25, 'L10 and 25 by a member are all forbidden');
select is(pg_temp.run('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'After Refusals ', 20, '2026-12-20 16:00:00+00'), 20, 'L10 after all those refusals the owner can still add 20 in that hour: they used none of it');

-- ---------- the cap: at most 50 people without an account per family
select pg_temp.fill_to('00000000-0000-0000-0000-0000000000b1', 49, '00000000-0000-0000-0000-0000000000a2');
select is(pg_temp.n_managed('00000000-0000-0000-0000-0000000000b1'), 49, 'L10 setup: the family has 49 people without an account');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Number Fifty', '2026-12-20 20:00:00+00'), 'no error', 'L10 the 50th is accepted');
select is(pg_temp.n_managed('00000000-0000-0000-0000-0000000000b1'), 50, 'L10 exactly 50 now');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Number Fifty One', '2026-12-20 20:00:00+00'), 'too_many_profiles', 'L10 the 51st is refused with too_many_profiles');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'Caregiver Fifty One', '2026-12-20 20:00:00+00'), 'too_many_profiles', 'L10 for a caregiver too: the cap is per family');
select is((select count(*)::int from public.profiles where full_name in ('Number Fifty One', 'Caregiver Fifty One')), 0, 'L10 and nothing was written');
select is(pg_temp.n_managed('00000000-0000-0000-0000-0000000000b1'), 50, 'L10 still 50');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b2', 'Other Family Two', '2026-12-20 20:00:00+00'), 'no error', 'L10 the other family is not affected by the cap');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Child At Cap', '2026-12-20 20:00:00+00', 'button', 'parental-2ce4c48d', '2016-05-05'), 'too_many_profiles', 'L10 a child profile counts and is refused at the cap like an adult');
-- people with a sign-in do not count: the family has 4 own profiles and the cap still reads 50 people without an account
select is((select count(*)::int from public.profiles where group_id = '00000000-0000-0000-0000-0000000000b1' and account_id is not null), 4, 'L10 the four members'' own profiles are not part of the 50');

-- ---------- order: the existing checks first, then the cap, then the hourly counter
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', 'Order Member', '2026-12-20 20:00:00+00'), 'forbidden', 'L10 order: at the cap a member still gets forbidden');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b1', 'Order Other', '2026-12-20 20:00:00+00'), 'not_found', 'L10 order: the owner of another family still gets not_found');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '', '2026-12-20 20:00:00+00'), 'invalid_name', 'L10 order: at the cap an invalid name is invalid_name');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Order Consent', '2026-12-20 20:00:00+00', 'button'), 'consent_missing', 'L10 order: at the cap a bad consent is consent_missing');
-- the owner has used 20 profiles in the 16:00 hour; add 20 in the 22:00 hour (cap not yet reached by a fresh family), then reach the cap: the cap is reported, not the hour
select pg_temp.fill_to('00000000-0000-0000-0000-0000000000b2', 20, '00000000-0000-0000-0000-0000000000a6');
select is(pg_temp.run('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b2', 'G2 Hour ', 20, '2026-12-21 06:00:00+00'), 20, 'L10 order setup: the other owner uses up their hour');
select pg_temp.fill_to('00000000-0000-0000-0000-0000000000b2', 50, '00000000-0000-0000-0000-0000000000a6');
select is(pg_temp.mk('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b2', 'Both Limits', '2026-12-21 06:00:00+00'), 'too_many_profiles', 'L10 order: with the family at the cap AND the hour used up, the answer is too_many_profiles (the cap comes first)');

select * from finish();
rollback;
