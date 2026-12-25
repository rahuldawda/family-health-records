-- STORY-101 AC1-AC8, AC10, AC11 and AC14 (database level): the owner, a caregiver or the recorder withdraws a managed adult's or a child's consent; the profile is hidden at
-- once; an open handover invite stops working; the owner or the profile's creator can undo it within 7 days by recording the consent again; the entries hold ids only.
-- Contract: docs/testing/SLICE4_ACCEPTANCE.md section S4-4 (names agree with the backend draft: ADR-003 addendum "slice 4 consent withdrawal").
--   public.withdraw_managed_consent(p_actor uuid, p_profile_id uuid, p_now timestamptz default now()) returns jsonb          -- service_role only
--     {undo_until: t + 7 days, delete_by: t + 23 days, backups_gone_by: t + 30 days}, t = the withdrawal time; a repeat call changes nothing and answers the first t's dates
--   public.undo_managed_consent_withdrawal(p_actor uuid, p_profile_id uuid, p_method text, p_attested boolean, p_text_version text, p_now timestamptz default now()) returns void   -- service_role only
--   Errors (P0001, the message is the code): not_found (other family, unknown id), forbidden, invalid_target (has a login, no managed consent, a child still waiting),
--   not_withdrawn, undo_expired (from t + 7 days on), consent_missing (method or attestation wrong for the kind).
--   activity_log gets the id column consent_record_id and the action words consent_withdraw and consent_undo. The documents part (AC7) is STORY-101_withdrawn_documents.test.sql.
-- Fixture: STORY-058 plus, created here only, a second caregiver C2 (a7, profile cb) who recorded nothing.
begin;
select plan(100);
\ir fixtures/rls_fixture.psql

-- C2: a second caregiver in G1 who recorded no consent
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'c2@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a7', 'Cara Second');
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a7', 'Cara Second', '1983-01-09');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'caregiver', '00000000-0000-0000-0000-0000000000cb');
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at)
  select '00000000-0000-0000-0000-0000000000a7', k.kind, 'self', k.tv, 'button', '2026-12-01 09:00:00+00' from (values ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b')) k (kind, tv);
do $f$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'age_confirmed_at') then
    update public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00' where id = '00000000-0000-0000-0000-0000000000a7';
  end if;
end $f$;

-- ids: accounts O a1, C a2, M a3, V a4, O2 a5, M2 a6, C2 a7; profiles P_M c3, P_X c7, P_Y c8, P_K c9, P_K2 ca
create function pg_temp.wd(p_actor uuid, p_profile uuid, p_now timestamptz default '2026-12-20 10:00:00+00') returns text language plpgsql as $$
declare r jsonb; m text;
begin set local role service_role; r := public.withdraw_managed_consent(p_actor, p_profile, p_now); reset role; return r::text;
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.undo(p_actor uuid, p_profile uuid, p_method text, p_att boolean, p_now timestamptz) returns text language plpgsql as $$
declare m text;
begin set local role service_role; perform public.undo_managed_consent_withdrawal(p_actor, p_profile, p_method, p_att, case when p_profile::text like '%c9' or p_profile::text like '%ca' then 'parental-a8bb4b97' else 'managed-7fd51e33' end, p_now); reset role; return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.sees(p_account uuid, p_profile uuid) returns text language plpgsql as $$
declare r int; begin perform pg_temp.act(p_account); select count(*)::int into r from public.profiles where id = p_profile; reset role; return r::text; end $$;
-- every column of the consent records of a profile, as one string (to prove "no other column changes")
create function pg_temp.records(p_profile uuid) returns text language sql as $$
  select coalesce(string_agg(format('%s|%s|%s|%s|%s|%s|%s|%s|%s', id, account_id, kind, capacity, text_version, method, evidence_document_id, granted_at, coalesce(withdrawn_at::text, '-')), ';' order by granted_at, id), 'none')
    from public.consent_records where subject_profile_id = p_profile $$;
create function pg_temp.live(p_profile uuid) returns int language sql as $$ select count(*)::int from public.consent_records where subject_profile_id = p_profile and withdrawn_at is null $$;
-- put a profile back to its fixture state after a withdrawal: records live again, entries and the extra rows gone
create function pg_temp.reset_profile(p_profile uuid) returns void language plpgsql as $$
begin
  delete from public.consent_records where subject_profile_id = p_profile and granted_at > '2026-12-01 10:00:00+00';
  update public.consent_records set withdrawn_at = null where subject_profile_id = p_profile and granted_at = '2026-12-01 10:00:00+00';
  delete from public.activity_log;
end $$;

select has_function('public', 'withdraw_managed_consent', array['uuid', 'uuid', 'timestamp with time zone'], 'STORY-101 public.withdraw_managed_consent exists');
select has_function('public', 'undo_managed_consent_withdrawal', array['uuid', 'uuid', 'text', 'boolean', 'text', 'timestamp with time zone'], 'STORY-101 public.undo_managed_consent_withdrawal exists');
select is(has_function_privilege('anon', 'public.withdraw_managed_consent(uuid,uuid,timestamptz)', 'EXECUTE') or has_function_privilege('authenticated', 'public.withdraw_managed_consent(uuid,uuid,timestamptz)', 'EXECUTE')
       or has_function_privilege('anon', 'public.undo_managed_consent_withdrawal(uuid,uuid,text,boolean,text,timestamptz)', 'EXECUTE') or has_function_privilege('authenticated', 'public.undo_managed_consent_withdrawal(uuid,uuid,text,boolean,text,timestamptz)', 'EXECUTE'), false, 'STORY-101 no client can execute either function directly (the Edge Function passes the verified account)');
select is(has_function_privilege('service_role', 'public.withdraw_managed_consent(uuid,uuid,timestamptz)', 'EXECUTE') and has_function_privilege('service_role', 'public.undo_managed_consent_withdrawal(uuid,uuid,text,boolean,text,timestamptz)', 'EXECUTE'), true, 'STORY-101 service_role can execute both');
select is((select bool_and(prosecdef and proconfig = array['search_path=""']) from pg_proc where proname in ('withdraw_managed_consent', 'undo_managed_consent_withdrawal') and pronamespace = 'public'::regnamespace), true, 'STORY-101 both are SECURITY DEFINER with an empty search_path');
select has_column('public', 'activity_log', 'consent_record_id', 'STORY-101 AC14 activity_log.consent_record_id exists');

-- ---------- AC1 O, C and C2 withdraw a managed adult's consent: the record gets withdrawn_at = t and nothing else changes; the answer carries the three dates
create temp table _x as select pg_temp.records('00000000-0000-0000-0000-0000000000c7') as before, (select id from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7') as rid;
select is(pg_temp.live('00000000-0000-0000-0000-0000000000c7'), 1, 'STORY-101 AC1 P_X has one live managed_adult record to start with');
create temp table _r1 as select pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7')::jsonb as r;
select is((select r from _r1) ?& array['undo_until', 'delete_by', 'backups_gone_by'] and (select count(*)::int from jsonb_object_keys((select r from _r1))) = 3, true, 'STORY-101 AC1 AC9 the owner''s withdrawal answers exactly three dates');
select is(((select r from _r1)->>'undo_until')::timestamptz, '2026-12-27 10:00:00+00'::timestamptz, 'STORY-101 AC9 undo until t + 7 days (the server computes it)');
select is(((select r from _r1)->>'delete_by')::timestamptz, '2027-01-12 10:00:00+00'::timestamptz, 'STORY-101 AC9 deleted by t + 23 days');
select is(((select r from _r1)->>'backups_gone_by')::timestamptz, '2027-01-19 10:00:00+00'::timestamptz, 'STORY-101 AC9 backups gone by t + 30 days');
select is(pg_temp.records('00000000-0000-0000-0000-0000000000c7'), replace((select before from _x), '|-', '|2026-12-20 10:00:00+00'), 'STORY-101 AC1 the record has withdrawn_at = t and every other column is as it was');
select is(pg_temp.live('00000000-0000-0000-0000-0000000000c7'), 0, 'STORY-101 AC1 and no live record is left');
-- a second call changes nothing and repeats the first dates, even later, even from another allowed person
create temp table _r2 as select pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7', '2026-12-22 08:00:00+00')::jsonb as r;
select is((select r from _r2), (select r from _r1), 'STORY-101 AC1 a second call (the caregiver, two days later) changes nothing and answers the first dates');
select is(pg_temp.records('00000000-0000-0000-0000-0000000000c7'), replace((select before from _x), '|-', '|2026-12-20 10:00:00+00'), 'STORY-101 AC1 withdrawn_at is still the first time');
select is((select count(*)::int from public.activity_log where action = 'consent_withdraw'), 1, 'STORY-101 AC14 and the repeat wrote no second entry');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000c7');

select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7') ~ 'undo_until', true, 'STORY-101 AC1 the caregiver C (who recorded it) withdraws P_X');
select is(pg_temp.live('00000000-0000-0000-0000-0000000000c7'), 0, 'STORY-101 AC1 C: withdrawn');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000c7');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000c7') ~ 'undo_until', true, 'STORY-101 AC1 the second caregiver C2 (who recorded nothing) withdraws P_X');
select is(pg_temp.live('00000000-0000-0000-0000-0000000000c7'), 0, 'STORY-101 AC1 C2: withdrawn');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000c7');

-- ---------- AC2 a child (P_K2, approved, parental consent): O, C, C2
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca') ~ 'undo_until', true, 'STORY-101 AC2 the owner withdraws P_K2''s parental consent');
select is(pg_temp.live('00000000-0000-0000-0000-0000000000ca'), 0, 'STORY-101 AC2 O: withdrawn, no live record');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000ca');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000ca') ~ 'undo_until', true, 'STORY-101 AC2 the caregiver C withdraws it');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000ca');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000ca') ~ 'undo_until', true, 'STORY-101 AC2 the second caregiver C2 withdraws it');
select is((select kind || ':' || count(*)::text from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000ca' and withdrawn_at is not null group by kind), 'parental:1', 'STORY-101 AC2 exactly the one parental record is withdrawn');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000ca');

-- ---------- AC3 the recorder, now only a member, may still withdraw
update public.memberships set role = 'member' where account_id = '00000000-0000-0000-0000-0000000000a2';
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7') ~ 'undo_until', true, 'STORY-101 AC3 C, made a member, still withdraws what C recorded');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000c7');
update public.memberships set role = 'caregiver' where account_id = '00000000-0000-0000-0000-0000000000a2';

-- ---------- AC4 a member or viewer who did not record it, and another family
create temp table _n4 as select pg_temp.records('00000000-0000-0000-0000-0000000000c7') as x, pg_temp.records('00000000-0000-0000-0000-0000000000ca') as k;
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7'), 'forbidden', 'STORY-101 AC4 M withdraws P_X: forbidden');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c7'), 'forbidden', 'STORY-101 AC4 V withdraws P_X: forbidden');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ca'), 'forbidden', 'STORY-101 AC4 M withdraws P_K2: forbidden');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000ca'), 'forbidden', 'STORY-101 AC4 V withdraws P_K2: forbidden');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000c7'), 'not_found', 'STORY-101 AC4 O2 (another family) gets not_found for P_X');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000ca'), 'not_found', 'STORY-101 AC4 M2 gets not_found for P_K2');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f9'), 'not_found', 'STORY-101 AC4 an id that does not exist is not_found too (the same answer as another family''s)');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c5'), 'not_found', 'STORY-101 AC4 and so is the other family''s own profile P_O2');
select is(pg_temp.records('00000000-0000-0000-0000-0000000000c7') || pg_temp.records('00000000-0000-0000-0000-0000000000ca'), (select x || k from _n4), 'STORY-101 AC4 nothing changed after any refusal');
select is((select count(*)::int from public.activity_log), 0, 'STORY-101 AC14 and refused calls wrote no entry');
-- a member who DID record a consent may withdraw it: C2 records one for P_X and then is made a member
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'signed_form', '2026-12-02 10:00:00+00');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7') ~ 'undo_until', true, 'STORY-101 AC3 a member who recorded a consent for P_X (a second record, signed form) may withdraw it: the rule is "whoever recorded it"');
select is(pg_temp.live('00000000-0000-0000-0000-0000000000c7'), 0, 'STORY-101 AC3 and every live managed_adult record of P_X is withdrawn, not only the one that person recorded');
delete from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a3' and subject_profile_id = '00000000-0000-0000-0000-0000000000c7';
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000c7');

-- ---------- AC5 a profile with its own login, and a child who is still waiting
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c3'), 'invalid_target', 'STORY-101 AC5 P_M has a login: refused (STORY-088 and STORY-091 AC5 govern)');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c2'), 'invalid_target', 'STORY-101 AC5 so is P_C');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c9'), 'invalid_target', 'STORY-101 edge: P_K is waiting for approval: the owner declines it (STORY-092 AC9), withdrawal is refused');
select is((select count(*)::int from public.consent_records where withdrawn_at is not null and subject_profile_id in ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c9')), 0, 'STORY-101 AC5 nothing changed for them');
-- after a handover (STORY-065) the profile has an account: give P_X a login and the same refusal applies
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a8', 'handed@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a8', 'Handed Over');
update public.profiles set account_id = '00000000-0000-0000-0000-0000000000a8' where id = '00000000-0000-0000-0000-0000000000c7';
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7') in ('invalid_target'), true, 'STORY-101 AC5 a profile that got a login (after a handover) is refused');
update public.profiles set account_id = null where id = '00000000-0000-0000-0000-0000000000c7';

-- ---------- P_Y already withdrawn (fixture, 5 Dec): a call changes nothing, answers that withdrawal's dates, writes no entry
select is((pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c8')::jsonb->>'undo_until')::timestamptz, '2026-12-12 10:00:00+00'::timestamptz, 'STORY-101 AC1 withdrawing P_Y again answers the dates of the withdrawal of 5 Dec 2026 and writes nothing');
select is((select count(*)::int from public.activity_log), 0, 'STORY-101 AC14 and no entry');

-- ---------- AC6 hidden from the family at once; only the owner and the creator still see it
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7'), '1', 'STORY-101 AC6 (before) M sees P_X');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000c7') ~ 'undo_until', true, 'STORY-101 AC6 C2 withdraws P_X');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7') || pg_temp.sees('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c7'), '00', 'STORY-101 AC6 from the next statement M and V get 0 rows for P_X');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7') || pg_temp.sees('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7'), '11', 'STORY-101 AC6 the owner and the creator C still see it');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000c7'), '0', 'STORY-101 AC6 C2, who recorded the withdrawal, sees 0 rows afterwards (STORY-058 cell 14)');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000c7'), '0', 'STORY-101 AC6 another family never did');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000c7');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7'), '1', 'STORY-101 AC6 (control, after the reset) M sees P_X again, so the hiding above was the withdrawal');
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca') ~ 'undo_until', true, 'STORY-101 AC6 the owner withdraws P_K2 (a child)');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ca') || pg_temp.sees('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000ca') || pg_temp.sees('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000ca') || pg_temp.sees('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca') || pg_temp.sees('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000ca'), '00110', 'STORY-101 AC6 a withdrawn child: M, V 0; creator C and owner 1; C2 0');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000ca');

-- ---------- AC8 an open handover invite stops working at once
insert into public.invites (group_id, token_hash, role, claim_profile_id, created_by, expires_at, adult_confirmed_at)
  values ('00000000-0000-0000-0000-0000000000b1', sha256(convert_to('story-101-handover-token', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days', now());
select isnt(public.invite_preview(sha256(convert_to('story-101-handover-token', 'UTF8'))), null, 'STORY-101 AC8 (control) before the withdrawal the invite previews');
create function pg_temp.redeem_err() returns text language plpgsql as $$
declare m text;
begin set local role service_role;
  perform public.redeem_invite(sha256(convert_to('story-101-handover-token', 'UTF8')), '00000000-0000-0000-0000-0000000000a6', 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', now());
  reset role; return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.prepare_err() returns text language plpgsql as $$
declare m text;
begin set local role service_role;
  perform public.prepare_invite_claim(sha256(convert_to('story-101-handover-token', 'UTF8')), 'handover-person@example.test', 'Handover Person', 'story101-sub', now());
  reset role; return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7') ~ 'undo_until', true, 'STORY-101 AC8 the owner withdraws P_X, who has an open handover invite');
select is(public.invite_preview(sha256(convert_to('story-101-handover-token', 'UTF8'))), null, 'STORY-101 AC8 the invite no longer previews');
select is(pg_temp.prepare_err(), 'invite_unusable', 'STORY-101 AC8 prepare answers invite_unusable');
select is(pg_temp.redeem_err(), 'invite_unusable', 'STORY-101 AC8 redeem answers invite_unusable');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000c7' and account_id is null), 1, 'STORY-101 AC8 and P_X still has no login: the redeem created nothing');
-- an invite that is not for this profile is not touched
insert into public.invites (group_id, token_hash, role, created_by, expires_at, adult_confirmed_at)
  values ('00000000-0000-0000-0000-0000000000b1', sha256(convert_to('story-101-other-token', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days', now());
select isnt(public.invite_preview(sha256(convert_to('story-101-other-token', 'UTF8'))), null, 'STORY-101 AC8 an ordinary invite of the same family still works');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000c7');

-- ---------- AC14 one entry per withdrawal, ids only, in the same transaction
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000c7') ~ 'undo_until', true, 'STORY-101 AC14 C2 withdraws P_X');
select is((select count(*)::int from public.activity_log), 1, 'STORY-101 AC14 one entry');
select is((select format('%s|%s|%s|%s|%s|%s', action, actor_account_id, group_id, profile_id, (consent_record_id = (select id from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and withdrawn_at is not null)), at) from public.activity_log),
  'consent_withdraw|00000000-0000-0000-0000-0000000000a7|00000000-0000-0000-0000-0000000000b1|00000000-0000-0000-0000-0000000000c7|t|2026-12-20 10:00:00+00', 'STORY-101 AC14 consent_withdraw, by C2, in G1, about P_X, naming the withdrawn record, at t');
select is((select count(*)::int from public.activity_log where target_account_id is not null or invite_id is not null or document_id is not null or old_role is not null or new_role is not null), 0, 'STORY-101 AC14 no other id or role is set');
select is((select count(*)::int from public.activity_log l where l::text ~* 'xavier|xtra|1950|parent|child|oral'), 0, 'STORY-101 AC14 the entry holds no name, date of birth, relationship or method (the STORY-070 AC12 rule)');
select pg_temp.reset_profile('00000000-0000-0000-0000-0000000000c7');
-- the invite of AC8 is gone or stopped by that withdrawal: make a fresh open one for this check
insert into public.invites (group_id, token_hash, role, claim_profile_id, created_by, expires_at, adult_confirmed_at)
  values ('00000000-0000-0000-0000-0000000000b1', sha256(convert_to('story-101-handover-token', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days', now())
  on conflict (token_hash) do update set used_at = null, expires_at = now() + interval '7 days';
create function pg_temp.boom() returns trigger language plpgsql as $$ begin raise exception 'log write failed' using errcode = 'P0001'; end $$;
create trigger zz_boom before insert on public.activity_log for each row execute function pg_temp.boom();
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7'), 'log write failed', 'STORY-101 AC14 when the log write fails the withdrawal fails with it');
select is(pg_temp.live('00000000-0000-0000-0000-0000000000c7'), 1, 'STORY-101 AC14 and the consent is still live');
select isnt(public.invite_preview(sha256(convert_to('story-101-handover-token', 'UTF8'))), null, 'STORY-101 AC14 and the handover invite still works: nothing was half done');
drop trigger zz_boom on public.activity_log;

-- ---------- AC10 undo within 7 days
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7') ~ 'undo_until', true, 'STORY-101 AC10 (setup) the owner withdraws P_X at t = 20 Dec 10:00');
delete from public.activity_log;
create temp table _b10 as select pg_temp.records('00000000-0000-0000-0000-0000000000c7') as x;
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000c7', 'oral', true, '2026-12-21 10:00:00+00'), 'forbidden', 'STORY-101 AC10 C2 (may withdraw, may not see it) cannot undo');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7', 'oral', true, '2026-12-21 10:00:00+00'), 'forbidden', 'STORY-101 AC10 M cannot');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c7', 'oral', true, '2026-12-21 10:00:00+00'), 'forbidden', 'STORY-101 AC10 V cannot');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000c7', 'oral', true, '2026-12-21 10:00:00+00'), 'not_found', 'STORY-101 AC10 O2 gets not_found');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7', 'button', true, '2026-12-21 10:00:00+00'), 'consent_missing', 'STORY-101 AC10 an adult''s consent cannot be recorded again by a button press (FS-6 rules: oral or signed_form)');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7', 'oral', false, '2026-12-21 10:00:00+00'), 'consent_missing', 'STORY-101 AC10 without the attestation (capacity confirmed) it is refused');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7', null, true, '2026-12-21 10:00:00+00'), 'consent_missing', 'STORY-101 AC10 without a method it is refused');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7', 'oral', true, '2026-12-27 10:00:00+00'), 'undo_expired', 'STORY-101 AC10 at exactly t + 7 days no undo is accepted');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7', 'oral', true, '2026-12-30 10:00:00+00'), 'undo_expired', 'STORY-101 AC10 nor later');
select is(pg_temp.records('00000000-0000-0000-0000-0000000000c7'), (select x from _b10), 'STORY-101 AC10 every refusal above changed nothing');
select is((select count(*)::int from public.activity_log), 0, 'STORY-101 AC14 and wrote no entry');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7', 'signed_form', true, '2026-12-27 09:59:00+00'), 'no error', 'STORY-101 AC10 the owner undoes it one minute before t + 7 days, with a signed form');
select is((select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7'), 2, 'STORY-101 AC10 a fresh record was written: two records now, the history is append-only');
select is((select withdrawn_at from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and granted_at = '2026-12-01 10:00:00+00'), '2026-12-20 10:00:00+00'::timestamptz, 'STORY-101 AC10 the withdrawn record keeps its withdrawn_at');
select is((select format('%s|%s|%s|%s|%s|%s', kind, capacity, text_version, method, account_id, withdrawn_at) from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and withdrawn_at is null),
  'managed_adult|caregiver_on_behalf|managed-7fd51e33|signed_form|00000000-0000-0000-0000-0000000000a1|', 'STORY-101 AC10 the new record: same kind, capacity and text version, the method chosen now, recorded by the owner, live');
select is((select granted_at from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and withdrawn_at is null), '2026-12-27 09:59:00+00'::timestamptz, 'STORY-101 AC10 granted at the time of the undo');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7') || pg_temp.sees('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c7'), '11', 'STORY-101 AC10 the profile is visible again to M and V (STORY-058 cell 16)');
select is((select format('%s|%s|%s|%s', action, actor_account_id, profile_id, (consent_record_id = (select id from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and withdrawn_at is null)))
  from public.activity_log), 'consent_undo|00000000-0000-0000-0000-0000000000a1|00000000-0000-0000-0000-0000000000c7|t', 'STORY-101 AC14 one consent_undo entry by the owner, naming the NEW record');
select is((select count(*)::int from public.activity_log where target_account_id is not null or invite_id is not null or document_id is not null or old_role is not null or new_role is not null), 0, 'STORY-101 AC14 the undo entry is ids only too');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7', 'oral', true, '2026-12-27 09:59:30+00'), 'not_withdrawn', 'STORY-101 AC10 undoing twice is refused: there is nothing to undo');
-- the handover invite is not revived by the undo (it was stopped by the withdrawal); the creator may undo
select is(pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7', '2026-12-28 10:00:00+00') ~ 'undo_until', true, 'STORY-101 AC10 (setup) the owner withdraws P_X again after the undo: a second withdrawal is possible');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7', 'oral', true, '2026-12-29 10:00:00+00'), 'no error', 'STORY-101 AC10 the profile''s creator C (managed_by) can undo as well');
select is(pg_temp.live('00000000-0000-0000-0000-0000000000c7'), 1, 'STORY-101 AC10 exactly one live record after the second undo');

-- ---------- AC10 and AC11 a child: the parental rules, and the owner's approval stands
create temp table _k as select pg_temp.wd('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca', '2026-12-20 10:00:00+00') as r, (select format('%s|%s', approved_at, approved_by) from public.profiles where id = '00000000-0000-0000-0000-0000000000ca') as approval, (select md5(p::text) from public.profiles p where id = '00000000-0000-0000-0000-0000000000ca') as rowhash;
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca', 'oral', true, '2026-12-21 10:00:00+00'), 'consent_missing', 'STORY-101 AC10 a child''s consent cannot be recorded again orally: the parental rules (button) apply');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca', 'button', false, '2026-12-21 10:00:00+00'), 'consent_missing', 'STORY-101 AC10 nor without the parent''s two ticks (attested)');
select is(pg_temp.undo('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca', 'button', true, '2026-12-21 10:00:00+00'), 'no error', 'STORY-101 AC10 the owner records it again with the button and the attestation');
select is((select format('%s|%s|%s|%s', kind, capacity, text_version, method) from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000ca' and withdrawn_at is null), 'parental|parent|parental-a8bb4b97|button', 'STORY-101 AC10 the new parental record: same kind, capacity and text version');
select is((select format('%s|%s', approved_at, approved_by) from public.profiles where id = '00000000-0000-0000-0000-0000000000ca'), (select approval from _k), 'STORY-101 AC11 the owner''s earlier approval stands: approved_at and approved_by are unchanged');
select is((select md5(p::text) from public.profiles p where id = '00000000-0000-0000-0000-0000000000ca'), (select rowhash from _k), 'STORY-101 AC11 and the profile row is untouched');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ca') || pg_temp.sees('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000ca'), '11', 'STORY-101 AC11 every member can read the child again; it did not go back to "waiting for approval"');

select * from finish();
rollback;
