-- STORY-072 AC2, AC4 (server side) and AC6: the look of the app (accounts.ui_mode) is written only by the account itself, only to 'standard' or 'calm'.
-- Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-1.
--   public.set_my_ui_mode(p_mode text) returns void   -- SECURITY DEFINER, search_path '', EXECUTE for authenticated only
--     sets accounts.ui_mode = p_mode and, on the first call, accounts.ui_mode_chosen_at = now(); acts on auth.uid() and on nothing else
--     errors: 42501 unauthorized (no signed-in account); P0001 invalid_ui_mode (anything but exactly 'standard' or 'calm', including null)
--   accounts.ui_mode_chosen_at timestamptz, null until the person has chosen at setup. ui_mode alone cannot say "not chosen yet": it defaults to 'standard'
--   (STORY-072 AC1: no default is pre-selected, so the setup step is shown while ui_mode_chosen_at is null).
-- Uses the shared fixture (docs/testing/SLICE3_ACCEPTANCE.md section 4). Synthetic people only.
begin;
select plan(29);
-- The local stack is shared with the e2e harness. Its reset installs a test-only trigger (schema e2e, amend-look-harness.mjs) that marks every new account as "chosen";
-- this file needs the real first-time state (null), so it drops that trigger first. Inside this transaction only: the rollback puts it back for the e2e runs.
drop trigger if exists e2e_choose_look on public.accounts;
\ir fixtures/rls_fixture.psql

create function pg_temp.set_mode(p_account uuid, p_mode text) returns text language plpgsql as $$
declare m text;
begin perform pg_temp.act(p_account); perform public.set_my_ui_mode(p_mode); reset role; return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.mode_of(p_account uuid) returns text language sql as $$ select ui_mode from public.accounts where id = p_account $$;
create function pg_temp.others(p_except uuid) returns text language plpgsql as $$
declare r text;
begin select string_agg(id::text || ':' || ui_mode || ':' || coalesce(ui_mode_chosen_at::text, '-'), ',' order by id) into r from public.accounts where id <> p_except; return r; end $$;

select has_column('public', 'accounts', 'ui_mode_chosen_at', 'STORY-072 AC1 accounts.ui_mode_chosen_at exists (null = not chosen yet)');
select col_is_null('public', 'accounts', 'ui_mode_chosen_at', 'STORY-072 AC1 and it is nullable');
select has_function('public', 'set_my_ui_mode', array['text'], 'STORY-072 AC2 public.set_my_ui_mode(text) exists');
select is(has_function_privilege('authenticated', 'public.set_my_ui_mode(text)', 'EXECUTE'), true, 'STORY-072 AC2 a signed-in account can call it');
select is(has_function_privilege('anon', 'public.set_my_ui_mode(text)', 'EXECUTE') or has_function_privilege('public', 'public.set_my_ui_mode(text)', 'EXECUTE'), false, 'STORY-072 AC6 anon and public cannot');
select is((select prosecdef and proconfig = array['search_path=""'] from pg_proc where proname = 'set_my_ui_mode' and pronamespace = 'public'::regnamespace), true, 'STORY-072 AC6 SECURITY DEFINER with an empty search_path');

-- before anyone chose: the fixture accounts have not chosen
select is((select count(*)::int from public.accounts where ui_mode_chosen_at is not null), 0, 'STORY-072 AC1 a new account has not chosen: ui_mode_chosen_at is null for every fixture account');
select is((select count(*)::int from public.accounts where ui_mode = 'standard'), 6, 'STORY-072 AC1 and ui_mode is the Standard scale until then');

-- AC2: the caller's own choice is saved, and only it
create temp table _before as select a.* from public.accounts a where a.id = '00000000-0000-0000-0000-0000000000a3';
select is(pg_temp.set_mode('00000000-0000-0000-0000-0000000000a3', 'calm'), 'no error', 'STORY-072 AC2 M chooses calm');
select is(pg_temp.mode_of('00000000-0000-0000-0000-0000000000a3'), 'calm', 'STORY-072 AC2 it is saved on M''s account');
select isnt((select ui_mode_chosen_at from public.accounts where id = '00000000-0000-0000-0000-0000000000a3'), null, 'STORY-072 AC1 AC2 and M now counts as having chosen');
select is((select count(*)::int from public.accounts a, _before b where a.id = b.id and a.display_name is not distinct from b.display_name and a.created_at is not distinct from b.created_at and a.deletion_requested_at is not distinct from b.deletion_requested_at and a.age_confirmed_at is not distinct from b.age_confirmed_at), 1, 'STORY-072 AC6 no other column of M''s account changed');
select is(pg_temp.others('00000000-0000-0000-0000-0000000000a3'), (select string_agg(id::text || ':standard:-', ',' order by id) from public.accounts where id <> '00000000-0000-0000-0000-0000000000a3'), 'STORY-072 AC6 and no other account changed (the owner cannot force it on others, nor can anyone else)');

-- switching back and forth keeps the first chosen_at and restores the value
create temp table _t1 as select ui_mode_chosen_at as at from public.accounts where id = '00000000-0000-0000-0000-0000000000a3';
select is(pg_temp.set_mode('00000000-0000-0000-0000-0000000000a3', 'standard'), 'no error', 'STORY-072 AC3 M switches back to standard');
select is(pg_temp.mode_of('00000000-0000-0000-0000-0000000000a3'), 'standard', 'STORY-072 AC3 saved');
select is(pg_temp.set_mode('00000000-0000-0000-0000-0000000000a3', 'calm'), 'no error', 'STORY-072 AC3 and to calm again');
select is((select ui_mode_chosen_at from public.accounts where id = '00000000-0000-0000-0000-0000000000a3'), (select at from _t1), 'STORY-072 AC3 switching later does not clear or move the first-chosen time (setup is not asked again)');

-- AC4: the saved value is what any session of that account reads; another member's account row is not readable at all
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
select is((select ui_mode from public.accounts where id = '00000000-0000-0000-0000-0000000000a3'), 'calm', 'STORY-072 AC4 a later session of M reads calm');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a3'), 0, 'STORY-072 AC6 the owner cannot read M''s account row, so there is nothing to force or copy');
reset role;

-- AC6: nothing but the two words
select is(pg_temp.set_mode('00000000-0000-0000-0000-0000000000a4', 'purple'), 'invalid_ui_mode', 'STORY-072 AC6 an unknown mode is refused');
select is(pg_temp.set_mode('00000000-0000-0000-0000-0000000000a4', 'Calm'), 'invalid_ui_mode', 'STORY-072 AC6 the case matters');
select is(pg_temp.set_mode('00000000-0000-0000-0000-0000000000a4', ' calm'), 'invalid_ui_mode', 'STORY-072 AC6 so does a space');
select is(pg_temp.set_mode('00000000-0000-0000-0000-0000000000a4', ''), 'invalid_ui_mode', 'STORY-072 AC6 empty is refused');
select is(pg_temp.set_mode('00000000-0000-0000-0000-0000000000a4', null), 'invalid_ui_mode', 'STORY-072 AC6 null is refused');
select is(pg_temp.set_mode('00000000-0000-0000-0000-0000000000a4', $q$calm'; update public.accounts set ui_mode = 'calm'; --$q$), 'invalid_ui_mode', 'STORY-072 AC6 an injected statement is just an unknown word');
select is((select ui_mode || ':' || coalesce(ui_mode_chosen_at::text, '-') from public.accounts where id = '00000000-0000-0000-0000-0000000000a4'), 'standard:-', 'STORY-072 AC6 and V''s account is untouched after every refusal (still not chosen)');

-- AC6: no route that names another account
select is(has_table_privilege('authenticated', 'public.accounts', 'UPDATE') or has_any_column_privilege('authenticated', 'public.accounts', 'UPDATE') or has_table_privilege('authenticated', 'public.accounts', 'INSERT') or has_table_privilege('authenticated', 'public.accounts', 'DELETE'), false, 'STORY-072 AC6 no client privilege to write accounts directly, so the function is the only path');
select pg_temp.act('00000000-0000-0000-0000-0000000000a4');
select is(pg_temp.state($$update public.accounts set ui_mode = 'calm' where id = '00000000-0000-0000-0000-0000000000a1'$$), '42501', 'STORY-072 AC6 V''s direct update of the owner''s ui_mode is refused (42501)');
reset role;
select is(pg_temp.mode_of('00000000-0000-0000-0000-0000000000a1'), 'standard', 'STORY-072 AC6 and the owner''s ui_mode did not change');

select * from finish();
rollback;
