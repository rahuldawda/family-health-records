-- STORY-110 (server part): agreeing again when the privacy or family-visibility text changes. AC2, AC3, AC5, AC9, AC10, and the read behind AC1, AC6, AC7, AC8.
-- Two calls at the SAME time (AC5) need two connections: functions/tests/STORY-110.agree-again-race.int.test.ts.
--   public.record_my_consent_again(p_privacy_text_version, p_family_text_version) returns boolean: true when it wrote at least one record, one per kind that had no live record at the current version.
--   public.my_consent_state(p_privacy_text_version, p_family_text_version) returns jsonb: per kind {"needs_agreement": boolean, "app_text": "current"|"older"|"unpublished"}; the caller's own only.
begin;
select plan(73);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.as_call(p_who text, q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  execute q into r; reset role; perform set_config('request.jwt.claims', '', true); return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s || ':' || m; end $f$;
create function pg_temp.agree(p_who text, p text default 'privacy-1100aaaa', f text default 'family-1100bbbb') returns text language sql as
  $f$ select pg_temp.as_call(p_who, format('select public.record_my_consent_again(%L, %L)', p, f)) $f$;
-- "privacy needs/app | family needs/app"
create function pg_temp.state_of(p_who text, p text default 'privacy-1100aaaa', f text default 'family-1100bbbb') returns text language sql as
  $f$ select pg_temp.as_call(p_who, format($q$select (s->'privacy_notice'->>'needs_agreement') || '/' || (s->'privacy_notice'->>'app_text') || ' ' || (s->'family_visibility'->>'needs_agreement') || '/' || (s->'family_visibility'->>'app_text')
                                             from public.my_consent_state(%L, %L) s$q$, p, f)) $f$;
create function pg_temp.rows_of(p_acct text) returns int language sql as $f$ select count(*)::int from public.consent_records where account_id = pg_temp.id(p_acct) and subject_profile_id is null $f$;
create function pg_temp.live_of(p_acct text) returns int language sql as $f$ select count(*)::int from public.consent_records where account_id = pg_temp.id(p_acct) and subject_profile_id is null and withdrawn_at is null $f$;
-- live records as "kind version" in order
create function pg_temp.live_list(p_acct text) returns text language sql as
  $f$ select coalesce(string_agg(kind || ' ' || text_version, ', ' order by kind, text_version), '') from public.consent_records where account_id = pg_temp.id(p_acct) and subject_profile_id is null and withdrawn_at is null $f$;

-- every text so far (the seed's too) was published yesterday, and the fixture's two are what everybody agreed to
update public.consent_text_versions set published_at = now() - interval '2 days' where kind in ('privacy_notice', 'family_visibility');
update public.consent_text_versions set published_at = now() - interval '1 day' where text_version in ('privacy-0a1b2c3d', 'family-4e5f6a7b');
insert into auth.users (id, email) values (pg_temp.id('a7'), 'nobody@example.test');
insert into public.accounts (id, display_name) values (pg_temp.id('a7'), 'No Family');

-- ---------- AC6: nothing newer, nobody is asked
select is(pg_temp.state_of('a3', 'privacy-0a1b2c3d', 'family-4e5f6a7b'), 'false/current false/current', 'STORY-110 AC6 agreed to the current texts: nothing is needed');
select is(pg_temp.agree('a3', 'privacy-0a1b2c3d', 'family-4e5f6a7b'), 'false', 'STORY-110 AC5 and agreeing again writes nothing');

-- ---------- only the privacy notice changes
insert into public.consent_text_versions (kind, text_version, published_at) values ('privacy_notice', 'privacy-1100aaaa', now() - interval '1 minute'), ('family_visibility', 'family-1100dddd', now() + interval '1 day');
select is(pg_temp.state_of('a3', 'privacy-1100aaaa', 'family-4e5f6a7b'), 'true/current false/current', 'STORY-110 AC1 only the changed text needs agreement');
select is(pg_temp.state_of('a3', 'privacy-0a1b2c3d', 'family-4e5f6a7b'), 'true/older false/current', 'STORY-110 AC7 an app with the old words is told its text is older');
select is(pg_temp.state_of('a3', 'privacy-1100aaaa', 'family-1100dddd'), 'true/current false/unpublished', 'STORY-110 AC8 a text dated in the future is unpublished');
select is(pg_temp.state_of('a3', 'privacy-deadbeef', null), 'true/unpublished false/unpublished', 'STORY-110 AC8 so is an unknown or missing version');
select is(pg_temp.agree('a3', 'privacy-0a1b2c3d', 'family-4e5f6a7b'), 'err:P0001:consent_outdated', 'STORY-110 AC7 AC10 the replaced version cannot be agreed to: consent_outdated');
select is(pg_temp.agree('a3', 'privacy-deadbeef', 'family-4e5f6a7b') || ' ' || pg_temp.agree('a3', 'privacy-1100aaaa', 'family-1100dddd') || ' ' || pg_temp.agree('a3', 'privacy-0a1b2c3d', null),
          'err:P0001:consent_missing err:P0001:consent_missing err:P0001:consent_missing', 'STORY-110 AC8 AC10 never published (unknown, dated in the future, or missing, also beside a replaced one): consent_missing');
select is(pg_temp.agree('a3', 'privacy-1100aaaa', 'family-4e5f6a7b'), 'true', 'STORY-110 AC2 agreeing to the current texts writes');
select is(pg_temp.rows_of('a3'), 3, 'STORY-110 AC2 exactly one new record: only the changed text');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.id('a3') and kind = 'privacy_notice' and text_version = 'privacy-1100aaaa' and capacity = 'self' and method = 'button' and granted_at = now() and withdrawn_at is null and subject_profile_id is null), 1,
          'STORY-110 AC2 with the new version, the time and method button');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.id('a3') and granted_at = '2026-12-01 09:00:00+00' and withdrawn_at is null and text_version in ('privacy-0a1b2c3d', 'family-4e5f6a7b')), 2,
          'STORY-110 AC3 the earlier records keep their version and time, and are not withdrawn');
select is(pg_temp.state_of('a3', 'privacy-1100aaaa', 'family-4e5f6a7b'), 'false/current false/current', 'STORY-110 AC5 not asked again');
select is(pg_temp.agree('a3', 'privacy-1100aaaa', 'family-4e5f6a7b'), 'false', 'STORY-110 AC5 and a second call writes nothing');
select is(pg_temp.rows_of('a3'), 3, 'STORY-110 AC5 still one record per text version');

-- ---------- both texts change; every role, the owner too
insert into public.consent_text_versions (kind, text_version, published_at) values ('family_visibility', 'family-1100bbbb', now() - interval '1 minute');
select is(pg_temp.agree('a1') || pg_temp.agree('a2') || pg_temp.agree('a4'), 'truetruetrue', 'STORY-110 AC2 owner, caregiver and viewer agree');
select is(pg_temp.rows_of('a1') + pg_temp.rows_of('a2') + pg_temp.rows_of('a4'), 12, 'STORY-110 AC2 two new records each, one per changed text');
select is(pg_temp.rows_of('a5') + pg_temp.rows_of('a6'), 4, 'STORY-110 AC10 only the caller: nobody else got a record');

-- ---------- AC10: who may
select is(pg_temp.agree('anon'), 'err:42501:permission denied for function record_my_consent_again', 'STORY-110 AC10 anon may not agree');
select is(pg_temp.state_of('anon'), 'err:42501:permission denied for function my_consent_state', 'STORY-110 AC10 nor read the state');
select is(pg_temp.agree('a7'), 'err:42501:not_allowed', 'STORY-110 AC10 not a member of a family: refused');
select is(pg_temp.state_of('a7'), 'false/current false/current', 'STORY-110 AC10 and is not asked');
select is(has_table_privilege('authenticated', 'public.consent_text_versions', 'select'), false, 'STORY-110 clients still cannot read the table of text versions');
select is((select bool_and(p.prosecdef and exists (select 1 from unnest(p.proconfig) c where c in ('search_path=""', 'search_path=')) and not has_function_privilege('anon', p.oid, 'execute'))
             from pg_proc p where p.oid in ('public.record_my_consent_again(text,text)'::regprocedure, 'public.my_consent_state(text,text)'::regprocedure, 'public.request_account_deletion(text)'::regprocedure, 'public.withdraw_my_consent()'::regprocedure)),
          true, 'STORY-110 the four functions are SECURITY DEFINER with an empty search_path and closed to anon');

-- ---------- AC9: leaving still works for somebody who agreed twice
select is(pg_temp.live_of('a3'), 3, 'STORY-110 AC9 (setup) the member has three live records');
select is(pg_temp.as_call('a3', $$select public.request_account_deletion('app') is not null$$), 'true', 'STORY-110 AC9 the member deletes the account');
select is(pg_temp.live_of('a3'), 0, 'STORY-110 AC9 no live consent record remains');
select is(pg_temp.agree('a3') || ' ' || pg_temp.state_of('a3'), 'err:P0001:deletion_open false/current false/current', 'STORY-110 AC10 with the request open: nothing can be recorded and nothing is asked');
select is(pg_temp.live_list('a4'), 'family_visibility family-1100bbbb, family_visibility family-4e5f6a7b, privacy_notice privacy-0a1b2c3d, privacy_notice privacy-1100aaaa', 'STORY-110 AC3 (setup) the viewer holds the old and the new record of each text');
select is(pg_temp.as_call('a4', $$select public.withdraw_my_consent()$$), '', 'STORY-110 AC9 the viewer withdraws');
select is(pg_temp.live_of('a4'), 0, 'STORY-110 AC9 and no live consent record remains');
select is(pg_temp.state_of('a4'), 'true/current true/current', 'STORY-110 after a withdrawal both texts need agreement again');

-- ---------- family_can_see (AC13, AC14): the same answer as row-level security gives the rest of the family
create function pg_temp.can_see(p_who text) returns text language sql as
  $f$ select pg_temp.as_call(p_who, $q$select public.my_consent_state('privacy-1100aaaa', 'family-1100bbbb') ->> 'family_can_see'$q$) $f$;
-- what another member (the owner) reads: the person's profile
create function pg_temp.owner_reads(p_profile text) returns text language sql as
  $f$ select pg_temp.as_call('a1', format('select (count(*) > 0)::text from public.profiles where id = %L', pg_temp.id(p_profile))) $f$;
-- a6 has agreed to the older texts only; the owner of that family is a5
select is(pg_temp.can_see('a6') || ' ' || pg_temp.as_call('a5', format('select (count(*) > 0)::text from public.profiles where id = %L', pg_temp.id('c6'))), 'true true',
          'STORY-110 AC13 AC14 agreed to an older text: the family can still see the records, and does');
select is(pg_temp.state_of('a6'), 'true/current true/current', 'STORY-110 AC14 and the person is still to be asked');
-- "Keep my account": a3 asked for deletion above and takes it back; the consent does not come back
select is(pg_temp.as_call('a3', $$select public.cancel_my_deletion()$$), 'true', 'STORY-110 (setup) Keep my account');
select is(pg_temp.can_see('a3') || ' ' || pg_temp.owner_reads('c3'), 'false false', 'STORY-110 AC13 after Keep my account the records are hidden, and the flag says so');
select is(pg_temp.state_of('a3'), 'true/current true/current', 'STORY-110 while the person is still asked to agree');
select is(pg_temp.can_see('a4') || ' ' || pg_temp.owner_reads('c4'), 'false false', 'STORY-110 AC13 withdrawn: false, and hidden');
-- never agreed
delete from public.consent_records where account_id = pg_temp.id('a2') and subject_profile_id is null;
select is(pg_temp.can_see('a2') || ' ' || pg_temp.owner_reads('c2'), 'false false', 'STORY-110 AC13 never agreed: false, and hidden');
select is(pg_temp.can_see('a7'), 'false', 'STORY-110 AC13 no family: false');
select is(pg_temp.can_see('a1'), 'true', 'STORY-110 AC13 agreed to the current texts: true');

-- withdrew_before (design contract 5): own records exist and none is live
create function pg_temp.before(p_who text) returns text language sql as
  $f$ select pg_temp.as_call(p_who, $q$select public.my_consent_state('privacy-1100aaaa', 'family-1100bbbb') ->> 'withdrew_before'$q$) $f$;
select is(pg_temp.before('a3') || ' ' || pg_temp.before('a4'), 'true true', 'STORY-110 withdrew_before: true after Keep my account and after a withdrawal');
select is(pg_temp.before('a6') || ' ' || pg_temp.before('a1'), 'false false', 'STORY-110 withdrew_before: false with a live older agreement and with a current one');
select is(pg_temp.before('a2') || ' ' || pg_temp.before('a7'), 'false false', 'STORY-110 withdrew_before: false for somebody who never agreed');
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at, withdrawn_at) values
  (pg_temp.id('a2'), 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', now() - interval '1 day', null),
  (pg_temp.id('a2'), 'family_visibility', 'self', 'family-4e5f6a7b', 'button', now() - interval '1 day', now());
select is(pg_temp.before('a2'), 'false', 'STORY-110 withdrew_before: false while any own record is live');

-- ---------- AC16: an owner who has not agreed yet puts a mistaken withdrawal right (STORY-101 AC10); a5 has agreed to the older privacy and family texts only
update public.consent_text_versions set published_at = now() - interval '2 days' where kind = 'managed_adult';
insert into public.consent_text_versions (kind, text_version, published_at) values ('managed_adult', 'managed-1100cccc', now() - interval '1 minute');
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship) values (pg_temp.id('d5'), pg_temp.id('b2'), null, 'Nana Held', '1950-01-01', pg_temp.id('a5'), 'parent');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values (pg_temp.id('a5'), pg_temp.id('d5'), 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral', now() - interval '1 day');
create function pg_temp.held() returns text language sql as
  $f$ select string_agg(text_version || case when withdrawn_at is null then ' live' else ' withdrawn' end, ', ' order by (withdrawn_at is null), text_version) from public.consent_records where subject_profile_id = pg_temp.id('d5') $f$;
create function pg_temp.undo_held(p_version text) returns text language sql as
  $f$ select coalesce(pg_temp.err(format('select public.undo_managed_consent_withdrawal(%L, %L, %L, true, %L)', pg_temp.id('a5'), pg_temp.id('d5'), 'oral', p_version)), 'ok') $f$;
create temp table owner_before as select * from public.consent_records where account_id = pg_temp.id('a5') and subject_profile_id is null;
select is(pg_temp.state_of('a5'), 'true/current true/current', 'STORY-110 AC16 (setup) the owner has not agreed to the newer texts');
select is(pg_temp.err(format('select public.withdraw_managed_consent(%L, %L)', pg_temp.id('a5'), pg_temp.id('d5'))), null, 'STORY-110 AC16 the withdrawal is accepted from that owner');
select is(pg_temp.undo_held('managed-985a8bdb'), 'consent_outdated', 'STORY-110 AC16 the same owner with an older text of that person is refused with consent_outdated, and nothing is written (the answer)');
select is(pg_temp.held(), 'managed-985a8bdb withdrawn', 'STORY-110 AC16 the same owner with an older text of that person is refused with consent_outdated, and nothing is written (the records)');
select is(pg_temp.undo_held('managed-1100cccc'), 'ok', 'STORY-110 AC16 an owner who has not agreed to the newer texts can undo a withdrawal with the current text of that person, and nothing is recorded for the owner (the undo)');
select is(pg_temp.held(), 'managed-985a8bdb withdrawn, managed-1100cccc live', 'STORY-110 AC16 the person holds up the deletion again, under the text that was shown');
select results_eq($$select * from public.consent_records where account_id = pg_temp.id('a5') and subject_profile_id is null order by kind$$, $$select * from owner_before order by kind$$,
                  'STORY-110 AC16 an owner who has not agreed to the newer texts can undo a withdrawal with the current text of that person, and nothing is recorded for the owner (the owner''s records)');
-- ---------- AC15: an owner with other members transfers first, then deletes, without agreeing (a5 and a6 of family two; the older texts only)
select is(pg_temp.state_of('a5'), 'true/current true/current', 'STORY-110 AC15 (setup) the owner has not agreed to the newer texts');
select is(pg_temp.as_call('a5', $$select public.request_account_deletion('app') is not null$$), 'err:P0001:owner_must_transfer', 'STORY-110 AC15 with other members the owner is told to transfer first');
select is((select count(*)::int from public.deletion_requests where account_id = pg_temp.id('a5')) || ' ' || pg_temp.live_of('a5'), '0 2', 'STORY-110 AC15 and nothing is written');
select is(pg_temp.err(format('select public.transfer_ownership(%L, %L)', pg_temp.id('a5'), pg_temp.id('a6'))), null, 'STORY-110 AC15 the transfer is accepted from an owner whose latest agreement is older');
select is((select string_agg(role, ' ' order by account_id) from public.memberships where group_id = pg_temp.id('b2')), 'caregiver owner', 'STORY-110 AC15 the roles changed over');
select is(pg_temp.rows_of('a5') || ' ' || pg_temp.state_of('a5'), '2 true/current true/current', 'STORY-110 AC15 nothing is recorded as agreed');
select is(pg_temp.as_call('a5', $$select public.request_account_deletion('app') is not null$$), 'true', 'STORY-110 AC15 then the deletion request is accepted without agreeing first');
select is((select count(*)::int from public.deletion_requests where account_id = pg_temp.id('a5') and completed_at is null and cancelled_at is null), 1, 'STORY-110 AC15 one open request');

-- ---------- AC16: an owner who is the only member with a sign-in and still looks after people (family b7: owner a8, the older texts only)
insert into auth.users (id, email) values (pg_temp.id('a8'), 'held-owner@example.test');
insert into public.accounts (id, display_name, age_confirmed_at) values (pg_temp.id('a8'), 'Held Owner', now() - interval '1 day');
insert into public.groups (id, name, created_by) values (pg_temp.id('b7'), 'Fixture family seven', pg_temp.id('a8'));
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values (pg_temp.id('e8'), pg_temp.id('b7'), pg_temp.id('a8'), 'Held Owner', '1972-02-02');
insert into public.memberships (account_id, group_id, role, own_profile_id) values (pg_temp.id('a8'), pg_temp.id('b7'), 'owner', pg_temp.id('e8'));
-- e1 an adult to withdraw, e2 an adult to hand over, e3 an approved child, e4 a child not approved yet
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by) values
  (pg_temp.id('e1'), pg_temp.id('b7'), null, 'Held One', '1948-01-01', pg_temp.id('a8'), 'parent', null, null),
  (pg_temp.id('e2'), pg_temp.id('b7'), null, 'Held Two', '1949-01-01', pg_temp.id('a8'), 'parent', null, null),
  (pg_temp.id('e3'), pg_temp.id('b7'), null, 'Held Three', (now() - interval '8 years')::date, pg_temp.id('a8'), 'child', now() - interval '1 day', pg_temp.id('a8')),
  (pg_temp.id('e4'), pg_temp.id('b7'), null, 'Held Four', (now() - interval '6 years')::date, pg_temp.id('a8'), 'child', null, null);
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  select pg_temp.id('a8'), pg_temp.id(d), k, c, v, 'button', now() - interval '1 day'
    from (values ('e1', 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb'), ('e2', 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb'),
                 ('e3', 'parental', 'parent', 'parental-2ce4c48d'), ('e4', 'parental', 'parent', 'parental-2ce4c48d')) t(d, k, c, v)
  union all select pg_temp.id('a8'), null, k, 'self', v, 'button', now() - interval '1 day'
    from (values ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b')) s(k, v);
create function pg_temp.ask_delete() returns text language sql as
  $f$ select pg_temp.as_call('a8', $q$select public.request_account_deletion('app') is not null$q$) $f$;
create function pg_temp.hand_over(p_profile text) returns text language sql as
  $f$ select pg_temp.err(format('select public.create_handover_invite(%L, %L, %L, %L, true, %L, %L)', pg_temp.id('a8'), pg_temp.id('b7'),
                                sha256(convert_to('token-' || p_profile, 'UTF8')), 'member', pg_temp.id(p_profile), sha256(convert_to('email-' || p_profile, 'UTF8')))) $f$;
select is(pg_temp.state_of('a8'), 'true/current true/current', 'STORY-110 AC16 (setup) the owner has not agreed to the newer texts');
select is(pg_temp.ask_delete(), 'err:P0001:managed_profiles_remain', 'STORY-110 AC16 the deletion request is answered as before: the owner looks after people');
select is(pg_temp.err(format('select public.withdraw_managed_consent(%L, %L)', pg_temp.id('a8'), pg_temp.id('e1'))), null, 'STORY-110 AC16 the withdrawal for an adult is accepted from that owner');
select is(pg_temp.err(format('select public.withdraw_managed_consent(%L, %L)', pg_temp.id('a8'), pg_temp.id('e3'))), null, 'STORY-110 AC16 the withdrawal for an approved child is accepted from that owner');
select is(pg_temp.err(format('select public.decline_child_profile(%L, %L)', pg_temp.id('a8'), pg_temp.id('e4'))), null, 'STORY-110 AC16 the decline of a child who is not approved yet is accepted from that owner');
select is((select count(*)::int from public.profiles where id = pg_temp.id('e4')), 0, 'STORY-110 AC16 the declined child is gone');
select is(pg_temp.ask_delete(), 'err:P0001:managed_profiles_remain', 'STORY-110 AC16 one person still holds up the deletion');
select is(pg_temp.hand_over('e2'), null, 'STORY-110 AC16 the hand-over invite is accepted from that owner');
select is((select count(*)::int from public.invites where claim_profile_id = pg_temp.id('e2') and used_at is null and handover_email_hmac is not null), 1, 'STORY-110 AC16 one unused hand-over invite, bound to an email');
select is(pg_temp.ask_delete(), 'err:P0001:managed_profiles_remain', 'STORY-110 AC16 a person whose invite is not used yet still holds up the deletion');
select is(pg_temp.rows_of('a8') || ' ' || pg_temp.state_of('a8'), '2 true/current true/current', 'STORY-110 AC16 none of this records an agreement for the owner');
select is(pg_temp.err(format('select public.withdraw_managed_consent(%L, %L)', pg_temp.id('a8'), pg_temp.id('e2'))), null, 'STORY-110 AC16 (setup) the invited person is withdrawn too');
select is(pg_temp.ask_delete(), 'true', 'STORY-110 AC16 when nobody holds it up, the deletion request is accepted without agreeing first');
select * from finish();
rollback;
