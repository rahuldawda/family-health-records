-- Security review of slice 3 PR 1 and PR 2 (docs/security/reviews/slice-3-pr1-2.md, 20 Dec 2026), the database half:
--   M1  transfer_ownership and change_member_role refuse a target who is not live (consent withdrawn; from PR 3, age not confirmed): `invalid_target`,
--       no change, no entry. The check comes AFTER `forbidden` and the cross-group `not_found`, so the order of docs/testing/SLICE3_ACCEPTANCE.md 3.3 holds.
--   L3  service_role has only SELECT and INSERT on activity_log (no UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER) and the purge still works (it is a definer function).
--   L4  purge_activity_log refuses a p_now more than 5 minutes in the future (and null): P0001 `invalid_now`, nothing deleted.
-- L1 (lock order) is concurrent and is in STORY-062.admin-security.int.test.ts; L5 and L6 are in STORY-066_invite_limits.test.sql and STORY-066.create-invite-security.int.test.ts.
-- Uses the shared fixture. The age-gate checks run only once PR 3's accounts.age_confirmed_at exists (they are skipped, not failed, before that).
begin;
select plan(49);
\ir fixtures/rls_fixture.psql

create function pg_temp.msg(q text) returns text language plpgsql as $$ declare m text; begin execute q; return 'no error'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.role_of(p uuid) returns text language sql as $$ select role from public.memberships where account_id = p $$;
-- the age gate is in force when app.group_of (the one definition of "which group") reads accounts.age_confirmed_at: PR 3
create function pg_temp.has_gate() returns boolean language sql as $$ select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'age_confirmed_at') and pg_get_functiondef('app.group_of(uuid)'::regprocedure) like '%age_confirmed_at%' $$;
create function pg_temp.xfer(p_actor uuid, p_target uuid) returns text language plpgsql as $$ declare r text; begin set local role service_role; r := pg_temp.msg(format('select public.transfer_ownership(%L, %L)', p_actor, p_target)); reset role; return r; end $$;
create function pg_temp.chg(p_actor uuid, p_target uuid, p_role text) returns text language plpgsql as $$ declare r text; begin set local role service_role; r := pg_temp.msg(format('select public.change_member_role(%L, %L, %L)', p_actor, p_target, p_role)); reset role; return r; end $$;
create function pg_temp.if_gate(q text) returns void language plpgsql as $$ begin if pg_temp.has_gate() then execute q; end if; end $$;
create temp table _roles0 as select account_id, role from public.memberships;
create function pg_temp.unchanged() returns boolean language sql as $$ select not exists (select 1 from public.memberships m full join _roles0 r using (account_id) where m.role is distinct from r.role) $$;

-- ---------- M1: a target who withdrew consent cannot become owner, and cannot be given a role
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where account_id = '00000000-0000-0000-0000-0000000000a3' and kind = 'family_visibility';
select is(pg_temp.xfer('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3'), 'invalid_target', 'M1 the owner cannot transfer ownership to a member whose family_visibility consent is withdrawn');
select ok(pg_temp.unchanged(), 'M1 no role changed (the owner is still the owner: the family never ends up with an owner who cannot act)');
select is((select count(*)::int from public.activity_log), 0, 'M1 and nothing was logged');
select is(pg_temp.chg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'caregiver'), 'invalid_target', 'M1 change_member_role refuses the same target (team-lead decision 20 Dec 2026)');
select ok(pg_temp.unchanged(), 'M1 and changes nothing');
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where account_id = '00000000-0000-0000-0000-0000000000a4' and kind = 'privacy_notice';
select is(pg_temp.xfer('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a4'), 'invalid_target', 'M1 withdrawing only the privacy_notice consent is enough to refuse the transfer');
select is(pg_temp.chg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a4', 'member'), 'invalid_target', 'M1 and the role change');
select ok(pg_temp.unchanged(), 'M1 still nothing changed');
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b1' and role = 'owner'), 1, 'M1 the family still has exactly one owner');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a1'), 'owner', 'M1 and it is still O, who can still act');
set local role service_role;
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', 'viewer')$$, 'M1 control: the owner can still change the role of a live member (C)');
reset role;
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a2'), 'viewer', 'M1 control: C is a viewer now');
update public.memberships set role = 'caregiver' where account_id = '00000000-0000-0000-0000-0000000000a2';
delete from public.activity_log;

-- the order of checks is unchanged: not_found for another family's member (even a non-live one), forbidden for a non-owner, then invalid_target
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where account_id = '00000000-0000-0000-0000-0000000000a6' and kind = 'family_visibility';
select is(pg_temp.xfer('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a6'), 'not_found', 'M1 order: a non-live member of ANOTHER family is not_found (cross-group stays 404 for everyone)');
select is(pg_temp.chg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a6', 'viewer'), 'not_found', 'M1 order: and for a role change');
select is(pg_temp.xfer('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3'), 'forbidden', 'M1 order: a caregiver asking to transfer to a non-live member is told forbidden, not invalid_target');
select is(pg_temp.chg('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3', 'viewer'), 'forbidden', 'M1 order: and for a role change');
select is(pg_temp.chg('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a4', 'viewer'), 'not_found', 'M1 order: a non-live actor sees no family at all (not_found), as before');
select ok(pg_temp.unchanged(), 'M1 order: nothing changed');
-- consent restored: the transfer goes through again
update public.consent_records set withdrawn_at = null where account_id in ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a6');
select is(pg_temp.xfer('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3'), 'no error', 'M1 control: with consent live again, the transfer to M works');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a3'), 'owner', 'M1 control: M is the owner');
update public.memberships set role = 'member' where account_id = '00000000-0000-0000-0000-0000000000a3';
update public.memberships set role = 'owner' where account_id = '00000000-0000-0000-0000-0000000000a1';
update public.memberships set role = 'caregiver' where account_id = '00000000-0000-0000-0000-0000000000a2';
delete from public.activity_log;

-- from PR 3: a target who has not confirmed their age cannot become owner either (if they then entered an under-18 date the family would have no owner)
select pg_temp.if_gate($q$update public.accounts set age_confirmed_at = null where id = '00000000-0000-0000-0000-0000000000a3'$q$);
select case when pg_temp.has_gate() then is(pg_temp.xfer('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3'), 'invalid_target', 'M1 PR 3: a target who has not confirmed their age cannot become owner') else skip('M1 PR 3: accounts.age_confirmed_at does not exist yet', 1) end;
select case when pg_temp.has_gate() then is(pg_temp.chg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'viewer'), 'invalid_target', 'M1 PR 3: nor given a role') else skip('M1 PR 3: accounts.age_confirmed_at does not exist yet', 1) end;
select case when pg_temp.has_gate() then ok(pg_temp.unchanged(), 'M1 PR 3: nothing changed') else skip('M1 PR 3: accounts.age_confirmed_at does not exist yet', 1) end;
select case when pg_temp.has_gate() then is((select count(*)::int from public.activity_log), 0, 'M1 PR 3: and nothing was logged') else skip('M1 PR 3: accounts.age_confirmed_at does not exist yet', 1) end;
select case when pg_temp.has_gate() then is(pg_temp.chg('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3', 'viewer'), 'forbidden', 'M1 PR 3 order: a caregiver is still told forbidden first') else skip('M1 PR 3: accounts.age_confirmed_at does not exist yet', 1) end;
select pg_temp.if_gate($q$update public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00' where id = '00000000-0000-0000-0000-0000000000a3'$q$);
select is(pg_temp.xfer('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3'), 'no error', 'M1 control: once the age is confirmed the transfer works');

-- ---------- L3: what service_role may do with activity_log
select is(has_table_privilege('service_role', 'public.activity_log', 'SELECT'), true, 'L3 service_role can SELECT activity_log');
select is(has_table_privilege('service_role', 'public.activity_log', 'INSERT'), true, 'L3 and INSERT (the admin functions and the triggers write entries)');
select is(has_table_privilege('service_role', 'public.activity_log', 'UPDATE'), false, 'L3 but not UPDATE: the log is append-only');
select is(has_table_privilege('service_role', 'public.activity_log', 'DELETE'), false, 'L3 nor DELETE (the purge is a definer function and needs no grant)');
select is(has_table_privilege('service_role', 'public.activity_log', 'TRUNCATE'), false, 'L3 nor TRUNCATE');
select is(has_table_privilege('service_role', 'public.activity_log', 'REFERENCES'), false, 'L3 nor REFERENCES');
select is(has_table_privilege('service_role', 'public.activity_log', 'TRIGGER'), false, 'L3 nor TRIGGER');
select is(has_any_column_privilege('service_role', 'public.activity_log', 'UPDATE'), false, 'L3 and no column-level UPDATE either');
delete from public.activity_log;
insert into public.activity_log (id, group_id, action, at) values
  ('00000000-0000-0000-0000-0000000001c1', '00000000-0000-0000-0000-0000000000b1', 'join', now() - interval '13 months'),
  ('00000000-0000-0000-0000-0000000001c2', '00000000-0000-0000-0000-0000000000b1', 'join', now() - interval '1 day');
set local role service_role;
select throws_ok($$update public.activity_log set action = 'view'$$, '42501', null, 'L3 a real UPDATE as service_role is refused');
select throws_ok($$delete from public.activity_log$$, '42501', null, 'L3 a real DELETE as service_role is refused');
select throws_ok($$truncate public.activity_log$$, '42501', null, 'L3 a real TRUNCATE as service_role is refused');
select lives_ok($$insert into public.activity_log (group_id, action) values ('00000000-0000-0000-0000-0000000000b1', 'view')$$, 'L3 an INSERT as service_role still works');
select is(public.purge_activity_log(), 1, 'L3 the purge still works for service_role (a definer function): it deletes the entry older than 12 months');
reset role;
select is((select count(*)::int from public.activity_log where id = '00000000-0000-0000-0000-0000000001c2'), 1, 'L3 and keeps the recent one');

-- ---------- L4: purge_activity_log refuses a clock in the future
insert into public.activity_log (id, group_id, action, at) values ('00000000-0000-0000-0000-0000000001c3', '00000000-0000-0000-0000-0000000000b1', 'join', now() - interval '13 months');
set local role service_role;
select is(pg_temp.msg($$select public.purge_activity_log(now() + interval '6 minutes')$$), 'invalid_now', 'L4 a p_now 6 minutes in the future is refused with invalid_now');
select is(pg_temp.msg($$select public.purge_activity_log('2100-01-01 00:00:00+00')$$), 'invalid_now', 'L4 so is the year 2100 (it would delete the whole log)');
select is(pg_temp.msg($$select public.purge_activity_log(null)$$), 'invalid_now', 'L4 and null');
reset role;
select is((select count(*)::int from public.activity_log where id in ('00000000-0000-0000-0000-0000000001c2', '00000000-0000-0000-0000-0000000001c3')), 2, 'L4 nothing was deleted by the refusals (the 13-month-old entry and the recent one are both still there)');
set local role service_role;
select is(pg_temp.msg($$select public.purge_activity_log(now() + interval '4 minutes')$$), 'no error', 'L4 a p_now 4 minutes ahead (clock skew) is accepted');
reset role;
select is((select count(*)::int from public.activity_log where id = '00000000-0000-0000-0000-0000000001c3'), 0, 'L4 and does its job: the 13-month-old entry is gone');
set local role service_role;
select is(public.purge_activity_log(now()), 0, 'L4 p_now = now() is accepted (nothing left to delete)');
select is(public.purge_activity_log(now() - interval '30 days'), 0, 'L4 a past p_now is accepted and only ever deletes less');
reset role;
select is((select count(*)::int from public.activity_log where id = '00000000-0000-0000-0000-0000000001c2'), 1, 'L4 the recent entry survives every one of those calls');

select * from finish();
rollback;
