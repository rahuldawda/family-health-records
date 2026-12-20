-- Security review L5 (team-lead decision 20 Dec 2026): public.create_invite allows 20 invites an hour per account (P0001 `rate_limited`) and at most 20 OPEN
-- invites per group (P0001 `too_many_open_invites`). Open = unused and not expired at p_now. The clock is p_now, as everywhere. Order of checks: the existing
-- order (not_found, forbidden, invalid_role, adult_not_confirmed) comes first, then the two limits; a refused call writes nothing and logs nothing.
-- Uses the shared fixture.
begin;
select plan(31);
\ir fixtures/rls_fixture.psql

create function pg_temp.h(t text) returns bytea language sql as $$ select sha256(convert_to(t, 'UTF8')) $$;
-- create one invite as `p_actor` at p_now: returns the error code or 'no error'. When it worked and p_use is true the invite is marked used straight away,
-- so a run of calls tests the hourly limit without filling the group's open-invite cap.
create function pg_temp.inv(p_actor uuid, p_group uuid, p_tok text, p_now timestamptz, p_use boolean default false, p_role text default 'member') returns text language plpgsql as $$
declare m text;
begin
  set local role service_role;
  perform public.create_invite(p_actor, p_group, pg_temp.h(p_tok), p_role, true, null, p_now);
  reset role;
  if p_use then update public.invites set used_at = p_now where token_hash = pg_temp.h(p_tok); end if;
  return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m;
end $$;
create function pg_temp.n_open(p_group uuid, p_now timestamptz) returns int language sql as $$ select count(*)::int from public.invites where group_id = p_group and used_at is null and expires_at > p_now $$;

-- ---------- the hourly limit: 20 an hour per account
create function pg_temp.run20(p_actor uuid, p_group uuid, p_prefix text, p_now timestamptz) returns int language plpgsql as $$
declare ok int := 0;
begin
  for i in 1..20 loop
    if pg_temp.inv(p_actor, p_group, p_prefix || i, p_now, true) = 'no error' then ok := ok + 1; end if;
  end loop;
  return ok;
end $$;
select is(pg_temp.run20('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'rate-', '2026-12-20 12:00:00+00'), 20, 'L5 the owner can create 20 invites in an hour');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'rate-21', '2026-12-20 12:00:00+00', true), 'rate_limited', 'L5 the 21st in the same hour is refused with rate_limited');
select is((select count(*)::int from public.invites where token_hash = pg_temp.h('rate-21')), 0, 'L5 and no invite row was written');
select is((select count(*)::int from public.activity_log where action = 'invite'), 20, 'L5 and no log entry: exactly the 20 that were made');
select is(pg_temp.n_open('00000000-0000-0000-0000-0000000000b1', '2026-12-20 12:00:00+00'), 0, 'L5 setup check: none of the 20 is open, so it was the hourly limit and not the group cap that answered');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'rate-22', '2026-12-20 12:30:00+00', true), 'rate_limited', 'L5 half an hour later, still the same hour: still refused');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'rate-23', '2026-12-20 14:00:00+00', true), 'no error', 'L5 two hours later the limit has reset: accepted');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b2', 'rate-g2', '2026-12-20 12:00:00+00', true), 'no error', 'L5 the limit is per account: the owner of another family is not affected');
select is((select count(*)::int from public.rate_limit_hits where row_to_json(rate_limit_hits)::text like '%00000000-0000-0000-0000-0000000000a1%'), 0, 'L5 the limiter stores no account id (only an HMAC key)');

-- ---------- the cap: at most 20 open invites per group (a later hour, so the hourly limit is not in play)
insert into public.invites (group_id, token_hash, role, created_by, created_at, expires_at)
  select '00000000-0000-0000-0000-0000000000b1', pg_temp.h('open-' || i), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-20 16:00:00+00', '2026-12-27 16:00:00+00' from generate_series(1, 19) i;
select is(pg_temp.n_open('00000000-0000-0000-0000-0000000000b1', '2026-12-20 18:00:00+00'), 19, 'L5 setup: 19 open invites');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'cap-20', '2026-12-20 18:00:00+00'), 'no error', 'L5 the 20th open invite is accepted');
select is(pg_temp.n_open('00000000-0000-0000-0000-0000000000b1', '2026-12-20 18:00:00+00'), 20, 'L5 exactly 20 are open now');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'cap-21', '2026-12-20 18:00:00+00'), 'too_many_open_invites', 'L5 the 21st open invite is refused with too_many_open_invites');
select is((select count(*)::int from public.invites where token_hash = pg_temp.h('cap-21')), 0, 'L5 and no row was written');
select is((select count(*)::int from public.activity_log where action = 'invite' and at = '2026-12-20 18:00:00+00'), 1, 'L5 nor a log entry (only the 20th has one)');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b2', 'cap-g2', '2026-12-20 18:00:00+00'), 'no error', 'L5 the cap is per group: the other family can still invite');
-- a used invite stops counting
update public.invites set used_at = '2026-12-20 18:01:00+00' where token_hash = pg_temp.h('open-1');
select is(pg_temp.n_open('00000000-0000-0000-0000-0000000000b1', '2026-12-20 18:02:00+00'), 19, 'L5 using one invite makes it not open');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'cap-after-use', '2026-12-20 18:02:00+00'), 'no error', 'L5 so another can be created');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'cap-again', '2026-12-20 18:03:00+00'), 'too_many_open_invites', 'L5 and then the cap is reached again');
-- an expired invite stops counting: move the clock past the expiry of the 19 seeded ones (7 days after 16:00)
select is(pg_temp.n_open('00000000-0000-0000-0000-0000000000b1', '2026-12-27 19:00:00+00'), 0, 'L5 at a later clock all of them have expired and none is open');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'cap-expired', '2026-12-27 19:00:00+00'), 'no error', 'L5 expired invites do not count towards the cap');
-- an invite refused for being under 18 is used, so it does not count either
insert into public.invites (group_id, token_hash, role, created_by, created_at, expires_at, used_at, refused_reason)
  select '00000000-0000-0000-0000-0000000000b1', pg_temp.h('young-' || i), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-28 09:00:00+00', '2027-01-04 09:00:00+00', '2026-12-28 10:00:00+00', 'under_18' from generate_series(1, 25) i;
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'cap-young', '2026-12-28 11:00:00+00'), 'no error', 'L5 25 invites refused as under 18 do not count (they are used)');

-- ---------- the limits come after the authorisation checks: nobody learns the limit state of a family they are not in or may not invite for
insert into public.invites (group_id, token_hash, role, created_by, created_at, expires_at)
  select '00000000-0000-0000-0000-0000000000b1', pg_temp.h('fill-' || i), 'member', '00000000-0000-0000-0000-0000000000a1', '2027-01-10 09:00:00+00', '2027-01-17 09:00:00+00' from generate_series(1, 20) i;
select is(pg_temp.n_open('00000000-0000-0000-0000-0000000000b1', '2027-01-10 10:00:00+00'), 20, 'L5 order setup: G1 is at the cap');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'ord-c', '2027-01-10 10:00:00+00'), 'forbidden', 'L5 order: a caregiver gets forbidden, not too_many_open_invites');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b1', 'ord-x', '2027-01-10 10:00:00+00'), 'not_found', 'L5 order: the owner of another family gets not_found');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ord-o', '2027-01-10 10:00:00+00', false, 'owner'), 'invalid_role', 'L5 order: an owner invite is invalid_role, not a limit error');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ord-ok', '2027-01-10 10:00:00+00'), 'too_many_open_invites', 'L5 order: a valid request from the owner is the one that meets the cap');

-- ---------- a refused call does not use up the hour: 20 invalid or forbidden attempts do not lock the owner out
create function pg_temp.spam(p_actor uuid, p_role text, p_now timestamptz) returns void language plpgsql as $$
begin for i in 1..25 loop perform pg_temp.inv(p_actor, '00000000-0000-0000-0000-0000000000b2', 'spam-' || i, p_now, false, p_role); end loop; end $$;
select pg_temp.spam('00000000-0000-0000-0000-0000000000a5', 'owner', '2027-02-01 12:00:00+00');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b2', 'after-spam', '2027-02-01 12:00:00+00', true), 'no error', 'L5 25 refused attempts (invalid_role) do not use up the owner''s hour');
select pg_temp.spam('00000000-0000-0000-0000-0000000000a6', 'member', '2027-02-01 12:00:00+00');
select is(pg_temp.inv('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b2', 'after-spam-2', '2027-02-01 12:00:00+00', true), 'no error', 'L5 nor do 25 forbidden attempts by a member of the same family');

-- ---------- the limits do not touch the other functions
set local role service_role;
select lives_ok($$select public.list_open_invites('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '2027-01-10 10:00:00+00')$$, 'L5 listing the invites still works at the cap');
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'viewer')$$, 'L5 and so does changing a role');
reset role;

select * from finish();
rollback;
