-- STORY-058 (person choice, S5-B4, finding M1): public.clear_my_unavailable_choices() drops a stored person that can no longer be chosen.
begin;
select plan(15);
\ir fixtures/rls_fixture.psql
create function pg_temp.try(p_account uuid, p_sql text) returns text language plpgsql as $f$
declare m text;
begin perform pg_temp.act(p_account); execute p_sql; reset role; return 'ok';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $f$;
create function pg_temp.stored(p_account uuid) returns text language sql as $f$
  select coalesce(person_choice_profile_id::text, '-') || '|' || coalesce(reports_choice_profile_id::text, '-') || '|' || reports_choice_everyone::text
    from public.accounts where id = p_account $f$;

select is(has_function_privilege('anon', 'public.clear_my_unavailable_choices()', 'EXECUTE') or has_function_privilege('public', 'public.clear_my_unavailable_choices()', 'EXECUTE'), false, 'STORY-058 person choice clear: anon and public have no EXECUTE');
select is(has_function_privilege('authenticated', 'public.clear_my_unavailable_choices()', 'EXECUTE'), true, 'STORY-058 person choice clear: a signed-in account may call it');
select is((select prosecdef and proconfig = array['search_path=""'] from pg_proc where proname = 'clear_my_unavailable_choices' and pronamespace = 'public'::regnamespace), true, 'STORY-058 person choice clear: SECURITY DEFINER with an empty search_path');

-- O stores P_X (a2 stores the same); then P_X's consent is withdrawn
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a1', $$select public.set_my_person_choice('00000000-0000-0000-0000-0000000000c7')$$), 'ok', 'STORY-058 person choice clear: setup call');
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a2', $$select public.set_my_person_choice('00000000-0000-0000-0000-0000000000c7')$$), 'ok', 'STORY-058 person choice clear: setup call');
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a3', $$select public.set_my_person_choice('00000000-0000-0000-0000-0000000000c3')$$), 'ok', 'STORY-058 person choice clear: setup call');
update public.consent_records set withdrawn_at = now() where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and kind = 'managed_adult';

select is(pg_temp.try('00000000-0000-0000-0000-0000000000a3', 'select public.clear_my_unavailable_choices()'), 'ok', 'STORY-058 person choice clear: M calls it');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a3'), '00000000-0000-0000-0000-0000000000c3|00000000-0000-0000-0000-0000000000c3|false', 'STORY-058 person choice clear: a valid id is kept');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a1'), '00000000-0000-0000-0000-0000000000c7|00000000-0000-0000-0000-0000000000c7|false', 'STORY-058 person choice clear: and M''s call touched no other account');
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a1', 'select public.clear_my_unavailable_choices()'), 'ok', 'STORY-058 person choice clear: O calls it with a withdrawn person stored');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a1'), '-|-|false', 'STORY-058 person choice clear: both stale ids are cleared');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a2'), '00000000-0000-0000-0000-0000000000c7|00000000-0000-0000-0000-0000000000c7|false', 'STORY-058 person choice clear: and C''s row, not yet cleared by C, is untouched');

-- Everyone is kept and the other choice is left alone
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a2', $$select public.set_my_reports_everyone(true)$$), 'ok', 'STORY-058 person choice clear: setup call');
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a2', 'select public.clear_my_unavailable_choices()'), 'ok', 'STORY-058 person choice clear: setup call');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a2'), '-|-|true', 'STORY-058 person choice clear: Everyone is kept, the stale person is cleared');

select * from finish();
rollback;
