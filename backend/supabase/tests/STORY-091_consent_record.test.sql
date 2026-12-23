-- STORY-091 AC4, AC5, AC6 (docs/testing/SLICE2_ACCEPTANCE.md section 4): consent records written by redeem, protected from clients,
-- withdrawn only through public.withdraw_my_consent(), and enforced by RLS through app.my_group_id(). Includes the cross-family
-- isolation checks (security M2). Re-consent after a new policy version is OPEN with compliance-reviewer (skipped test at the end).
begin;
select plan(71);

select has_table('public', 'consent_records', 'STORY-091 consent_records exists');
select has_table('public', 'consent_text_versions', 'STORY-091 consent_text_versions (the published text versions) exists');
select has_column('public', 'consent_records', 'account_id', 'STORY-091 consent_records.account_id');
select has_column('public', 'consent_records', 'subject_profile_id', 'STORY-091 consent_records.subject_profile_id');
select has_column('public', 'consent_records', 'kind', 'STORY-091 consent_records.kind');
select has_column('public', 'consent_records', 'capacity', 'STORY-091 consent_records.capacity');
select has_column('public', 'consent_records', 'text_version', 'STORY-091 consent_records.text_version');
select has_column('public', 'consent_records', 'method', 'STORY-091 consent_records.method');
select has_column('public', 'consent_records', 'evidence_document_id', 'STORY-091 consent_records.evidence_document_id');
select has_column('public', 'consent_records', 'granted_at', 'STORY-091 consent_records.granted_at');
select has_column('public', 'consent_records', 'withdrawn_at', 'STORY-091 consent_records.withdrawn_at');
select has_function('app', 'my_group_id', 'STORY-091 app.my_group_id() exists');
select is(has_function_privilege('anon', 'app.my_group_id()', 'EXECUTE'), false, 'STORY-091 anon cannot execute app.my_group_id()');
select is(has_function_privilege('authenticated', 'app.my_group_id()', 'EXECUTE'), true, 'STORY-091 authenticated can execute app.my_group_id() (policies call it)');
select has_function('public', 'withdraw_my_consent', 'STORY-091 AC5 public.withdraw_my_consent() exists');
select is(has_function_privilege('anon', 'public.withdraw_my_consent()', 'EXECUTE'), false, 'STORY-091 AC5 anon cannot execute withdraw_my_consent()');
select is(has_function_privilege('authenticated', 'public.withdraw_my_consent()', 'EXECUTE'), true, 'STORY-091 AC5 authenticated can execute withdraw_my_consent()');

-- ---------- seed: family G1 (owner O=a1, members a2 sister, a3 brother, all consented) and a second family G2 (a9)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sister@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'brother@example.test'),
  ('00000000-0000-0000-0000-0000000000a9', 'other@example.test');
-- Test helper (rolled back with the test): fills invite_claims.google_sub as 'sub-<local part of the email>' when a seed does not set it,
-- so claim seeds stay short. Real claims get the subject from the verified ID token (prepare-invite).
create function pg_temp.zz_fill_sub() returns trigger language plpgsql as $$ begin new.google_sub := coalesce(new.google_sub, 'sub-' || split_part(new.email, '@', 1)); return new; end $$;
create trigger zz_fill_sub before insert on public.invite_claims for each row execute function pg_temp.zz_fill_sub();
insert into public.consent_text_versions (kind, text_version) values
  ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b'),
  ('privacy_notice', 'privacy-5a5a5a5a'), ('family_visibility', 'family-9f9f9f9f') on conflict do nothing;
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a1', 'Olive Owner'), ('00000000-0000-0000-0000-0000000000a9', 'Other Owner');
insert into public.groups (id, name, created_by) values
  ('00000000-0000-0000-0000-0000000000b1', 'Test family', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', 'Second family', '00000000-0000-0000-0000-0000000000a9');
insert into public.profiles (id, group_id, account_id, full_name) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'Olive Owner'),
  ('00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a9', 'Other Owner'),
  ('00000000-0000-0000-0000-0000000000ca', '00000000-0000-0000-0000-0000000000b2', null, 'Other Child');
insert into public.memberships (account_id, group_id, role, own_profile_id) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner', '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-0000000000b2', 'owner', '00000000-0000-0000-0000-0000000000c9');
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', '2026-12-01 09:00:00+00'),
  ('00000000-0000-0000-0000-0000000000a1', 'family_visibility', 'self', 'family-4e5f6a7b', 'button', '2026-12-01 09:00:00+00'),
  ('00000000-0000-0000-0000-0000000000a9', 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', '2026-12-01 09:00:00+00'),
  ('00000000-0000-0000-0000-0000000000a9', 'family_visibility', 'self', 'family-4e5f6a7b', 'button', '2026-12-01 09:00:00+00');
insert into auth.identities (provider_id, user_id, identity_data, provider)
  select 'sub-' || split_part(email, '@', 1), id, '{}'::jsonb, 'google' from auth.users where email like '%@example.test';
insert into public.invites (id, group_id, token_hash, role, created_by, expires_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-sister', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-brother', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00');
insert into public.invite_claims (email, invite_id, expires_at, display_name) values
  ('sister@example.test', '00000000-0000-0000-0000-0000000000d1', '2026-12-19 12:10:00+00', 'Sita Sister'),
  ('brother@example.test', '00000000-0000-0000-0000-0000000000d2', '2026-12-19 12:10:00+00', 'Bhanu Brother');

-- ---------- AC4 redeem writes the two records with what the user saw
set local role service_role;
select lives_ok($$select public.redeem_invite(sha256(convert_to('tok-sister', 'UTF8')), '00000000-0000-0000-0000-0000000000a2', 'privacy-5a5a5a5a', 'family-9f9f9f9f', 'button', '2026-12-19 12:05:00+00')$$, 'STORY-091 AC4 redeem_invite runs for the sister');
reset role;
update public.consent_text_versions set published_at = now() - interval '1 second' where text_version in ('privacy-5a5a5a5a', 'family-9f9f9f9f');
update public.consent_text_versions set published_at = now() where text_version in ('privacy-0a1b2c3d', 'family-4e5f6a7b');
set local role service_role;
select lives_ok($$select public.redeem_invite(sha256(convert_to('tok-brother', 'UTF8')), '00000000-0000-0000-0000-0000000000a3', 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-19 12:05:00+00')$$, 'STORY-091 AC4 redeem_invite runs for the brother');
reset role;
-- STORY-100 (slice 3, S3-Q8 option A): every account in this test has confirmed an adult date of birth, so the age gate is open for the checks below
update public.profiles set date_of_birth = '1980-01-01' where account_id is not null;
update public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00';
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'), 2, 'STORY-091 AC4 exactly two consent records');
select is((select array_agg(kind order by kind) from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'), array['family_visibility', 'privacy_notice'], 'STORY-091 AC4 only privacy_notice and family_visibility are written (no parental or managed_adult)');
select is((select text_version from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'privacy_notice'), 'privacy-5a5a5a5a', 'STORY-091 AC4 the privacy_notice record holds the text version the user saw');
select is((select text_version from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'family_visibility'), 'family-9f9f9f9f', 'STORY-091 AC4 the family_visibility record holds the text version the user saw');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and capacity = 'self' and method = 'button' and granted_at is not null and withdrawn_at is null and subject_profile_id is null), 2, 'STORY-091 AC4 both are capacity self, method button, granted_at set, not withdrawn');
select ok((select max(granted_at) from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2') = '2026-12-19 12:05:00+00', 'STORY-091 AC4 granted_at is the redeem time (injected clock), not a client value');

-- ---------- column rules
select throws_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'newsletter', 'self', 'privacy-0a1b2c3d', 'button', now())$$, '23514', null, 'STORY-091 an unknown consent kind is rejected');
select throws_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'privacy_notice', 'friend', 'privacy-0a1b2c3d', 'button', now())$$, '23514', null, 'STORY-091 an unknown capacity is rejected');
select throws_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'disclaimer', 'self', 'disclaimer-1a1a1a1a', 'telepathy', now())$$, '23514', null, 'STORY-091 a method outside the allowed list is rejected');
select throws_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'disclaimer', 'self', 'v1', 'button', now())$$, '23514', null, 'STORY-091 a text_version that is not <label>-<hash> is rejected');
select throws_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at, withdrawn_at) values ('00000000-0000-0000-0000-0000000000a2', 'disclaimer', 'self', 'disclaimer-1a1a1a1a', 'button', '2026-12-19 12:00:00+00', '2026-12-19 11:00:00+00')$$, '23514', null, 'STORY-091 withdrawn_at before granted_at is rejected');
select lives_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'disclaimer', 'self', 'disclaimer-1a1a1a1a', 'button', now())$$, 'STORY-090 the disclaimer kind from ADR-003 is accepted');
delete from public.consent_records where kind = 'disclaimer';

-- ---------- AC5 / M3 clients cannot insert, update or delete consent records directly
select is(has_table_privilege('authenticated', 'public.consent_records', 'INSERT, UPDATE, DELETE'), false, 'STORY-091 M3 authenticated has no INSERT, UPDATE or DELETE privilege on consent_records');
select is(has_any_column_privilege('authenticated', 'public.consent_records', 'INSERT, UPDATE'), false, 'STORY-091 M3 authenticated has no column-level INSERT or UPDATE either');
select is(has_table_privilege('anon', 'public.consent_records', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-091 anon has no privilege on consent_records');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select throws_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', now())$$, '42501', null, 'STORY-091 M3 a client cannot insert a consent record for itself');
select throws_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a3', 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', now())$$, '42501', null, 'STORY-091 M3 a client cannot insert a consent record for another account');
do $$ begin delete from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.consent_records set text_version = 'privacy-deadbeef' where account_id = '00000000-0000-0000-0000-0000000000a2'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.consent_records set granted_at = '2020-01-01' where account_id = '00000000-0000-0000-0000-0000000000a2'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.consent_records set withdrawn_at = now() where account_id = '00000000-0000-0000-0000-0000000000a1'; exception when insufficient_privilege then null; end $$;
reset role;
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'), 2, 'STORY-091 AC5 a client cannot delete its own consent records');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and text_version in ('privacy-5a5a5a5a', 'family-9f9f9f9f')), 2, 'STORY-091 AC5 a client cannot rewrite the text version');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and granted_at = '2026-12-19 12:05:00+00'), 2, 'STORY-091 AC5 a client cannot rewrite granted_at');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a1' and withdrawn_at is null), 2, 'STORY-091 AC5 a client cannot withdraw another person''s consent');

-- ---------- who can read the records: the account itself, and the owner of the group, never another family
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select count(*)::int from public.consent_records), 2, 'STORY-091 a member reads only their own two consent records');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}', true);
select is((select count(*)::int from public.consent_records), 6, 'STORY-091 the owner reads the whole family''s consent records (own 2, sister 2, brother 2) and none of the other family''s');
reset role;

-- ---------- AC6 / M2 isolation and consent enforced by RLS
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select app.my_group_id()), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-091 AC6 with both consents my_group_id() is the family');
select is((select count(*)::int from public.profiles), 3, 'STORY-091 AC6 the member reads every profile in the family: owner, sister, brother (positive control)');
select is((select count(*)::int from public.profiles where group_id = '00000000-0000-0000-0000-0000000000b2'), 0, 'STORY-091 M2 the member reads no profile of the second family');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}', true);
select is((select count(*)::int from public.profiles), 3, 'STORY-091 M2 the owner reads exactly 3 profiles, not 6 (own family only)');
select is((select count(*)::int from public.groups), 1, 'STORY-091 M2 the owner sees one group');
do $$ begin insert into public.profiles (group_id, full_name) values ('00000000-0000-0000-0000-0000000000b2', 'Planted'); exception when insufficient_privilege then null; end $$;
reset role;
select is((select count(*)::int from public.profiles where full_name = 'Planted'), 0, 'STORY-091 M2 the owner of one family cannot insert a profile into another');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a9"}', true);
select is((select count(*)::int from public.profiles), 2, 'STORY-091 M2 the second family''s owner reads only the second family (2 profiles)');
select is((select count(*)::int from public.profiles where group_id = '00000000-0000-0000-0000-0000000000b1'), 0, 'STORY-091 M2 and none of the first family');
reset role;

-- a withdrawn consent (simulated by the superuser) hides everything
update public.consent_records set withdrawn_at = '2026-12-19 12:30:00+00' where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'privacy_notice';
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select app.my_group_id()), null, 'STORY-091 AC6 a withdrawn privacy_notice makes my_group_id() null');
select is((select count(*)::int from public.profiles), 0, 'STORY-091 AC6 and every profile is hidden');
select is((select count(*)::int from public.groups), 0, 'STORY-091 AC6 and the group is hidden');
do $$ begin insert into public.profiles (group_id, full_name) values ('00000000-0000-0000-0000-0000000000b1', 'Sneaky'); exception when insufficient_privilege then null; end $$;
reset role;
select is((select count(*)::int from public.profiles where full_name = 'Sneaky'), 0, 'STORY-091 AC6 and no write is accepted');
update public.consent_records set withdrawn_at = null where account_id = '00000000-0000-0000-0000-0000000000a2';
delete from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'family_visibility';
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select app.my_group_id()), null, 'STORY-091 AC6 a missing family_visibility record makes my_group_id() null');
reset role;
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'family_visibility', 'self', 'family-9f9f9f9f', 'button', '2026-12-19 12:05:00+00');

-- ---------- AC5 withdrawal: public.withdraw_my_consent() is the only client path
select is((select count(*)::int from public.consent_records), 8, 'STORY-091 baseline: 8 consent records in total before withdrawal');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select lives_ok($$select public.withdraw_my_consent()$$, 'STORY-091 AC5 a member can withdraw their consent');
reset role;
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and withdrawn_at is not null), 2, 'STORY-091 AC5 both of the member''s records now have withdrawn_at');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and text_version in ('privacy-5a5a5a5a', 'family-9f9f9f9f') and granted_at = '2026-12-19 12:05:00+00'), 2, 'STORY-091 AC5 withdrawal changed nothing but withdrawn_at (text_version, granted_at)');
select is((select count(*)::int from public.consent_records), 8, 'STORY-091 AC5 no row was created or deleted by withdrawal');
select is((select count(*)::int from public.consent_records where account_id <> '00000000-0000-0000-0000-0000000000a2' and withdrawn_at is not null), 0, 'STORY-091 AC5 nobody else''s records (owner, brother, other family) were touched');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select app.my_group_id()), null, 'STORY-091 AC5 after withdrawal my_group_id() is null');
select is((select count(*)::int from public.profiles), 0, 'STORY-091 AC5 after withdrawal the member sees no profile');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a3"}', true);
select is((select count(*)::int from public.profiles where account_id = '00000000-0000-0000-0000-0000000000a2'), 0, 'STORY-091 AC5 other members can no longer read the withdrawer''s profile');
select is((select count(*)::int from public.profiles), 2, 'STORY-091 AC5 other members still read each other (owner and brother)');
reset role;
update public.consent_records set withdrawn_at = '2026-12-19 13:00:00+00' where account_id = '00000000-0000-0000-0000-0000000000a2';
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select lives_ok($$select public.withdraw_my_consent()$$, 'STORY-091 AC5 a second call is harmless');
reset role;
select is((select count(distinct withdrawn_at)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and withdrawn_at = '2026-12-19 13:00:00+00'), 1, 'STORY-091 AC5 a second call changes nothing (the earlier withdrawn_at is kept)');
-- the owner, with other members present, must transfer ownership first (OD-010)
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}', true);
select throws_ok($$select public.withdraw_my_consent()$$, 'P0001', 'owner_must_transfer', 'STORY-091 AC5 an owner with other members present is refused (transfer ownership first, OD-010)');
reset role;
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a1' and withdrawn_at is null), 2, 'STORY-091 AC5 the refused owner''s records are unchanged');
-- a caller with no consent records or no auth identity
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select public.withdraw_my_consent()$$, '42501', null, 'STORY-091 AC5 anon cannot call withdraw_my_consent()');
reset role;

select skip('STORY-091 OPEN (compliance-reviewer): whether a new policy version forces re-consent; add the test when decided', 1);

select * from finish();
rollback;
