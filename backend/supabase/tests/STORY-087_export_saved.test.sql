-- STORY-087 AC11: `public.record_export_saved()` writes one `export_saved` entry when the owner's family export was saved. The same rules as record_export() (THREAT_MODEL SR-17): no parameters, the caller in the
-- caller's own family, the owner only (42501), ids and the action word only. The `export` entry of the start is not touched.
begin;
select plan(18);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.saved(p_who text) returns text language plpgsql as $f$
declare s text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  perform public.record_export_saved();
  reset role; perform set_config('request.jwt.claims', '', true); return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return s; end $f$;
create function pg_temp.n(p_action text) returns int language sql as $f$ select count(*)::int from public.activity_log where action = p_action and group_id = pg_temp.id('b1') $f$;
create function pg_temp.accepts(p_action text) returns text language plpgsql as $f$
declare s text;
begin insert into public.activity_log (group_id, action) values (pg_temp.id('b1'), p_action); return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; return s; end $f$;
create function pg_temp.try_insert() returns text language plpgsql as $f$
declare s text;
begin perform pg_temp.act(pg_temp.id('a1')); insert into public.activity_log (group_id, actor_account_id, action) values (pg_temp.id('b1'), pg_temp.id('a1'), 'export_saved'); reset role; return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $f$;

select is((select pronargs::int from pg_proc where oid = to_regprocedure('public.record_export_saved()')), 0, 'STORY-087 AC11 no parameter: no actor and no family can be named by the caller');
select is((select prosecdef and exists (select 1 from unnest(proconfig) c where c in ('search_path=""', 'search_path=')) from pg_proc where oid = to_regprocedure('public.record_export_saved()')), true, 'STORY-087 AC11 SECURITY DEFINER with an empty search_path');
select is(has_function_privilege('authenticated', 'public.record_export_saved()', 'execute'), true, 'STORY-087 AC11 a signed-in account may call it');
select is(has_function_privilege('anon', 'public.record_export_saved()', 'execute') or has_function_privilege('public', 'public.record_export_saved()', 'execute'), false, 'STORY-087 AC11 anon and PUBLIC may not');

select is(pg_temp.saved('a1'), 'ok', 'STORY-087 AC11 the owner records a saved export');
select is(pg_temp.n('export_saved'), 1, 'STORY-087 AC11 one `export_saved` entry in the owner''s family');
select is(pg_temp.n('export'), 0, 'STORY-087 AC11 it is not an `export` entry: the start is logged on its own');
select is((select actor_account_id = pg_temp.id('a1') and at = now() from public.activity_log where action = 'export_saved'), true, 'STORY-087 AC11 the caller, at the time of the call');
select is((select count(*)::int from public.activity_log where action = 'export_saved' and (profile_id is not null or document_id is not null or target_account_id is not null or invite_id is not null or old_role is not null or new_role is not null)), 0, 'STORY-070 AC8 ids of the family and the actor only');

select is(pg_temp.saved('a2'), '42501', 'STORY-087 AC11 the caregiver is refused');
select is(pg_temp.saved('a3'), '42501', 'STORY-087 AC11 the member is refused');
select is(pg_temp.saved('a4'), '42501', 'STORY-087 AC11 the viewer is refused');
select is(pg_temp.saved('anon'), '42501', 'STORY-087 AC11 anon is refused');
select is(pg_temp.saved('a5'), 'ok', 'STORY-087 AC11 control: the other family''s owner records theirs');
select is(pg_temp.n('export_saved'), 1, 'STORY-087 AC11 and family one''s log has the one entry still');
select is(pg_temp.try_insert(), '42501', 'STORY-070 AC7 an owner cannot insert the entry directly');

select is((select count(*)::int from unnest(array['upload', 'view', 'edit', 'confirm', 'delete', 'restore', 'purge', 'invite', 'join', 'leave', 'remove', 'role_change', 'handover', 'consent_withdraw', 'consent_undo', 'emergency_edit', 'export', 'export_saved']) a
            where pg_temp.accepts(a) = 'ok'), 18, 'STORY-087 AC11 the table accepts every earlier action and `export_saved`');
select is(pg_temp.accepts('export_done'), '23514', 'STORY-087 AC11 an action that is not on the list is still refused');

select * from finish();
rollback;
