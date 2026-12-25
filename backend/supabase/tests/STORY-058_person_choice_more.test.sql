-- STORY-058 (person choice, S5-B4), cases added by the qa-lead after reviewing backend's STORY-058_person_choice.test.sql against docs/testing/s5/S5-B4.md PC-14.
-- A new file because the first is protected. Adds: one identical refusal for every kind of refused id, SQLSTATE, a consent that comes back, a withdrawn one again, the stored id staying harmless,
-- only the three choice columns written, only the caller's own row written, Everyone off, all four roles may pick Everyone, an account with no family, no id in an error, EXECUTE for clients, anon.
-- Uses the shared fixture. Synthetic people only. Accounts: a1 O, a2 C, a3 M, a4 V; profiles: c1 P_O, c5 P_O2 (other family), c7 P_X, c8 P_Y (consent withdrawn), c9 P_K (waiting).
begin;
select plan(23);
\ir fixtures/rls_fixture.psql
create function pg_temp.try(p_account uuid, p_sql text) returns text language plpgsql as $f$
declare m text;
begin perform pg_temp.act(p_account); execute p_sql; reset role; return 'ok';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $f$;
create function pg_temp.trystate(p_account uuid, p_sql text) returns text language plpgsql as $f$
declare s text;
begin perform pg_temp.act(p_account); execute p_sql; reset role; return 'ok';
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return s; end $f$;
create function pg_temp.pick(p_account uuid, p_profile uuid) returns text language sql as $f$
  select pg_temp.try(p_account, format('select public.set_my_person_choice(%L)', p_profile)) $f$;
create function pg_temp.stored(p_account uuid) returns text language sql as $f$
  select coalesce(person_choice_profile_id::text, '-') || '|' || coalesce(reports_choice_profile_id::text, '-') || '|' || reports_choice_everyone::text
    from public.accounts where id = p_account $f$;

-- 1 to 3: one answer for every refused id, and its SQLSTATE
select is((select count(distinct r)::int from (values
    (pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c5')),
    (pg_temp.pick('00000000-0000-0000-0000-0000000000a1', gen_random_uuid())),
    (pg_temp.pick('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c8')),
    (pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c8')),
    (pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c9'))) t (r)), 1,
  'STORY-058 person choice: another family, a random id, a hidden person and a person without live consent all give the very same answer');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', gen_random_uuid()), 'not_found', 'STORY-058 person choice: that one answer is exactly the fixed code not_found');
select is(pg_temp.trystate('00000000-0000-0000-0000-0000000000a1', format('select public.set_my_person_choice(%L)', gen_random_uuid())), 'P0001', 'STORY-058 person choice: a refused pick is SQLSTATE P0001');

-- 4 to 7: consent comes back, goes again; a stored id stays harmless
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c8', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral', '2026-12-10 10:00:00+00');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c8'), 'ok', 'STORY-058 person choice: with a live consent restored the owner may choose P_Y (cell 16)');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c8'), 'ok', 'STORY-058 person choice: and so may a member, who sees P_Y again');
update public.consent_records set withdrawn_at = '2026-12-11 10:00:00+00' where subject_profile_id = '00000000-0000-0000-0000-0000000000c8' and withdrawn_at is null;
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c8'), 'not_found', 'STORY-058 person choice: withdrawn again, a new pick is refused');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a1'), '00000000-0000-0000-0000-0000000000c8|00000000-0000-0000-0000-0000000000c8|false', 'STORY-058 person choice: the id stored earlier stays (the app drops it on load; the server does not rewrite it)');

-- 8 to 9: only the caller's own row, only the three columns
do $f$ begin perform pg_temp.pick('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c2'); end $f$;
create temp table before_rows on commit drop as select id, to_jsonb(a) - 'person_choice_profile_id' - 'reports_choice_profile_id' - 'reports_choice_everyone' as rest, pg_temp.stored(id) as s from public.accounts a;
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7'), 'ok', 'STORY-058 person choice: O picks P_X');
select is((select count(*)::int from public.accounts a join before_rows b using (id) where a.id <> '00000000-0000-0000-0000-0000000000a1' and pg_temp.stored(a.id) <> b.s), 0, 'STORY-058 person choice: no other account''s choices changed');
select is((select count(*)::int from public.accounts a join before_rows b using (id) where (to_jsonb(a) - 'person_choice_profile_id' - 'reports_choice_profile_id' - 'reports_choice_everyone') <> b.rest), 0, 'STORY-058 person choice: no column other than the three choice columns changed on any account');

-- 10: clients may run the setters
select is(has_function_privilege('authenticated', 'public.set_my_person_choice(uuid)', 'EXECUTE') and has_function_privilege('authenticated', 'public.set_my_reports_everyone(boolean)', 'EXECUTE'), true, 'STORY-058 person choice: signed-in clients may run both setters');

-- 11 to 13: Everyone
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a1', 'select public.set_my_reports_everyone(true)'), 'ok', 'STORY-058 person choice: O picks Everyone');
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a1', 'select public.set_my_reports_everyone(false)'), 'ok', 'STORY-058 person choice: O turns Everyone off');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a1'), '00000000-0000-0000-0000-0000000000c7|-|false', 'STORY-058 person choice: Everyone off clears the Reports choice and leaves the other person as it was');
select is((select string_agg(pg_temp.try(a, 'select public.set_my_reports_everyone(true)'), ',') from (values ('00000000-0000-0000-0000-0000000000a1'::uuid), ('00000000-0000-0000-0000-0000000000a2'), ('00000000-0000-0000-0000-0000000000a3'), ('00000000-0000-0000-0000-0000000000a4')) t (a)), 'ok,ok,ok,ok', 'STORY-058 person choice: every role, the viewer too, may pick Everyone (it is a preference, not a record)');

-- 14 to 16: an account with no family
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'nofamily@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a7', 'No Family');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000c1'), 'not_found', 'STORY-058 person choice: an account with no family cannot choose anyone');
select is(pg_temp.try('00000000-0000-0000-0000-0000000000a7', 'select public.set_my_reports_everyone(true)'), 'not_found', 'STORY-058 person choice: and has no family to be Everyone of');
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a7', null), 'ok', 'STORY-058 person choice: but may clear its own choice');

-- 17: no id in an error
select is((select count(*)::int from (select gen_random_uuid() u) x where pg_temp.pick('00000000-0000-0000-0000-0000000000a1', u) like '%' || u::text || '%'), 0, 'STORY-058 person choice: the refusal never repeats the id it was given');

-- 18: anon
set local role anon;
select is(pg_temp.state($$select public.set_my_reports_everyone(true)$$), '42501', 'STORY-058 person choice: anon cannot pick Everyone');
reset role;

-- 19 to 20: the same pick twice, and a viewer's pick of a person who is choosable
select is(pg_temp.pick('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c7') || pg_temp.pick('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c7'), 'okok', 'STORY-058 person choice: picking the same person twice is fine');
select is(pg_temp.stored('00000000-0000-0000-0000-0000000000a4'), '00000000-0000-0000-0000-0000000000c7|00000000-0000-0000-0000-0000000000c7|false', 'STORY-058 person choice: and stores it once');

-- 21: no log
select is((select count(*)::int from public.activity_log), 0, 'STORY-058 person choice: none of this wrote an activity_log entry');
select * from finish();
