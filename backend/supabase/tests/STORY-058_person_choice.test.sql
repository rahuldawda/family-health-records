-- STORY-058 (person choice, S5-B4): the stored "Whose reports?" choices on accounts and the two setters (migration 20261222030500).
-- Contract: docs/security/S5-B4-plan.md section 3 and docs/testing/s5/S5-B4.md PC-14. Uses the shared fixture. Synthetic people only.
begin;
select plan(50);
\ir fixtures/rls_fixture.psql
create function pg_temp.try(p_account uuid, p_sql text) returns text language plpgsql as $f$
declare m text;
begin perform pg_temp.act(p_account); execute p_sql; reset role; return 'ok';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $f$;
create function pg_temp.pick(p_account uuid, p_profile uuid) returns text language sql as $f$
  select pg_temp.try(p_account, format('select public.set_my_person_choice(%L)', p_profile)) $f$;
create function pg_temp.stored(p_account uuid) returns text language sql as $f$
  select coalesce(person_choice_profile_id::text, '-') || '|' || coalesce(reports_choice_profile_id::text, '-') || '|' || reports_choice_everyone::text
    from public.accounts where id = p_account $f$;

select has_function('public', 'set_my_person_choice', array['uuid'], 'STORY-058 person choice: set_my_person_choice(uuid) exists');
select has_function('public', 'set_my_reports_everyone', array['boolean'], 'STORY-058 person choice: set_my_reports_everyone(boolean) exists');
select is(has_function_privilege('anon', 'public.set_my_person_choice(uuid)', 'EXECUTE') or has_function_privilege('public', 'public.set_my_person_choice(uuid)', 'EXECUTE')
       or has_function_privilege('anon', 'public.set_my_reports_everyone(boolean)', 'EXECUTE') or has_function_privilege('public', 'public.set_my_reports_everyone(boolean)', 'EXECUTE')
       or has_function_privilege('authenticated', 'app.can_choose_profile(uuid)', 'EXECUTE'), false, 'STORY-058 person choice: anon and public cannot execute either setter, and no client runs the helper');
select is((select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname in ('set_my_person_choice', 'set_my_reports_everyone') and prosecdef and proconfig = array['search_path=""']), 2, 'STORY-058 person choice: both setters are SECURITY DEFINER with an empty search_path');
select is((select pg_get_function_arguments('public.set_my_person_choice(uuid)'::regprocedure)), 'p_profile uuid', 'STORY-058 person choice: no account-id parameter (acts on auth.uid() only)');

select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1'), 'ok', 'STORY-058 person choice: O sets the own person (allowed)');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a1'), '00000000-0000-0000-0000-0000000000c1' || '|' || '00000000-0000-0000-0000-0000000000c1' || '|false', 'STORY-058 person choice: O one pick stores both choices');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c2'), 'ok', 'STORY-058 person choice: C sets the own person (allowed)');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a2'), '00000000-0000-0000-0000-0000000000c2' || '|' || '00000000-0000-0000-0000-0000000000c2' || '|false', 'STORY-058 person choice: C one pick stores both choices');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c3'), 'ok', 'STORY-058 person choice: M sets the own person (allowed)');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a3'), '00000000-0000-0000-0000-0000000000c3' || '|' || '00000000-0000-0000-0000-0000000000c3' || '|false', 'STORY-058 person choice: M one pick stores both choices');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c4'), 'ok', 'STORY-058 person choice: V sets the own person (allowed)');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a4'), '00000000-0000-0000-0000-0000000000c4' || '|' || '00000000-0000-0000-0000-0000000000c4' || '|false', 'STORY-058 person choice: V one pick stores both choices');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c5'), 'not_found', 'STORY-058 person choice: O cannot choose P_O2 of another family');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', gen_random_uuid()), 'not_found', 'STORY-058 person choice: O cannot choose a random uuid (same message)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c5'), 'not_found', 'STORY-058 person choice: C cannot choose P_O2 of another family');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a2', gen_random_uuid()), 'not_found', 'STORY-058 person choice: C cannot choose a random uuid (same message)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c5'), 'not_found', 'STORY-058 person choice: M cannot choose P_O2 of another family');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a3', gen_random_uuid()), 'not_found', 'STORY-058 person choice: M cannot choose a random uuid (same message)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c5'), 'not_found', 'STORY-058 person choice: V cannot choose P_O2 of another family');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a4', gen_random_uuid()), 'not_found', 'STORY-058 person choice: V cannot choose a random uuid (same message)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c8'), 'not_found', 'STORY-058 person choice: M cannot choose P_Y (not visible to M)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c9'), 'not_found', 'STORY-058 person choice: M cannot choose P_K (not visible to M)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c8'), 'not_found', 'STORY-058 person choice: V cannot choose P_Y (not visible to V)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c9'), 'not_found', 'STORY-058 person choice: V cannot choose P_K (not visible to V)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c8'), 'not_found', 'STORY-058 person choice: O cannot choose P_Y (visible, consent not live)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c9'), 'not_found', 'STORY-058 person choice: O cannot choose P_K (visible, consent not live)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c8'), 'not_found', 'STORY-058 person choice: C cannot choose P_Y (visible, consent not live)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c9'), 'not_found', 'STORY-058 person choice: C cannot choose P_K (visible, consent not live)');
select is((select string_agg(pg_temp.stored(id), ',' order by id) from public.accounts where id in (select account_id from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b1')), (select string_agg(p || '|' || p || '|false', ',' order by a) from (values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000a1'),('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000a2'),('00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000a3'),('00000000-0000-0000-0000-0000000000c4','00000000-0000-0000-0000-0000000000a4')) v (p, a)), 'STORY-058 person choice: every refusal left the stored values unchanged');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ca'), 'ok', 'STORY-058 person choice: M may choose the approved child P_K2 (visible, parental consent live)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7'), 'ok', 'STORY-058 person choice: O may choose the managed adult P_X');
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a4', 'select public.set_my_reports_everyone(true)'), 'ok', 'STORY-058 person choice: V picks Everyone for Reports');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a4'), '00000000-0000-0000-0000-0000000000c4' || '|-|true', 'STORY-058 person choice: Everyone is its own state, clears the Reports person and leaves the other choice');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c2'), 'ok', 'STORY-058 person choice: a later single pick turns Everyone off');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a4'), '00000000-0000-0000-0000-0000000000c2' || '|' || '00000000-0000-0000-0000-0000000000c2' || '|false', 'STORY-058 person choice: and sets both choices');
select is(pg_temp.err($q$update public.accounts set reports_choice_everyone = true, reports_choice_profile_id = '00000000-0000-0000-0000-0000000000c2' where id = '00000000-0000-0000-0000-0000000000a4'$q$), 'new row for relation "accounts" violates check constraint "accounts_reports_choice_one_of"', 'STORY-058 person choice: a person and Everyone at once is refused by the table');
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a4', 'select public.set_my_reports_everyone(null)'), 'invalid_choice', 'STORY-058 person choice: null is not a Reports answer');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a4', null), 'ok', 'STORY-058 person choice: null clears');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a4'), '-|-|false', 'STORY-058 person choice: every choice is empty after null');
select pg_temp.act('00000000-0000-0000-0000-0000000000a6');
select is(pg_temp.state($$select public.set_my_person_choice(null)$$), null, 'STORY-058 person choice: a member of the other family may clear her own');
reset role;
set local role anon;
select is(pg_temp.state($$select public.set_my_person_choice(null)$$), '42501', 'STORY-058 person choice: anon gets 42501');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a4');
select is(pg_temp.state($$update public.accounts set person_choice_profile_id = null where id = '00000000-0000-0000-0000-0000000000a1'$$), '42501', 'STORY-058 person choice: a direct update of accounts by a client gives 42501');
reset role;
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a1'), '00000000-0000-0000-0000-0000000000c7' || '|' || '00000000-0000-0000-0000-0000000000c7' || '|false', 'STORY-058 person choice: and the other account is unchanged');
select is(pg_temp.err($q$delete from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'$q$), null, 'STORY-058 person choice: deleting a profile that is somebody''s choice succeeds (no foreign key)');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a1'), '00000000-0000-0000-0000-0000000000c7' || '|' || '00000000-0000-0000-0000-0000000000c7' || '|false', 'STORY-058 person choice: the stale id stays, harmless');
select is(pg_temp.err($q$delete from public.accounts where id = '00000000-0000-0000-0000-0000000000a3'$q$), null, 'STORY-058 person choice: deleting an account succeeds');
select is((select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a3'), 0, 'STORY-058 person choice: and the row, with its choice, is gone');
select is((select count(*)::int from public.activity_log), 0, 'STORY-058 person choice: no activity_log entry was written');
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a2', $$select public.set_my_ui_mode('calm')$$), 'ok', 'STORY-058 person choice: the ui_mode setter still works');
select * from finish();
rollback;