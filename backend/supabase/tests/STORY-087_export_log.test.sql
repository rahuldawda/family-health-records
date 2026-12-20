-- STORY-087 / THREAT_MODEL SR-17 (slice 4, PR S4-9, log migration): the owner's "Export everything I can see" writes one `export` entry in the family's activity log, before the export starts.
-- Contract: docs/testing/s4/S4-9.md and this file. The database offers `public.record_export()` (no parameters, returns void, SECURITY DEFINER, empty search_path, EXECUTE for `authenticated` only):
-- it writes one entry for the caller in the caller's own family, and refuses (42501) every caller who is not that family's owner. No parameter names an actor or a family, so nobody can log an export for
-- someone else. `activity_log.action` accepts `export` and still accepts every earlier action. Entries hold ids and the action word only (STORY-070 AC8).
begin;
select plan(22);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
-- call record_export() as the account (or as a role name); returns 'ok' or the SQLSTATE
create function pg_temp.rec(p_who text) returns text language plpgsql as $f$
declare s text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  perform public.record_export();
  reset role; perform set_config('request.jwt.claims', '', true); return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return s; end $f$;
create function pg_temp.n(p_group text default null) returns int language sql as $f$
  select count(*)::int from public.activity_log where action = 'export' and (p_group is null or group_id = pg_temp.id(p_group)) $f$;

create function pg_temp.owner_insert(p_action text) returns text language plpgsql as $f$
declare s text;
begin insert into public.activity_log (group_id, action) values (pg_temp.id('b1'), p_action); return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; return s; end $f$;
create function pg_temp.try_insert_export() returns text language plpgsql as $f$
declare s text;
begin perform pg_temp.act(pg_temp.id('a1')); insert into public.activity_log (group_id, actor_account_id, action) values (pg_temp.id('b1'), pg_temp.id('a2'), 'export'); reset role; return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $f$;

-- ---------- the function itself
select is((select pronargs::int from pg_proc where oid = to_regprocedure('public.record_export()')), 0, 'SR-17 record_export takes no parameter: no actor and no family can be named by the caller');
select is((select prosecdef and exists (select 1 from unnest(proconfig) c where c in ('search_path=""', 'search_path=')) from pg_proc where oid = to_regprocedure('public.record_export()')), true, 'SR-17 it is SECURITY DEFINER with an empty search_path');
select is(coalesce(has_function_privilege('authenticated', to_regprocedure('public.record_export()'), 'execute'), false), true, 'SR-17 a signed-in account may call it');
select is(coalesce(has_function_privilege('anon', to_regprocedure('public.record_export()'), 'execute') or has_function_privilege('public', to_regprocedure('public.record_export()'), 'execute'), true), false, 'SR-17 anon and PUBLIC may not');

-- ---------- the owner logs an export
select is(pg_temp.rec('a1'), 'ok', 'SR-17 the owner records an export');
select is(pg_temp.n('b1'), 1, 'SR-17 one `export` entry in the owner''s family');
select is((select actor_account_id = pg_temp.id('a1') and at = now() from public.activity_log where action = 'export'), true, 'SR-17 its actor is the caller, at the time of the call');
select is((select count(*)::int from public.activity_log where action = 'export' and (profile_id is not null or document_id is not null or target_account_id is not null or invite_id is not null or old_role is not null or new_role is not null)), 0, 'STORY-070 AC8 the entry holds the family, the actor, the time and the action word only');
select is(pg_temp.rec('a1'), 'ok', 'SR-17 a second export is a second call');
select is(pg_temp.n('b1'), 2, 'SR-17 and a second entry (a log of what happened)');

-- ---------- nobody else
select is(pg_temp.rec('a2'), '42501', 'SR-17 the caregiver is refused');
select is(pg_temp.rec('a3'), '42501', 'SR-17 the member is refused');
select is(pg_temp.rec('a4'), '42501', 'SR-17 the viewer is refused');
select is(pg_temp.rec('anon'), '42501', 'SR-17 anon is refused');
select is(pg_temp.n('b1'), 2, 'SR-17 the four refusals wrote nothing');
select is(pg_temp.rec('a5'), 'ok', 'SR-17 control: the other family''s owner logs an export');
select is((select group_id from public.activity_log where action = 'export' and actor_account_id = pg_temp.id('a5')), pg_temp.id('b2'), 'SR-17 in their own family''s log, never in family one''s');
select is(pg_temp.n('b1'), 2, 'SR-17 and family one''s log is unchanged by it');

-- ---------- no way around the function
select is((select pg_temp.try_insert_export()), '42501', 'STORY-070 AC7 an owner cannot insert an `export` entry directly, so cannot log one for another person');

-- ---------- the check constraint: `export` is new, every earlier action stays, anything else is refused
select is((select count(*)::int from unnest(array['upload', 'view', 'edit', 'confirm', 'delete', 'restore', 'purge', 'invite', 'join', 'leave', 'remove', 'role_change', 'handover', 'export']) a
            where pg_temp.owner_insert(a) = 'ok'), 14, 'SR-17 the table accepts the thirteen earlier actions and `export`');
select is(pg_temp.owner_insert('bogus'), '23514', 'SR-17 an action that is not on the list is still refused');
select is(pg_temp.owner_insert('Export'), '23514', 'SR-17 the word is exact: "Export" is refused');

select * from finish();
rollback;
