-- STORY-062 cells 1-12 at the database level: change role and transfer ownership. Direct table writes are denied to every client role;
-- the two server functions (service_role only, called by the Edge Functions change-role and transfer-ownership with the verified account id)
-- enforce who may do what. Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.3. Uses the shared fixture (section 4).
--   public.change_member_role(p_actor uuid, p_target uuid, p_new_role text, p_now timestamptz default now()) returns void
--   public.transfer_ownership(p_actor uuid, p_target uuid, p_now timestamptz default now()) returns void
-- Errors are P0001 with a fixed code as the message: not_found (404), forbidden (403), invalid_role (400), invalid_target (400).
-- Order of checks: the target must be in the actor's group (else not_found, whatever the actor's role), then the actor must be the owner
-- (else forbidden), then the new role must be caregiver, member or viewer (else invalid_role), then the target must not be the owner (invalid_target).
begin;
select plan(101);
\ir fixtures/rls_fixture.psql

create function pg_temp.role_of(p uuid) returns text language sql as $$ select role from public.memberships where account_id = p $$;
create function pg_temp.msg(q text) returns text language plpgsql as $$ declare m text; begin execute q; return 'no error'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.roles() returns text language sql as $$ select string_agg(role, ',' order by account_id) from public.memberships $$;
create temp table _roles0 as select account_id, role from public.memberships;
create function pg_temp.unchanged() returns boolean language sql as $$ select not exists (select 1 from public.memberships m full join _roles0 r using (account_id) where m.role is distinct from r.role) $$;

select has_function('public', 'change_member_role', array['uuid', 'uuid', 'text', 'timestamp with time zone'], 'STORY-062 public.change_member_role exists');
select has_function('public', 'transfer_ownership', array['uuid', 'uuid', 'timestamp with time zone'], 'STORY-062 public.transfer_ownership exists');
select is(has_function_privilege('anon', 'public.change_member_role(uuid,uuid,text,timestamptz)', 'EXECUTE'), false, 'STORY-062 anon cannot execute change_member_role');
select is(has_function_privilege('authenticated', 'public.change_member_role(uuid,uuid,text,timestamptz)', 'EXECUTE'), false, 'STORY-062 authenticated cannot execute change_member_role: only the Edge Function can, with the verified account id');
select is(has_function_privilege('service_role', 'public.change_member_role(uuid,uuid,text,timestamptz)', 'EXECUTE'), true, 'STORY-062 service_role can execute change_member_role');
select is(has_function_privilege('anon', 'public.transfer_ownership(uuid,uuid,timestamptz)', 'EXECUTE'), false, 'STORY-062 anon cannot execute transfer_ownership');
select is(has_function_privilege('authenticated', 'public.transfer_ownership(uuid,uuid,timestamptz)', 'EXECUTE'), false, 'STORY-062 authenticated cannot execute transfer_ownership');
select is(has_function_privilege('service_role', 'public.transfer_ownership(uuid,uuid,timestamptz)', 'EXECUTE'), true, 'STORY-062 service_role can execute transfer_ownership');
select is((select prosecdef and proconfig = array['search_path=""'] from pg_proc where oid = 'public.change_member_role(uuid,uuid,text,timestamptz)'::regprocedure), true, 'STORY-062 change_member_role is SECURITY DEFINER with an empty search_path');
select is((select prosecdef and proconfig = array['search_path=""'] from pg_proc where oid = 'public.transfer_ownership(uuid,uuid,timestamptz)'::regprocedure), true, 'STORY-062 transfer_ownership is SECURITY DEFINER with an empty search_path');

-- ---------- direct writes are denied to every client role, at both levels (privilege and attempt)
select is(has_table_privilege('authenticated', 'public.memberships', 'INSERT, UPDATE, DELETE'), false, 'STORY-062 no client privilege to write memberships (slice 2, re-asserted)');
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$update public.memberships set role = 'caregiver' where account_id = '00000000-0000-0000-0000-0000000000a3'$$, '42501', null, 'STORY-062 cell 1 (direct) even the owner cannot change a role by writing the table: the function is the only path');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$update public.memberships set role = 'owner' where account_id = '00000000-0000-0000-0000-0000000000a2'$$, '42501', null, 'STORY-062 cell 2 (direct) a caregiver cannot promote themselves');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
select throws_ok($$update public.memberships set role = 'caregiver' where account_id = '00000000-0000-0000-0000-0000000000a3'$$, '42501', null, 'STORY-062 cell 3 (direct) a member cannot promote themselves');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a4');
select throws_ok($$update public.memberships set role = 'member' where account_id = '00000000-0000-0000-0000-0000000000a4'$$, '42501', null, 'STORY-062 cell 4 (direct) a viewer cannot promote themselves');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a5');
select throws_ok($$update public.memberships set role = 'viewer' where account_id = '00000000-0000-0000-0000-0000000000a6'$$, '42501', null, 'STORY-062 cell 6 (direct) another family''s owner cannot write our memberships either');
reset role;
select ok(pg_temp.unchanged(), 'STORY-062 none of the direct attempts changed a role');

-- ---------- cell 1: the owner changes roles (M to caregiver, C to viewer)
set local role service_role;
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'caregiver', '2026-12-20 10:00:00+00')$$, 'STORY-062 cell 1 the owner changes the member to caregiver');
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', 'viewer', '2026-12-20 10:01:00+00')$$, 'STORY-062 cell 1 the owner changes the caregiver to viewer');
reset role;
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a3'), 'caregiver', 'STORY-062 cell 1 M is now a caregiver');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a2'), 'viewer', 'STORY-062 cell 1 C is now a viewer');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a1'), 'owner', 'STORY-062 cell 1 the owner is still the owner');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a4'), 'viewer', 'STORY-062 cell 1 nobody else changed');
set local role service_role;
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'viewer', '2026-12-20 10:02:00+00')$$, 'STORY-062 cell 1 any of the three roles can be set: viewer');
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'member', '2026-12-20 10:03:00+00')$$, 'STORY-062 cell 1 member');
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'member', '2026-12-20 10:04:00+00')$$, 'STORY-062 cell 1 setting the role a person already has is accepted and changes nothing');
reset role;
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a3'), 'member', 'STORY-062 cell 1 M ends as a member');
-- put the fixture roles back for the denial cells
update public.memberships set role = 'caregiver' where account_id = '00000000-0000-0000-0000-0000000000a2';
delete from public.activity_log;

-- ---------- cells 2-4: caregiver, member, viewer are denied (403 forbidden), whatever they ask for
set local role service_role;
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'owner')$$), 'forbidden', 'STORY-062 cell 2 a caregiver asking to make themselves owner gets forbidden');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3', 'viewer')$$), 'forbidden', 'STORY-062 cell 2 a caregiver changing a member to viewer gets forbidden');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3', 'caregiver')$$), 'forbidden', 'STORY-062 cell 3 a member promoting themselves to caregiver gets forbidden');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a4', 'member')$$), 'forbidden', 'STORY-062 cell 4 a viewer promoting themselves to member gets forbidden');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a3', 'viewer')$$), 'forbidden', 'STORY-062 cell 4 a viewer demoting a member gets forbidden');
reset role;
select ok(pg_temp.unchanged(), 'STORY-062 cells 2-4 no role changed');
select is((select count(*)::int from public.activity_log), 0, 'STORY-062 cells 2-4 and nothing was logged');

-- ---------- cell 5: nobody can set owner; the owner cannot demote themselves
set local role service_role;
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'owner')$$), 'invalid_role', 'STORY-062 cell 5 even the owner cannot make someone else an owner (only transfer does)');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'admin')$$), 'invalid_role', 'STORY-062 cell 5 an unknown role is invalid_role');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', null)$$), 'invalid_role', 'STORY-062 cell 5 a missing role is invalid_role');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'caregiver')$$), 'invalid_target', 'STORY-062 cell 5 the owner cannot demote themselves: the family would have no owner');
reset role;
select ok(pg_temp.unchanged(), 'STORY-062 cell 5 no role changed');
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b1' and role = 'owner'), 1, 'STORY-062 cell 5 the group still has exactly one owner');

-- ---------- cell 6: cross-group is not_found for everyone (the target is invisible), before any role check
set local role service_role;
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a6', 'viewer')$$), 'not_found', 'STORY-062 cell 6 O changing M2 (other family) gets not_found');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a6', 'viewer')$$), 'not_found', 'STORY-062 cell 6 C changing M2 gets not_found, not forbidden');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a6', 'viewer')$$), 'not_found', 'STORY-062 cell 6 M changing M2 gets not_found');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a6', 'viewer')$$), 'not_found', 'STORY-062 cell 6 V changing M2 gets not_found');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000a3', 'viewer')$$), 'not_found', 'STORY-062 cell 6 O2 changing M (family one) gets not_found');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000a1', 'viewer')$$), 'not_found', 'STORY-062 cell 6 O2 changing the owner of family one gets not_found');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f9', 'viewer')$$), 'not_found', 'STORY-062 cell 6 an id that is nobody gets the same not_found (no way to tell existing from missing)');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-0000000000a3', 'viewer')$$), 'not_found', 'STORY-062 cell 6 an actor who is nobody gets not_found');
reset role;
select ok(pg_temp.unchanged(), 'STORY-062 cell 6 no role changed in either family');
select is((select count(*)::int from public.activity_log), 0, 'STORY-062 cell 6 nothing was logged');

-- an owner whose consent is withdrawn sees nothing, so cannot act (same rule as app.my_group_id())
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where account_id = '00000000-0000-0000-0000-0000000000a1' and kind = 'family_visibility';
set local role service_role;
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'viewer')$$), 'not_found', 'STORY-062 an owner who withdrew consent gets not_found: the admin functions follow the same group rule as RLS');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2')$$), 'not_found', 'STORY-062 and cannot transfer either');
reset role;
update public.consent_records set withdrawn_at = null where account_id = '00000000-0000-0000-0000-0000000000a1' and kind = 'family_visibility';
select ok(pg_temp.unchanged(), 'STORY-062 consent check: no role changed');

-- ---------- cell 7: audit, ids only, same transaction
set local role service_role;
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'caregiver', '2026-12-20 11:00:00+00')$$, 'STORY-062 cell 7 setup: the owner changes M to caregiver');
reset role;
select is((select count(*)::int from public.activity_log), 1, 'STORY-062 cell 7 exactly one entry is written');
select is((select action from public.activity_log), 'role_change', 'STORY-062 cell 7 it is a role_change');
select is((select actor_account_id from public.activity_log), '00000000-0000-0000-0000-0000000000a1'::uuid, 'STORY-062 cell 7 the actor is the owner');
select is((select target_account_id from public.activity_log), '00000000-0000-0000-0000-0000000000a3'::uuid, 'STORY-062 cell 7 the target account is M');
select is((select group_id from public.activity_log), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-062 cell 7 the group is G1');
select is((select old_role || '>' || new_role from public.activity_log), 'member>caregiver', 'STORY-062 cell 7 old and new role are recorded');
select is((select at from public.activity_log), '2026-12-20 11:00:00+00'::timestamptz, 'STORY-062 cell 7 the time is the injected clock');
select is((select count(*)::int from public.activity_log where profile_id is null and invite_id is null and document_id is null), 1, 'STORY-062 cell 7 no other id is set');
select is((select count(*)::int from public.activity_log a, json_each_text(row_to_json(a)) kv where kv.value is not null and kv.value !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and kv.value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(\+[0-9]{2}:[0-9]{2}|Z)$' and kv.value not in ('role_change', 'member', 'caregiver')), 0, 'STORY-070 AC12 the entry holds only ids, the action, the two role words and the time: no name, no email');
-- a no-op change (same role) is not a change of role: it writes no entry (the log says who changed what, not who clicked)
set local role service_role;
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'caregiver', '2026-12-20 11:05:00+00')$$, 'STORY-062 cell 7 setting the same role again is accepted');
reset role;
select is((select count(*)::int from public.activity_log), 1, 'STORY-062 cell 7 and writes no second entry');

-- same transaction: if the log write fails, the role does not change
create function pg_temp.zz_boom() returns trigger language plpgsql as $$ begin raise exception 'log_write_failed'; end $$;
create trigger zz_boom before insert on public.activity_log for each row execute function pg_temp.zz_boom();
set local role service_role;
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a4', 'member')$$), 'log_write_failed', 'STORY-070 AC6 if the log write fails, the role change fails');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2')$$), 'log_write_failed', 'STORY-070 AC6 and so does a transfer');
reset role;
drop trigger zz_boom on public.activity_log;
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a4'), 'viewer', 'STORY-070 AC6 the viewer is still a viewer');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a1'), 'owner', 'STORY-070 AC6 the owner is still the owner after the failed transfer');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a2'), 'caregiver', 'STORY-070 AC6 the caregiver is still a caregiver after the failed transfer');
update public.memberships set role = 'member' where account_id = '00000000-0000-0000-0000-0000000000a3';
delete from public.activity_log;

-- ---------- cells 9-11 denials for transfer, before the successful transfer
set local role service_role;
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2')$$), 'forbidden', 'STORY-062 cell 9 a caregiver transferring ownership to themselves gets forbidden');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3')$$), 'forbidden', 'STORY-062 cell 9 a member gets forbidden');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a2')$$), 'forbidden', 'STORY-062 cell 9 a viewer gets forbidden');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7')$$) in ('not_found', 'invalid_target'), true, 'STORY-062 cell 10 a target without an account (P_X, passing its profile id) is refused');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f9')$$) in ('not_found', 'invalid_target'), true, 'STORY-062 cell 10 an id that is nobody is refused');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1')$$), 'invalid_target', 'STORY-062 the owner cannot transfer ownership to themselves');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a6')$$), 'not_found', 'STORY-062 cell 11 O transferring to M2 (other family) gets not_found');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000a3')$$), 'not_found', 'STORY-062 cell 11 O2 transferring to M (family one) gets not_found');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a6')$$), 'not_found', 'STORY-062 cell 11 a member of family one targeting family two gets not_found, not forbidden');
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'removed@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a9', 'Removed Person');
set local role service_role;
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a9')$$) in ('not_found', 'invalid_target'), true, 'STORY-062 cell 10 an account that has no membership (a removed member) cannot become owner');
reset role;
select ok(pg_temp.unchanged(), 'STORY-062 cells 9-11 no role changed');
select is((select count(*)::int from public.activity_log), 0, 'STORY-062 cells 9-11 nothing was logged');

-- ---------- cell 8: the owner transfers ownership to C; one transaction, one owner at the end
set local role service_role;
select lives_ok($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', '2026-12-20 12:00:00+00')$$, 'STORY-062 cell 8 the owner transfers ownership to the caregiver');
reset role;
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a2'), 'owner', 'STORY-062 cell 8 C is now the owner');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a1'), 'caregiver', 'STORY-062 cell 8 O is now a caregiver (team-lead decision 19 Dec 2026)');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a3'), 'member', 'STORY-062 cell 8 M is untouched');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a4'), 'viewer', 'STORY-062 cell 8 V is untouched');
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b1' and role = 'owner'), 1, 'STORY-062 cell 8 the group has exactly one owner');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a5'), 'owner', 'STORY-062 cell 8 the other family is untouched');
-- cell 12: audit, both accounts, ids only
select is((select count(*)::int from public.activity_log where action = 'role_change'), 2, 'STORY-062 cell 12 two role_change entries');
select is((select count(*)::int from public.activity_log where action = 'role_change' and actor_account_id = '00000000-0000-0000-0000-0000000000a1' and target_account_id = '00000000-0000-0000-0000-0000000000a2' and old_role = 'caregiver' and new_role = 'owner' and group_id = '00000000-0000-0000-0000-0000000000b1' and at = '2026-12-20 12:00:00+00'), 1, 'STORY-062 cell 12 one for the new owner: caregiver to owner');
select is((select count(*)::int from public.activity_log where action = 'role_change' and actor_account_id = '00000000-0000-0000-0000-0000000000a1' and target_account_id = '00000000-0000-0000-0000-0000000000a1' and old_role = 'owner' and new_role = 'caregiver' and group_id = '00000000-0000-0000-0000-0000000000b1'), 1, 'STORY-062 cell 12 one for the former owner: owner to caregiver');
select is((select count(*)::int from public.activity_log a, json_each_text(row_to_json(a)) kv where kv.value is not null and kv.value !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and kv.value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(\+[0-9]{2}:[0-9]{2}|Z)$' and kv.value not in ('role_change', 'owner', 'caregiver')), 0, 'STORY-070 AC12 cell 12 the transfer entries hold ids, words and a time only');
-- the new owner can act, the old one no longer can
set local role service_role;
select lives_ok($$select public.change_member_role('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3', 'viewer')$$, 'STORY-062 cell 8 the new owner can change roles');
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'member')$$), 'forbidden', 'STORY-062 cell 8 the former owner now gets forbidden');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3')$$), 'forbidden', 'STORY-062 cell 8 and cannot transfer again');
select lives_ok($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1')$$, 'STORY-062 cell 8 the new owner can hand it back');
reset role;
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b1' and role = 'owner'), 1, 'STORY-062 cell 8 still exactly one owner');
select is(pg_temp.role_of('00000000-0000-0000-0000-0000000000a1'), 'owner', 'STORY-062 cell 8 and it is O again');
-- who is the owner is also what groups.created_by says nothing about: it is history, not authority
select is((select created_by from public.groups where id = '00000000-0000-0000-0000-0000000000b1'), '00000000-0000-0000-0000-0000000000a1'::uuid, 'STORY-062 groups.created_by is history and is not rewritten by a transfer');

-- ---------- the RLS view of the result: what each role can read about memberships through the policy
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.memberships), 4, 'STORY-062 a member reads the four G1 memberships after all of this');
reset role;

select * from finish();
rollback;
