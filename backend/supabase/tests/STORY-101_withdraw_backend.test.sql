-- Backend self-check for PR S4-4 (STORY-101 AC1-8, AC10, AC11, AC14 and the dates). The qa-lead's acceptance file for the same story is separate
-- (STORY-101_withdraw_managed_consent). Shared fixture; synthetic people only. Run with `supabase test db`.
begin;
select plan(54);
\ir fixtures/rls_fixture.psql

-- a second caregiver C2 in G1 who recorded nothing
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'c2@example.test');
insert into public.accounts (id, display_name, age_confirmed_at) values ('00000000-0000-0000-0000-0000000000a7', 'Cara Caregiver', '2026-12-01 09:00:00+00');
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ('00000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a7', 'Cara Caregiver', '1982-01-01');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'caregiver', '00000000-0000-0000-0000-0000000000cb');
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at)
  select '00000000-0000-0000-0000-0000000000a7', k.kind, 'self', k.tv, 'button', '2026-12-01 09:00:00+00' from (values ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b')) k (kind, tv);

create function pg_temp.w(p_actor uuid, p_profile uuid, p_now timestamptz default '2026-12-20 10:00:00+00') returns text language plpgsql as $$
declare m text;
begin perform public.withdraw_managed_consent(p_actor, p_profile, p_now); return 'ok'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.u(p_actor uuid, p_profile uuid, p_method text, p_attested boolean, p_now timestamptz) returns text language plpgsql as $$
declare m text;
begin perform public.undo_managed_consent_withdrawal(p_actor, p_profile, p_method, p_attested, case when p_profile::text like '%c9' or p_profile::text like '%ca' then 'parental-a8bb4b97' else 'managed-7fd51e33' end, p_now); return 'ok'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.seen(p_actor uuid, p_profile uuid) returns int language plpgsql as $$
declare r int;
begin perform pg_temp.act(p_actor); select count(*)::int into r from public.profiles where id = p_profile; reset role; return r; end $$;

\set o '00000000-0000-0000-0000-0000000000a1'
\set c '00000000-0000-0000-0000-0000000000a2'
\set m '00000000-0000-0000-0000-0000000000a3'
\set v '00000000-0000-0000-0000-0000000000a4'
\set o2 '00000000-0000-0000-0000-0000000000a5'
\set c2 '00000000-0000-0000-0000-0000000000a7'
\set px '00000000-0000-0000-0000-0000000000c7'
\set pk2 '00000000-0000-0000-0000-0000000000ca'

-- refusals first: nothing changes
select is(pg_temp.w(:'m', :'px'), 'forbidden', 'STORY-101 AC4 a member who did not record the consent is refused (403)');
select is(pg_temp.w(:'v', :'pk2'), 'forbidden', 'STORY-101 AC4 so is a viewer');
select is(pg_temp.w(:'o2', :'px'), 'not_found', 'STORY-101 AC4 the other family''s owner gets 404');
select is(pg_temp.w(:'o', '00000000-0000-0000-0000-0000000000ee'), 'not_found', 'STORY-101 AC4 an unknown profile id is 404');
select is(pg_temp.w(:'o', '00000000-0000-0000-0000-0000000000c3'), 'invalid_target', 'STORY-101 AC5 a profile with its own login is refused');
select is(pg_temp.w(:'o', '00000000-0000-0000-0000-0000000000c9'), 'invalid_target', 'STORY-101 a child waiting for approval is declined, not withdrawn');
select is((select count(*)::int from public.consent_records where withdrawn_at is not null and subject_profile_id in (:'px', :'pk2')), 0, 'STORY-101 AC4 AC5 the refusals changed nothing');
select is((select count(*)::int from public.activity_log), 0, 'STORY-101 AC14 and wrote no entry');

-- an open handover invite for P_X, and one for another profile
insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by, expires_at, adult_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-px', 'UTF8')), 'member', :'px', :'o', '2026-12-30 00:00:00+00', '2026-12-20 00:00:00+00'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-other', 'UTF8')), 'member', null, :'o', '2026-12-30 00:00:00+00', '2026-12-20 00:00:00+00');
select isnt(public.invite_preview(sha256(convert_to('tok-px', 'UTF8')), '2026-12-20 10:00:00+00'), null, 'STORY-101 AC8 before: the handover invite works');

-- AC1: the owner withdraws P_X's consent
create temp table _rec as select id, kind, capacity, text_version, method, granted_at, account_id from public.consent_records where subject_profile_id = :'px';
select is(pg_temp.w(:'o', :'px'), 'ok', 'STORY-101 AC1 the owner withdraws the managed adult''s consent');
select is((select withdrawn_at from public.consent_records where subject_profile_id = :'px'), '2026-12-20 10:00:00+00'::timestamptz, 'STORY-101 AC1 withdrawn_at is the time of the call');
select is((select count(*)::int from public.consent_records c, _rec r where c.id = r.id and c.kind = r.kind and c.capacity = r.capacity and c.text_version = r.text_version and c.method = r.method and c.granted_at = r.granted_at and c.account_id = r.account_id), 1, 'STORY-101 AC1 no other column of the record changed');
select is(public.withdraw_managed_consent(:'c2', :'px', '2026-12-20 11:00:00+00'), public.withdraw_managed_consent(:'o', :'px', '2026-12-20 12:00:00+00'), 'STORY-101 AC1 a second call (by C2, then O) changes nothing and answers the first dates');
select is((select withdrawn_at from public.consent_records where subject_profile_id = :'px'), '2026-12-20 10:00:00+00'::timestamptz, 'STORY-101 AC1 withdrawn_at did not move');
select is((select count(*)::int from public.activity_log where action = 'consent_withdraw'), 1, 'STORY-101 AC14 one entry, not one per call');
select results_eq($$select action, actor_account_id, group_id, profile_id, consent_record_id, invite_id, target_account_id, document_id, old_role, new_role from public.activity_log where action = 'consent_withdraw'$$,
  $$select 'consent_withdraw'::text, '00000000-0000-0000-0000-0000000000a1'::uuid, '00000000-0000-0000-0000-0000000000b1'::uuid, '00000000-0000-0000-0000-0000000000c7'::uuid, (select id from _rec), null::uuid, null::uuid, null::uuid, null::text, null::text$$,
  'STORY-101 AC14 the entry holds the actor, group, profile and consent record, nothing else');
select is(public.withdraw_managed_consent(:'o', :'px', '2026-12-22 00:00:00+00'),
  '{"undo_until": "2026-12-27T10:00:00+00:00", "delete_by": "2027-01-12T10:00:00+00:00", "backups_gone_by": "2027-01-19T10:00:00+00:00"}'::jsonb, 'STORY-101 AC9 the server answers undo until +7, deleted by +23 and backups gone by +30 days');

-- AC6, AC7 (rule): hidden at once from M and V, still visible to O, the caregivers and the recorder
select is(pg_temp.seen(:'m', :'px') + pg_temp.seen(:'v', :'px'), 0, 'STORY-101 AC6 M and V no longer see the profile');
select is(pg_temp.seen(:'o', :'px') + pg_temp.seen(:'c', :'px'), 2, 'STORY-101 AC6 the owner and the creator still see it (STORY-058 cell 14; a caregiver who is neither does not: see the ADR addendum, open point)');
-- AC8
select is(public.invite_preview(sha256(convert_to('tok-px', 'UTF8')), '2026-12-20 10:00:00+00'), null, 'STORY-101 AC8 the handover invite no longer previews');
select is(pg_temp.err($$select public.prepare_invite_claim(sha256(convert_to('tok-px', 'UTF8')), 'x@example.test', 'X', 'sub-x', '2026-12-20 10:00:00+00')$$), 'invite_unusable', 'STORY-101 AC8 prepare-invite answers invite_unusable');
select is(pg_temp.err($$select public.redeem_invite(sha256(convert_to('tok-px', 'UTF8')), '00000000-0000-0000-0000-0000000000a1', 'p', 'f', 'button', '2026-12-20 10:00:00+00')$$), 'invite_unusable', 'STORY-101 AC8 redeem-invite answers invite_unusable');
select is((select count(*)::int from public.invites where id = '00000000-0000-0000-0000-0000000000d2'), 1, 'STORY-101 AC8 other invites are untouched');

-- AC2, AC3: the child; the recorder (C) after being made a member
update public.memberships set role = 'member' where account_id = :'c';
select is(pg_temp.w(:'c', :'pk2', '2026-12-20 10:00:00+00'), 'ok', 'STORY-101 AC3 C, now a member, withdraws the consent she recorded');
select is(pg_temp.w(:'m', :'pk2'), 'forbidden', 'STORY-101 AC4 another member still cannot');
select is((select withdrawn_at from public.consent_records where subject_profile_id = :'pk2'), '2026-12-20 10:00:00+00'::timestamptz, 'STORY-101 AC2 the parental record is withdrawn');
select is(pg_temp.seen(:'m', :'pk2'), 0, 'STORY-101 AC6 and the child is hidden from M');

-- AC10: undo is for the owner and the creator only (decision 20 Dec 2026)
select is(pg_temp.u(:'c2', :'px', 'oral', true, '2026-12-21 10:00:00+00'), 'forbidden', 'STORY-101 AC10 a caregiver who is neither the owner nor the creator cannot undo');
select is((select count(*)::int from public.consent_records where subject_profile_id = :'px'), 1, 'STORY-101 AC10 and nothing was written');
-- AC10: undo
select is(pg_temp.u(:'m', :'px', 'oral', true, '2026-12-21 10:00:00+00'), 'forbidden', 'STORY-101 AC10 M cannot undo');
select is(pg_temp.u(:'o2', :'px', 'oral', true, '2026-12-21 10:00:00+00'), 'not_found', 'STORY-101 AC10 nor another family (404)');
select is(pg_temp.u(:'o', :'px', 'button', true, '2026-12-21 10:00:00+00'), 'consent_missing', 'STORY-101 AC10 an adult''s undo needs oral or signed_form');
select is(pg_temp.u(:'o', :'px', 'oral', false, '2026-12-21 10:00:00+00'), 'consent_missing', 'STORY-101 AC10 and the attestation');
select is(pg_temp.u(:'o', :'px', 'oral', true, '2026-12-27 10:00:00+00'), 'undo_expired', 'STORY-101 AC12 no undo from t + 7 days');
select is(pg_temp.u(:'o', :'px', 'oral', true, '2026-12-27 09:59:00+00'), 'ok', 'STORY-101 AC10 one minute before t + 7 days it works');
select is((select count(*)::int from public.consent_records where subject_profile_id = :'px'), 2, 'STORY-101 AC10 a fresh record was written');
select is((select count(*)::int from public.consent_records n join _rec r on r.kind = n.kind and r.text_version = n.text_version and r.capacity = n.capacity
            where n.subject_profile_id = :'px' and n.withdrawn_at is null and n.account_id = :'o' and n.id <> r.id), 1, 'STORY-101 AC10 same kind, text version and capacity, recorded by the person who undid it');
select is((select withdrawn_at from public.consent_records where id = (select id from _rec)), '2026-12-20 10:00:00+00'::timestamptz, 'STORY-101 AC10 the old record keeps its withdrawn_at');
select is(pg_temp.seen(:'m', :'px'), 1, 'STORY-101 AC10 the profile is visible again');
select is(pg_temp.u(:'o', :'px', 'oral', true, '2026-12-21 11:00:00+00'), 'not_withdrawn', 'STORY-101 AC10 undoing a live consent is refused');
select is((select count(*)::int from public.activity_log where action = 'consent_undo' and profile_id = :'px' and consent_record_id = (select id from public.consent_records where subject_profile_id = :'px' and withdrawn_at is null)), 1, 'STORY-101 AC14 one undo entry with the new record id');
-- AC11: the child keeps the owner's approval
select is(pg_temp.u(:'o', :'pk2', 'oral', true, '2026-12-21 10:00:00+00'), 'consent_missing', 'STORY-092 AC2 a child''s undo needs method button');
select is(pg_temp.u(:'o', :'pk2', 'button', true, '2026-12-21 10:00:00+00'), 'ok', 'STORY-101 AC11 the owner undoes the child''s withdrawal');
select is((select approved_at is not null and approved_by = :'o'::uuid from public.profiles where id = :'pk2'), true, 'STORY-101 AC11 the owner''s earlier approval stands');
select is(pg_temp.seen(:'m', :'pk2'), 1, 'STORY-101 AC11 every member reads the child again');

-- ---------- the two read-only helpers for the screens (nothing personal, nothing changed)
insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by, expires_at, adult_confirmed_at)
  values ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-px2', 'UTF8')), 'member', :'px', :'o', '2027-01-30 00:00:00+00', '2026-12-22 00:00:00+00');
select is(public.withdraw_managed_consent_preview(:'o', :'px', '2026-12-28 10:00:00+00'),
  '{"undo_until": "2027-01-04T10:00:00+00:00", "delete_by": "2027-01-20T10:00:00+00:00", "backups_gone_by": "2027-01-27T10:00:00+00:00", "has_open_invite": true}'::jsonb,
  'STORY-101 AC9 the preview answers the dates a withdrawal now would have, and that an open handover invite exists');
select is(pg_temp.err($$select public.withdraw_managed_consent_preview('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7', '2026-12-28 10:00:00+00')$$), 'forbidden', 'STORY-101 AC9 the preview has the same authorisation: M is refused');
select is(pg_temp.err($$select public.withdraw_managed_consent_preview('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000c7', '2026-12-28 10:00:00+00')$$), 'not_found', 'STORY-101 AC9 and another family gets not_found');
select is((select count(*)::int from public.consent_records where subject_profile_id = :'px' and withdrawn_at is null) || ',' || (select count(*)::int from public.invites where id = '00000000-0000-0000-0000-0000000000d3'), '1,1', 'STORY-101 AC9 the preview changed nothing: the consent is live and the invite exists');
select public.withdraw_managed_consent(:'o', :'px', '2026-12-28 10:00:00+00');
select is((select jsonb_agg(e) from jsonb_array_elements(public.list_withdrawn_managed_profiles(:'o', '2026-12-29 10:00:00+00') -> 'profiles') e where e ->> 'profile_id' = :'px'),
  '[{"profile_id": "00000000-0000-0000-0000-0000000000c7", "undo_until": "2027-01-04T10:00:00+00:00", "delete_by": "2027-01-20T10:00:00+00:00", "backups_gone_by": "2027-01-27T10:00:00+00:00", "can_undo": true}]'::jsonb,
  'STORY-101 the owner''s list has the profile withdrawn now (P_Y, withdrawn by the fixture, is listed too) with its dates and can_undo true');
select is((public.list_withdrawn_managed_profiles(:'o', '2027-01-05 10:00:00+00') -> 'profiles' -> 0 ->> 'can_undo'), 'false', 'STORY-101 from t + 7 days can_undo is false ("Being deleted")');
select is((public.list_withdrawn_managed_profiles(:'c', '2026-12-29 10:00:00+00') -> 'profiles') @> '[{"profile_id": "00000000-0000-0000-0000-0000000000c7"}]'::jsonb, true, 'STORY-101 the creator sees it too');
select is(public.list_withdrawn_managed_profiles(:'c2', '2026-12-29 10:00:00+00'), '{"profiles": []}'::jsonb, 'STORY-101 a caregiver who is neither the owner nor the creator sees none');
select is(public.list_withdrawn_managed_profiles(:'m', '2026-12-29 10:00:00+00') || public.list_withdrawn_managed_profiles(:'o2', '2026-12-29 10:00:00+00'), '{"profiles": []}'::jsonb, 'STORY-101 a member and the other family''s owner see none');

select * from finish();
rollback;
