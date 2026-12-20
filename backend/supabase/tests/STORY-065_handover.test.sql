-- STORY-065 AC1-AC7 and AC9 at the database level: handing a managed adult's profile over to the person when they sign up. Contract:
-- docs/testing/SLICE3_ACCEPTANCE.md section 3.7. Uses the shared fixture (P_X is a managed adult with live consent, born 1950-03-12).
-- create_invite (STORY-066) takes p_claim_profile_id; on top of the checks of STORY-066 it raises, in this order, after adult_not_confirmed:
--   handover_invalid (the profile does not exist, is in another group, or already has an account), under_18 (its date of birth is under 18 in Asia/Kolkata at p_now).
-- redeem_invite (slice 2, amended in this PR) for an invite with a claimed profile additionally raises under_18 when the profile's date of birth is under 18
-- at p_now (after handover_invalid; no account, membership or consent record is created and the profile stays managed), and on success writes, besides the
-- `join` entry, one `handover` entry: actor = the new account, group, profile_id = the claimed profile, invite_id; every other column empty.
begin;
select plan(59);
\ir fixtures/rls_fixture.psql

create function pg_temp.msg(q text) returns text language plpgsql as $$ declare m text; begin execute q; return 'no error'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.h(t text) returns bytea language sql as $$ select sha256(convert_to(t, 'UTF8')) $$;
create function pg_temp.jid(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000001' || lpad(to_hex(n), 2, '0'))::uuid $$;
-- the owner creates a handover invite for a profile: returns the error code or 'no error'
create function pg_temp.invite_msg(p_actor uuid, p_group uuid, p_tok text, p_role text, p_profile uuid, p_now timestamptz default '2026-12-20 10:00:00+00') returns text language plpgsql as $$
declare m text; begin set local role service_role; perform public.create_invite(p_actor, p_group, pg_temp.h(p_tok), p_role, true, p_profile, p_now); reset role; return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
-- a person with a Google sign-in and a live claim for an existing invite token, who then redeems it at p_now: returns the error code or 'no error'
create function pg_temp.redeem_msg(n int, p_tok text, p_now timestamptz default '2026-12-20 12:00:00+00') returns text language plpgsql as $$
declare v_email text := 'joiner' || n || '@example.test'; v_inv uuid; m text;
begin
  insert into auth.users (id, email) values (pg_temp.jid(n), v_email);
  insert into auth.identities (provider_id, user_id, identity_data, provider) values ('sub-joiner' || n, pg_temp.jid(n), '{}'::jsonb, 'google');
  select id into v_inv from public.invites where token_hash = pg_temp.h(p_tok);
  insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) values (v_email, v_inv, p_now + interval '5 minutes', 'Google Name ' || n, 'sub-joiner' || n);
  begin
    perform public.redeem_invite(pg_temp.h(p_tok), pg_temp.jid(n), 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', p_now);
    return 'no error';
  exception when others then get stacked diagnostics m = message_text; return m;
  end;
end $$;

select has_function('public', 'create_invite', array['uuid', 'uuid', 'bytea', 'text', 'boolean', 'uuid', 'timestamp with time zone'], 'STORY-065 create_invite takes the claimed profile');

-- ---------- AC1 the owner creates an invite "for P_X": the row stores claim_profile_id
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho1', 'member', '00000000-0000-0000-0000-0000000000c7'), 'no error', 'STORY-065 AC1 the owner creates a handover invite for P_X');
select is((select claim_profile_id from public.invites where token_hash = pg_temp.h('ho1')), '00000000-0000-0000-0000-0000000000c7'::uuid, 'STORY-065 AC1 the invite row stores claim_profile_id = P_X');
select is((select role || ',' || created_by::text from public.invites where token_hash = pg_temp.h('ho1')), 'member,00000000-0000-0000-0000-0000000000a1', 'STORY-065 AC1 with the role the owner chose and the owner as creator');
select is((select count(*)::int from public.activity_log where action = 'invite'), 1, 'STORY-065 AC1 one invite entry is written, as for any invite');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'ho-c', 'member', '00000000-0000-0000-0000-0000000000c7'), 'forbidden', 'STORY-065 AC1 a caregiver cannot create a handover invite (STORY-066 cell 9)');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', 'ho-m', 'member', '00000000-0000-0000-0000-0000000000c7'), 'forbidden', 'STORY-065 AC1 nor a member');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000b1', 'ho-v', 'member', '00000000-0000-0000-0000-0000000000c7'), 'forbidden', 'STORY-065 AC1 nor a viewer');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b1', 'ho-x', 'member', '00000000-0000-0000-0000-0000000000c7'), 'not_found', 'STORY-065 AC1 the owner of another family gets not_found');
select is((select count(*)::int from public.invites where claim_profile_id is not null), 1, 'STORY-065 AC1 only the owner''s invite exists');

-- ---------- AC5 the profile must be a managed person with no account, in the owner's family
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-acct', 'member', '00000000-0000-0000-0000-0000000000c2'), 'handover_invalid', 'STORY-065 AC5 a profile that already has an account (P_C) is refused');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-own', 'member', '00000000-0000-0000-0000-0000000000c1'), 'handover_invalid', 'STORY-065 AC5 the owner''s own profile is refused');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-other', 'member', '00000000-0000-0000-0000-0000000000c5'), 'handover_invalid', 'STORY-065 AC5 a profile of another family is refused');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-none', 'member', '00000000-0000-0000-0000-0000000000f9'), 'handover_invalid', 'STORY-065 AC5 a profile that does not exist is refused with the same code');
select is((select count(*)::int from public.invites where claim_profile_id is not null), 1, 'STORY-065 AC5 no invite row was written by any of those');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-owner-role', 'owner', '00000000-0000-0000-0000-0000000000c7'), 'invalid_role', 'STORY-065 a handover invite is never an owner invite either (STORY-066 AC4)');

-- ---------- AC9 under 18: no handover invite for a child
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-k', 'member', '00000000-0000-0000-0000-0000000000ca'), 'under_18', 'STORY-065 AC9 a handover invite for an approved child (P_K2) is refused');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-k2', 'member', '00000000-0000-0000-0000-0000000000c9'), 'under_18', 'STORY-065 AC9 and for a child waiting for approval (P_K)');
select is((select count(*)::int from public.invites where token_hash in (pg_temp.h('ho-k'), pg_temp.h('ho-k2'))), 0, 'STORY-065 AC9 no invite row is written');
insert into public.profiles (id, group_id, full_name, date_of_birth, managed_by, relationship) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', 'Eighteen Today', '2008-12-21', '00000000-0000-0000-0000-0000000000a2', 'other'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000b1', 'Eighteen Tomorrow', '2008-12-22', '00000000-0000-0000-0000-0000000000a2', 'other');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-b1', 'member', '00000000-0000-0000-0000-0000000000f1', '2026-12-20 18:30:00+00'), 'no error', 'STORY-065 AC9 S3-Q2 a profile whose 18th birthday is today in India (18:30 UTC on the 20th is the 21st there) is accepted');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-b2', 'member', '00000000-0000-0000-0000-0000000000f2', '2026-12-20 18:30:00+00'), 'under_18', 'STORY-065 AC9 and one whose 18th birthday is tomorrow is refused');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-b3', 'member', '00000000-0000-0000-0000-0000000000f1', '2026-12-20 18:29:59+00'), 'under_18', 'STORY-065 AC9 one second earlier the same profile is still a child');

-- STORY-101 H2: a handover invite for a profile whose managed consent is withdrawn (P_Y in the fixture) is refused, and writes nothing
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-withdrawn', 'member', '00000000-0000-0000-0000-0000000000c8'), 'handover_invalid', 'STORY-101 H2 a handover invite for a withdrawn profile (P_Y) is refused with handover_invalid');
update public.consent_records set withdrawn_at = null where subject_profile_id = '00000000-0000-0000-0000-0000000000c8';  -- P_Y's consent is live again for the rest of this file (H2: a withdrawn profile cannot be handed over)
-- a handover invite created earlier for a profile found under 18 at redeem time (its date of birth was edited since)
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-late', 'member', '00000000-0000-0000-0000-0000000000c8'), 'no error', 'STORY-065 AC9 setup: an invite for P_Y (an adult when created)');
update public.profiles set date_of_birth = '2015-05-05' where id = '00000000-0000-0000-0000-0000000000c8';
select is(pg_temp.redeem_msg(1, 'ho-late'), 'under_18', 'STORY-065 AC9 redeem refuses it when the profile is now under 18');
select is((select count(*)::int from public.accounts where id = pg_temp.jid(1)), 0, 'STORY-065 AC9 no account is created');
select is((select count(*)::int from public.memberships where account_id = pg_temp.jid(1)), 0, 'STORY-065 AC9 no membership');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.jid(1)), 0, 'STORY-065 AC9 no consent record');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c8'), null, 'STORY-065 AC9 the profile stays managed (no account)');
select is((select managed_by from public.profiles where id = '00000000-0000-0000-0000-0000000000c8'), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-065 AC9 and keeps its manager');
select is((select count(*)::int from public.activity_log where action in ('join', 'handover')), 0, 'STORY-065 AC9 and nothing was logged as joined or handed over');
update public.profiles set date_of_birth = '1952-11-30' where id = '00000000-0000-0000-0000-0000000000c8';

-- ---------- AC6 expired or used handover invites fail exactly as in STORY-067
insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by, expires_at) values
  ('00000000-0000-0000-0000-0000000000d7', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('ho-expired'), 'member', '00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000a1', '2026-12-19 10:00:00+00');
select is(pg_temp.redeem_msg(2, 'ho-expired'), 'invite_expired', 'STORY-065 AC6 an expired handover invite fails with invite_expired');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'), null, 'STORY-065 AC6 and P_X stays managed');
select is((select count(*)::int from public.accounts where id = pg_temp.jid(2)), 0, 'STORY-065 AC6 and no account exists');

-- ---------- AC2 AC3 AC4 AC7 the handover itself
insert into public.activity_log (id, group_id, actor_account_id, action, profile_id, at) values ('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', 'invite', '00000000-0000-0000-0000-0000000000c7', '2026-12-10 10:00:00+00');
create temp table _x_before as select
  (select count(*)::int from public.profiles where group_id = '00000000-0000-0000-0000-0000000000b1') as profiles,
  (select string_agg(id::text, ',' order by id) from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7') as consent_ids,
  (select row_to_json(l)::text from public.activity_log l where id = '00000000-0000-0000-0000-0000000001a1') as log_row,
  (select full_name || date_of_birth::text || relationship || managed_by::text from public.profiles where id = '00000000-0000-0000-0000-0000000000c7') as fields;
select is(pg_temp.redeem_msg(3, 'ho1'), 'no error', 'STORY-065 AC2 the new account redeems the handover invite');
select is((select own_profile_id from public.memberships where account_id = pg_temp.jid(3)), '00000000-0000-0000-0000-0000000000c7'::uuid, 'STORY-065 AC2 their membership''s own profile is P_X');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'), pg_temp.jid(3), 'STORY-065 AC2 P_X now has the new account');
select is((select count(*)::int from public.profiles where group_id = '00000000-0000-0000-0000-0000000000b1') = (select profiles from _x_before), true, 'STORY-065 AC2 no new profile was created');
select is((select count(*)::int from public.profiles where account_id = pg_temp.jid(3)), 1, 'STORY-065 AC2 exactly one profile is theirs');
select is((select role from public.memberships where account_id = pg_temp.jid(3)), 'member', 'STORY-065 AC4 their role is the one the owner chose on the invite');
select is((select managed_by from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-065 AC4 managed_by is kept as history');
select is((select string_agg(id::text, ',' order by id) from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000c7' and kind = 'managed_adult') = (select consent_ids from _x_before), true, 'STORY-065 AC3 the earlier managed_adult consent record is the same row (same id)');
select is((select row_to_json(l)::text from public.activity_log l where id = '00000000-0000-0000-0000-0000000001a1') = (select log_row from _x_before), true, 'STORY-065 AC3 the earlier activity entry about the profile is untouched');
select is((select full_name || date_of_birth::text || relationship || managed_by::text from public.profiles where id = '00000000-0000-0000-0000-0000000000c7') = (select fields from _x_before), true, 'STORY-065 AC3 the profile''s id, name, date of birth, relationship and manager are unchanged by the handover itself');
select is((select count(*)::int from public.activity_log where action = 'handover'), 1, 'STORY-065 AC7 one handover entry is written');
select is((select count(*)::int from public.activity_log where action = 'handover' and actor_account_id = pg_temp.jid(3) and group_id = '00000000-0000-0000-0000-0000000000b1' and profile_id = '00000000-0000-0000-0000-0000000000c7' and invite_id = (select id from public.invites where token_hash = pg_temp.h('ho1')) and at = '2026-12-20 12:00:00+00' and target_account_id is null and document_id is null and old_role is null and new_role is null), 1, 'STORY-065 AC7 with the actor, group, profile, invite and time, and nothing else');
select is((select count(*)::int from public.activity_log where action = 'join' and actor_account_id = pg_temp.jid(3)), 1, 'STORY-065 AC7 and the usual join entry too (two entries: "joined" and "took over their own profile")');
select is((select count(*)::int from public.activity_log a, json_each_text(row_to_json(a)) kv where a.action = 'handover' and kv.value is not null and kv.value !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and kv.value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(\+[0-9]{2}:[0-9]{2}|Z)$' and kv.value <> 'handover'), 0, 'STORY-070 AC12 the handover entry holds ids, the action and the time only: no name, no email, no date of birth');
select is((select used_by from public.invites where token_hash = pg_temp.h('ho1')), pg_temp.jid(3), 'STORY-065 AC2 the invite is marked used by the new account');
-- the person is now a normal account: the age gate applies (STORY-100 AC11) and the creator's special reading right is gone
select is((select used_at from public.invites where token_hash = pg_temp.h('ho1')), '2026-12-20 12:00:00+00'::timestamptz, 'STORY-065 AC2 the handover invite is used (so it cannot be used a second time)');
select is(pg_temp.redeem_msg(4, 'ho1', '2026-12-20 12:01:00+00'), 'invite_used', 'STORY-065 AC6 a used handover invite fails with invite_used');
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-again', 'member', '00000000-0000-0000-0000-0000000000c7'), 'handover_invalid', 'STORY-065 AC5 a second handover invite for the same person is refused now that P_X has an account');
update public.accounts set age_confirmed_at = '2026-12-20 12:05:00+00' where id = pg_temp.jid(3);
create function pg_temp.sees(p_account uuid, p_profile uuid) returns int language plpgsql as $$ declare r int; begin perform pg_temp.act(p_account); select count(*)::int into r from public.profiles where id = p_profile; reset role; return r; end $$;
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7'), 1, 'STORY-065 AC4 once confirmed, other members read the person as a member with a login');
update public.consent_records set withdrawn_at = '2026-12-21 10:00:00+00' where account_id = pg_temp.jid(3) and kind = 'family_visibility';
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7'), 0, 'STORY-065 AC4 if the new account withdraws their consent, members stop seeing the profile');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c7'), 0, 'STORY-065 AC4 and so does the caregiver who managed it: managed_by grants nothing beyond the caregiver''s own role');

-- ---------- AC2 / AC4 the other roles come from the invite too
select is(pg_temp.invite_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'ho-viewer', 'viewer', '00000000-0000-0000-0000-0000000000c8'), 'no error', 'STORY-065 AC4 setup: a viewer handover for P_Y');
select is(pg_temp.redeem_msg(5, 'ho-viewer', '2026-12-20 13:00:00+00'), 'no error', 'STORY-065 AC4 redeemed');
select is((select role from public.memberships where account_id = pg_temp.jid(5)), 'viewer', 'STORY-065 AC4 the role is viewer, as chosen by the owner');
select is((select own_profile_id from public.memberships where account_id = pg_temp.jid(5)), '00000000-0000-0000-0000-0000000000c8'::uuid, 'STORY-065 AC2 and the own profile is P_Y');

select * from finish();
rollback;
