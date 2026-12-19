-- STORY-091 AC4, AC5, AC6 (docs/testing/SLICE2_ACCEPTANCE.md section 4): consent records written by redeem, protected from clients,
-- and enforced by RLS through app.my_group_id(). The withdrawal path (setting withdrawn_at as a client) is OPEN with
-- compliance-reviewer (STORY-091 AC5, "Out of scope"), so withdrawal is simulated here by the superuser and the client
-- withdrawal call is not tested yet.
begin;
select plan(39);

select has_table('public', 'consent_records', 'STORY-091 consent_records exists');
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

-- ---------- seed: family G1 with owner O (consented) and member M, both with a profile
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sister@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'brother@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b1', 'Test family', '00000000-0000-0000-0000-0000000000a1');
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner', '00000000-0000-0000-0000-0000000000c1');
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'privacy_notice', 'self', 'privacy-v1', 'button', '2026-12-01 09:00:00+00'),
  ('00000000-0000-0000-0000-0000000000a1', 'family_visibility', 'self', 'family-v1', 'button', '2026-12-01 09:00:00+00');
insert into public.invites (id, group_id, token_hash, role, created_by, expires_at) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-member', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00');
insert into public.invite_claims (email, invite_id, expires_at, display_name) values ('sister@example.test', '00000000-0000-0000-0000-0000000000d1', '2026-12-19 12:10:00+00', 'Sita Sister');

-- ---------- AC4 redeem writes the two records with what the user saw
set local role service_role;
select lives_ok($$select public.redeem_invite(sha256(convert_to('tok-member', 'UTF8')), '00000000-0000-0000-0000-0000000000a2', 'sister@example.test', 'privacy-v7', 'family-v9', 'button', '2026-12-19 12:05:00+00')$$, 'STORY-091 AC4 redeem_invite runs');
reset role;
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'), 2, 'STORY-091 AC4 exactly two consent records');
select is((select text_version from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'privacy_notice'), 'privacy-v7', 'STORY-091 AC4 the privacy_notice record holds the text version the user saw');
select is((select text_version from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'family_visibility'), 'family-v9', 'STORY-091 AC4 the family_visibility record holds the text version the user saw');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and capacity = 'self' and method = 'button' and granted_at is not null and withdrawn_at is null and subject_profile_id is null), 2, 'STORY-091 AC4 both are capacity self, method button, granted_at set, not withdrawn');
select ok((select max(granted_at) from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2') = '2026-12-19 12:05:00+00', 'STORY-091 AC4 granted_at is the redeem time (injected clock), not a client value');

-- ---------- column rules
select throws_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'newsletter', 'self', 'x', 'button', now())$$, '23514', null, 'STORY-091 an unknown consent kind is rejected');
select throws_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'privacy_notice', 'friend', 'x', 'button', now())$$, '23514', null, 'STORY-091 an unknown capacity is rejected');
select lives_ok($$insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a2', 'disclaimer', 'self', 'disclaimer-v1', 'button', now())$$, 'STORY-090 the disclaimer kind from ADR-003 is accepted');
delete from public.consent_records where kind = 'disclaimer';

-- ---------- AC5 clients cannot update or delete consent records
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
do $$ begin delete from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.consent_records set text_version = 'forged' where account_id = '00000000-0000-0000-0000-0000000000a2'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.consent_records set granted_at = '2020-01-01' where account_id = '00000000-0000-0000-0000-0000000000a2'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.consent_records set account_id = '00000000-0000-0000-0000-0000000000a1' where account_id = '00000000-0000-0000-0000-0000000000a2'; exception when insufficient_privilege then null; end $$;
do $$ begin update public.consent_records set withdrawn_at = now() where account_id = '00000000-0000-0000-0000-0000000000a1'; exception when insufficient_privilege then null; end $$;
reset role;
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'), 2, 'STORY-091 AC5 a client cannot delete its own consent records');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and text_version in ('privacy-v7', 'family-v9')), 2, 'STORY-091 AC5 a client cannot rewrite the text version');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and granted_at = '2026-12-19 12:05:00+00'), 2, 'STORY-091 AC5 a client cannot rewrite granted_at');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a1'), 2, 'STORY-091 AC5 a client cannot move a record to another account');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a1' and withdrawn_at is null), 2, 'STORY-091 AC5 a client cannot withdraw another person''s consent');

-- ---------- who can read the records: the account itself, and the owner of the group
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select count(*)::int from public.consent_records), 2, 'STORY-091 a member reads only their own two consent records');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}', true);
select is((select count(*)::int from public.consent_records), 4, 'STORY-091 the owner reads the whole family''s consent records');
reset role;

-- ---------- AC6 consent is enforced by RLS: my_group_id() is null without both live consents
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select app.my_group_id()), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-091 AC6 with both consents my_group_id() is the family');
select is((select count(*)::int from public.profiles), 2, 'STORY-091 AC6 with both consents the member reads every profile in the family (positive control)');
reset role;

update public.consent_records set withdrawn_at = '2026-12-19 12:30:00+00' where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'privacy_notice';
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select app.my_group_id()), null, 'STORY-091 AC6 a withdrawn privacy_notice makes my_group_id() null');
select is((select count(*)::int from public.profiles), 0, 'STORY-091 AC6 and then every profile is hidden');
select is((select count(*)::int from public.groups), 0, 'STORY-091 AC6 and the group is hidden');
do $$ begin insert into public.profiles (group_id, full_name) values ('00000000-0000-0000-0000-0000000000b1', 'Sneaky'); exception when insufficient_privilege then null; end $$;
reset role;
select is((select count(*)::int from public.profiles where full_name = 'Sneaky'), 0, 'STORY-091 AC6 and no write is accepted');

update public.consent_records set withdrawn_at = null where account_id = '00000000-0000-0000-0000-0000000000a2';
delete from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2' and kind = 'family_visibility';
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select app.my_group_id()), null, 'STORY-091 AC6 a missing family_visibility record makes my_group_id() null');
select is((select count(*)::int from public.profiles), 0, 'STORY-091 AC6 and every profile is hidden');
reset role;

-- A member with no consent rows at all (never consented) and a stranger with no membership
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a3"}', true);
select is((select app.my_group_id()), null, 'STORY-091 AC6 an auth user with no membership has no group');
reset role;

-- The owner is unaffected by the member's missing consent.
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1"}', true);
select is((select app.my_group_id()), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-091 AC6 the owner, who consented, still has the group');
reset role;

select * from finish();
rollback;
