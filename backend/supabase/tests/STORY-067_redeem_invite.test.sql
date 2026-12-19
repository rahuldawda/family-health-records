-- STORY-067 AC3, AC5, AC8, AC9 (and AC6's state check, STORY-086 AC8 owner bootstrap) at the database level:
-- public.redeem_invite is the one transaction that turns a live claim into an account, own profile, membership and
-- consent records and marks the invite used. Contract: docs/testing/SLICE2_ACCEPTANCE.md section 4.
-- AC12 (activity_log `join`) is deferred to slice 3 with the activity log; see the acceptance doc.
begin;
select plan(44);

select has_function('public', 'redeem_invite', array['bytea', 'uuid', 'text', 'text', 'text', 'text', 'timestamp with time zone'], 'STORY-067 public.redeem_invite exists');
select is(has_function_privilege('anon', 'public.redeem_invite(bytea,uuid,text,text,text,text,timestamptz)', 'EXECUTE'), false, 'STORY-067 anon cannot execute redeem_invite');
select is(has_function_privilege('authenticated', 'public.redeem_invite(bytea,uuid,text,text,text,text,timestamptz)', 'EXECUTE'), false, 'STORY-067 authenticated cannot execute redeem_invite (only the Edge Function, as service_role, can)');
select is(has_function_privilege('service_role', 'public.redeem_invite(bytea,uuid,text,text,text,text,timestamptz)', 'EXECUTE'), true, 'STORY-067 service_role can execute redeem_invite');

-- ---------- seed: an owner with a family, two invitees with live claims
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sister@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'brother@example.test'),
  ('00000000-0000-0000-0000-0000000000a4', 'late@example.test'),
  ('00000000-0000-0000-0000-0000000000a5', 'cousin@example.test');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b1', 'Test family', '00000000-0000-0000-0000-0000000000a1');
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner', '00000000-0000-0000-0000-0000000000c1');
insert into public.invites (id, group_id, token_hash, role, created_by, expires_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-member', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-caregiver', 'UTF8')), 'caregiver', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-expired', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-19 12:00:00+00'),
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-second', 'UTF8')), 'viewer', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-owner-dup', 'UTF8')), 'owner', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-other', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00');
-- claims made at 12:00:00, valid until 12:10:00
insert into public.invite_claims (email, invite_id, expires_at, display_name) values
  ('sister@example.test', '00000000-0000-0000-0000-0000000000d1', '2026-12-19 12:10:00+00', 'Sita Sister'),
  ('brother@example.test', '00000000-0000-0000-0000-0000000000d2', '2026-12-19 12:10:00+00', 'Bhanu Brother'),
  ('late@example.test', '00000000-0000-0000-0000-0000000000d4', '2026-12-19 12:10:00+00', 'Late Person'),
  ('cousin@example.test', '00000000-0000-0000-0000-0000000000d5', '2026-12-19 12:10:00+00', 'Cousin Owner');

set local role service_role;

-- ---------- AC3 happy path: one call creates everything
select is(
  public.redeem_invite(sha256(convert_to('tok-member', 'UTF8')), '00000000-0000-0000-0000-0000000000a2', 'sister@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00'),
  '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-067 AC3 redeem_invite returns the group id');
reset role;
select is((select display_name from public.accounts where id = '00000000-0000-0000-0000-0000000000a2'), 'Sita Sister', 'STORY-067 AC3 the account exists, named from the claim (the Google name)');
select is((select count(*)::int from public.profiles where account_id = '00000000-0000-0000-0000-0000000000a2' and group_id = '00000000-0000-0000-0000-0000000000b1' and full_name = 'Sita Sister'), 1, 'STORY-067 AC3 one own profile was created in the invite''s group');
select is((select role from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a2'), 'member', 'STORY-067 AC3 the membership has the role the invite carries (not a client-supplied role)');
select is((select m.own_profile_id from public.memberships m where m.account_id = '00000000-0000-0000-0000-0000000000a2'), (select p.id from public.profiles p where p.account_id = '00000000-0000-0000-0000-0000000000a2'), 'STORY-067 AC3 the membership points at the new own profile');
select is((select group_id from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a2'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-067 AC3 the membership is in the invite''s group');
select isnt((select used_at from public.invites where id = '00000000-0000-0000-0000-0000000000d1'), null, 'STORY-067 AC3 the invite is marked used');
select is((select used_by from public.invites where id = '00000000-0000-0000-0000-0000000000d1'), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-067 AC3 the invite records who used it');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'), 2, 'STORY-067 AC3 two consent records were written in the same call');
select is(app.has_live_claim('sister@example.test', '2026-12-19 12:06:00+00'), false, 'STORY-067 AC3 the claim is consumed: it cannot be used a second time');

-- ---------- role comes from the invite
set local role service_role;
select lives_ok($$select public.redeem_invite(sha256(convert_to('tok-caregiver', 'UTF8')), '00000000-0000-0000-0000-0000000000a3', 'brother@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'STORY-067 AC3 a caregiver invite can be redeemed');
reset role;
select is((select role from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a3'), 'caregiver', 'STORY-067 AC3 a caregiver invite gives the caregiver role');

-- ---------- AC5 an invite already used (checked before the claim)
set local role service_role;
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-member', 'UTF8')), '00000000-0000-0000-0000-0000000000a4', 'late@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'invite_used', 'STORY-067 AC5 redeeming a used invite fails with invite_used');
reset role;
select is((select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-067 AC5 the failed redeem created no account');
select is((select count(*)::int from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-067 AC5 the failed redeem created no membership');

-- ---------- AC7 unknown token, expired invite
set local role service_role;
select throws_ok($$select public.redeem_invite(sha256(convert_to('no-such-token', 'UTF8')), '00000000-0000-0000-0000-0000000000a4', 'late@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'invite_unusable', 'STORY-067 AC7 an unknown token fails with invite_unusable');
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-expired', 'UTF8')), '00000000-0000-0000-0000-0000000000a4', 'late@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'invite_expired', 'STORY-067 AC4 an expired invite fails with invite_expired');
reset role;

-- ---------- AC8 claim too old, or no claim at all (late@ holds a claim for invite d4 made at 12:00:00)
set local role service_role;
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-second', 'UTF8')), '00000000-0000-0000-0000-0000000000a4', 'late@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:10:01+00')$$, 'P0001', 'claim_expired', 'STORY-067 AC8 a claim 10 minutes + 1 second old is refused with claim_expired');
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-second', 'UTF8')), '00000000-0000-0000-0000-0000000000a4', 'nobody@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'claim_expired', 'STORY-067 AC8 an email with no claim cannot redeem a valid invite');
-- A claim is bound to one invite: late@'s claim is for d4, so it cannot be spent on the unused invite d6.
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-other', 'UTF8')), '00000000-0000-0000-0000-0000000000a4', 'late@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'claim_expired', 'STORY-067 a claim for one invite cannot redeem another');
reset role;
select is((select used_at from public.invites where id = '00000000-0000-0000-0000-0000000000d6'), null, 'STORY-067 the other invite stays unused after that refusal');
select is((select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-067 AC8 none of the refusals created an account');

-- ---------- AC9 already a member: one group per person
insert into public.invite_claims (email, invite_id, expires_at, display_name) values ('sister@example.test', '00000000-0000-0000-0000-0000000000d4', '2026-12-19 12:10:00+00', 'Sita Sister');
set local role service_role;
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-second', 'UTF8')), '00000000-0000-0000-0000-0000000000a2', 'sister@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'already_member', 'STORY-067 AC9 a person already in a family cannot redeem another invite');
reset role;
select is((select used_at from public.invites where id = '00000000-0000-0000-0000-0000000000d4'), null, 'STORY-067 AC9 the invite stays unused');
select is((select count(*)::int from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a2'), 1, 'STORY-067 AC9 still exactly one membership');

-- ---------- atomicity: consent is part of the same transaction (STORY-091 edge: nothing is stored if redeem fails)
set local role service_role;
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-second', 'UTF8')), '00000000-0000-0000-0000-0000000000a4', 'late@example.test', 'privacy-v1', null, 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'consent_missing', 'STORY-091 a missing family-visibility text version fails with consent_missing');
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-second', 'UTF8')), '00000000-0000-0000-0000-0000000000a4', 'late@example.test', '', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'consent_missing', 'STORY-091 an empty privacy text version fails with consent_missing');
reset role;
select is((select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-091 after a consent failure there is no account');
select is((select count(*)::int from public.profiles where account_id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-091 after a consent failure there is no profile');
select is((select count(*)::int from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-091 after a consent failure there is no membership');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a4'), 0, 'STORY-091 after a consent failure there is no consent record');
select is((select used_at from public.invites where id = '00000000-0000-0000-0000-0000000000d4'), null, 'STORY-091 after a consent failure the invite is still unused');
select is(app.has_live_claim('late@example.test', '2026-12-19 12:06:00+00'), true, 'STORY-091 after a consent failure the claim is still live, so the user can retry within 10 minutes');

-- ---------- STORY-086 AC8: an owner invite is only for a family that has no owner (the bootstrap path)
set local role service_role;
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-owner-dup', 'UTF8')), '00000000-0000-0000-0000-0000000000a5', 'cousin@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', null, 'STORY-086 AC8 an owner invite for a family that already has an owner is refused (one owner per group)');
reset role;
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b1' and role = 'owner'), 1, 'STORY-086 AC8 still exactly one owner');

-- bootstrap: a family with a pre-made owner profile and no members yet
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b9', 'Bootstrap family', null);
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000c9', '00000000-0000-0000-0000-0000000000b9', null, 'Founder');
insert into public.invites (id, group_id, token_hash, role, claim_profile_id, expires_at) values ('00000000-0000-0000-0000-0000000000d9', '00000000-0000-0000-0000-0000000000b9', sha256(convert_to('tok-bootstrap', 'UTF8')), 'owner', '00000000-0000-0000-0000-0000000000c9', '2026-12-26 10:00:00+00');
update public.invite_claims set invite_id = '00000000-0000-0000-0000-0000000000d9' where email = 'cousin@example.test';
set local role service_role;
select lives_ok($$select public.redeem_invite(sha256(convert_to('tok-bootstrap', 'UTF8')), '00000000-0000-0000-0000-0000000000a5', 'cousin@example.test', 'privacy-v1', 'family-v1', 'button', '2026-12-19 12:05:00+00')$$, 'STORY-086 AC8 the bootstrap owner invite is redeemed through the same path');
reset role;
select is((select role from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a5'), 'owner', 'STORY-086 AC8 the redeemer becomes the owner');
select is((select own_profile_id from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a5'), '00000000-0000-0000-0000-0000000000c9'::uuid, 'STORY-086 AC8 the pre-made profile is linked as their own profile (handover, not a duplicate)');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c9'), '00000000-0000-0000-0000-0000000000a5'::uuid, 'STORY-086 AC8 that profile now belongs to the new account');
select is((select count(*)::int from public.profiles where group_id = '00000000-0000-0000-0000-0000000000b9'), 1, 'STORY-086 AC8 no second profile was created for them');

select * from finish();
rollback;
