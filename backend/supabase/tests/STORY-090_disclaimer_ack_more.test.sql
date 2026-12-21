-- STORY-090 (disclaimer acknowledgement, S5-B5), cases added by the qa-lead beyond the backend's STORY-090_disclaimer_ack.test.sql, from docs/testing/s5/S5-B5.md and docs/security/S5-B5-plan.md (fce8c85).
-- Adds: the function takes the version only (no client time), granted_at is the server time, every role and an account with no family may record, one row per account and version, nothing in the
-- activity log, who can read the row, it is not consent, a withdrawal leaves it alone, and the wording-change flow. Uses the shared fixture. Synthetic people only.
-- Accounts: a1 O, a2 C, a3 M, a4 V (group one), a5 O2 (group two). Written against `public.record_my_disclaimer_ack(p_text_version text) returns boolean` (security note 2.3).
begin;
select plan(29);
\ir fixtures/rls_fixture.psql
insert into public.consent_text_versions (kind, text_version, published_at) values
  ('disclaimer', 'disclaimer-aaaaaaa1', now() - interval '3 seconds'),
  ('disclaimer', 'disclaimer-bbbbbbb2', now() - interval '2 seconds'),
  ('disclaimer', 'disclaimer-ddddddd4', now() + interval '1 day');
create function pg_temp.ack(p_account uuid, p_version text) returns text language plpgsql as $f$
declare m text; r boolean;
begin perform pg_temp.act(p_account); select public.record_my_disclaimer_ack(p_version) into r; reset role; return r::text;
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $f$;
create function pg_temp.try_withdraw(p_account uuid) returns text language plpgsql as $f$
declare m text;
begin perform pg_temp.act(p_account); perform public.withdraw_my_consent(); reset role; return 'ok';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $f$;
create function pg_temp.rows(p_account uuid) returns int language sql as $f$
  select count(*)::int from public.consent_records where account_id = p_account and kind = 'disclaimer' $f$;

-- the function
select is(pg_get_function_arguments('public.record_my_disclaimer_ack(text)'::regprocedure), 'p_text_version text', 'STORY-090 the acknowledgement function takes the version and nothing else: no client time, no account');
select is(has_function_privilege('authenticated', 'public.record_my_disclaimer_ack(text)', 'EXECUTE') and not has_function_privilege('anon', 'public.record_my_disclaimer_ack(text)', 'EXECUTE') and not has_function_privilege('public', 'public.record_my_disclaimer_ack(text)', 'EXECUTE'), true, 'STORY-090 signed-in clients may run it; anon and public may not');

-- every role records the current version (the newest published that is not in the future)
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a1', 'disclaimer-bbbbbbb2'), 'true', 'STORY-090 the owner records the current version');
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a2', 'disclaimer-bbbbbbb2'), 'true', 'STORY-090 the caregiver records it');
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a3', 'disclaimer-bbbbbbb2'), 'true', 'STORY-090 the member records it');
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a4', 'disclaimer-bbbbbbb2'), 'true', 'STORY-090 the viewer records it');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'nofamily@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a7', 'No Family');
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a7', 'disclaimer-bbbbbbb2'), 'true', 'STORY-090 an account with no family records it too (the join sequence calls it right after the join, before any membership is needed)');

-- the row
select is((select count(*)::int from public.consent_records where kind = 'disclaimer' and capacity = 'self' and method = 'button' and text_version = 'disclaimer-bbbbbbb2' and withdrawn_at is null and subject_profile_id is null), 5, 'STORY-090 five rows: kind disclaimer, capacity self, method button, the version, live, about no profile');
select is((select count(*)::int from public.consent_records where kind = 'disclaimer' and granted_at = now()), 5, 'STORY-090 granted_at is the server time of the call, not a time the client chose');
select is((select count(*)::int from public.consent_records c where kind = 'disclaimer' and account_id in (select id from public.accounts)), 5, 'STORY-090 each row belongs to the account that called');
select is(pg_temp.rows('00000000-0000-0000-0000-0000000000a1') + pg_temp.rows('00000000-0000-0000-0000-0000000000a2') + pg_temp.rows('00000000-0000-0000-0000-0000000000a3') + pg_temp.rows('00000000-0000-0000-0000-0000000000a4') + pg_temp.rows('00000000-0000-0000-0000-0000000000a7'), 5, 'STORY-090 one row for each of the five accounts, none for anyone else');

-- a repeat is ignored
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a1', 'disclaimer-bbbbbbb2'), 'false', 'STORY-090 the same version again answers false');
select is(pg_temp.rows('00000000-0000-0000-0000-0000000000a1'), 1, 'STORY-090 and adds no row');
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a1', 'disclaimer-bbbbbbb2') || pg_temp.ack('00000000-0000-0000-0000-0000000000a1', 'disclaimer-bbbbbbb2'), 'falsefalse', 'STORY-090 as often as it is called');

-- refusals: one fixed code, nothing written, nothing echoed
select is((select string_agg(distinct pg_temp.ack('00000000-0000-0000-0000-0000000000a2', v), ',') from (values ('disclaimer-aaaaaaa1'), ('disclaimer-ddddddd4'), ('disclaimer-eeeeeee5'), ('privacy-bdd19ab8'), (''), ('CANARY-VERSION-1234')) t (v)), 'disclaimer_version', 'STORY-090 an older version, a future one, an unknown one, another kind''s, an empty one and a canary string all raise the one code and nothing else');
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a2', null), 'disclaimer_version', 'STORY-090 null raises the same code');
select is(pg_temp.rows('00000000-0000-0000-0000-0000000000a2'), 1, 'STORY-090 the refusals wrote nothing');

-- not in the family log, not consent
select is((select count(*)::int from public.activity_log), 0, 'STORY-090 recording the acknowledgement writes no activity entry');
select is(app.subject_has_consent('00000000-0000-0000-0000-0000000000a7'), false, 'STORY-090 an account whose only record is the disclaimer does not have consent');
select is(pg_temp.try_withdraw('00000000-0000-0000-0000-0000000000a3'), 'ok', 'STORY-090 the member withdraws her consent');
select is((select withdrawn_at is null from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a3' and kind = 'disclaimer'), true, 'STORY-090 and her disclaimer record is untouched');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a3' and kind in ('privacy_notice', 'family_visibility') and withdrawn_at is not null), 2, 'STORY-090 while her two consent records are withdrawn');

-- who can read it
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'disclaimer'), 1, 'STORY-090 the owner sees the caregiver''s record (no health data; by design, stated in the PR)');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a4');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'disclaimer'), 0, 'STORY-090 the viewer does not see another member''s record');
select is(pg_temp.state($$insert into public.consent_records (account_id, kind, capacity, text_version, method) values ('00000000-0000-0000-0000-0000000000a4', 'disclaimer', 'self', 'disclaimer-bbbbbbb2', 'button')$$), '42501', 'STORY-090 no client can write the record directly');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a5');
select is((select count(*)::int from public.consent_records where kind = 'disclaimer' and account_id <> '00000000-0000-0000-0000-0000000000a5'), 0, 'STORY-090 another family sees none of these records');
reset role;

-- a new wording
insert into public.consent_text_versions (kind, text_version, published_at) values ('disclaimer', 'disclaimer-ccccccc3', now());
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a1', 'disclaimer-bbbbbbb2'), 'disclaimer_version', 'STORY-090 once a newer wording is published the old version is refused');
select is(pg_temp.ack('00000000-0000-0000-0000-0000000000a1', 'disclaimer-ccccccc3'), 'true', 'STORY-090 and the new one is recorded');
select is(pg_temp.rows('00000000-0000-0000-0000-0000000000a1'), 2, 'STORY-090 as a second row; the first stays');
select * from finish();
