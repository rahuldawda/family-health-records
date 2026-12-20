-- STORY-100 AC11 with AC8, decision B (compliance, 20 Dec 2026): a handed-over person who corrects their date of birth to under 18 at FS-1.
-- The new account is deleted as in AC8 and the typed date is discarded, but the MANAGED PROFILE is detached, not deleted: account_id goes back to null,
-- the profile keeps its saved name, date of birth, relationship and manager, its earlier managed_adult consent record stays exactly as it was, it stays
-- visible to the family, and nothing about the refusal (the typed date, an under-18 flag, the email) is written to the profile, the log or the invite.
-- Also (compliance, same day): the 18th birthday of a 29 February birth is 1 March, pinned at 28 February and 1 March in every function that decides
-- it: save_about_you (STORY-100_age_gate.test.sql), create_managed_profile and create_invite for a handover (here).
-- Contract: docs/testing/SLICE3_ACCEPTANCE.md sections 3.5 and 7 (question 1, answered B). Uses the shared fixture.
begin;
select plan(45);
\ir fixtures/rls_fixture.psql

create function pg_temp.msg(q text) returns text language plpgsql as $$ declare m text; begin execute q; return 'no error'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.jid(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000001' || lpad(to_hex(n), 2, '0'))::uuid $$;
create function pg_temp.iid(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000002' || lpad(to_hex(n), 2, '0'))::uuid $$;
create function pg_temp.joiner(n int, p_name text, p_claim_profile uuid) returns uuid language plpgsql as $$
declare v_id uuid := pg_temp.jid(n); v_inv uuid := pg_temp.iid(n); v_email text := 'joiner' || n || '@example.test';
begin
  insert into auth.users (id, email) values (v_id, v_email);
  insert into auth.identities (provider_id, user_id, identity_data, provider) values ('sub-joiner' || n, v_id, '{}'::jsonb, 'google');
  insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by, expires_at) values (v_inv, '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-joiner' || n, 'UTF8')), 'member', p_claim_profile, '00000000-0000-0000-0000-0000000000a1', '2026-12-27 10:00:00+00');
  insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) values (v_email, v_inv, '2026-12-20 10:10:00+00', p_name, 'sub-joiner' || n);
  perform public.redeem_invite(sha256(convert_to('tok-joiner' || n, 'UTF8')), v_id, 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-20 10:00:00+00');
  return v_id;
end $$;
create function pg_temp.save(n int, p_name text, p_dob date, p_now timestamptz default '2026-12-20 12:00:00+00') returns text language plpgsql as $$ declare r text; begin set local role service_role; r := public.save_about_you(pg_temp.jid(n), p_name, p_dob, p_now); reset role; return r; end $$;
create function pg_temp.sees(p_account uuid, p_profile uuid) returns int language plpgsql as $$ declare r int; begin perform pg_temp.act(p_account); select count(*)::int into r from public.profiles where id = p_profile; reset role; return r; end $$;
create function pg_temp.mentions(p_text text) returns text language sql as $$
  select coalesce(string_agg(c.relname, ',' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and query_to_xml(format('select * from public.%I', c.relname), false, true, '')::text like '%' || p_text || '%' $$;
create function pg_temp.mk_msg(p_actor uuid, p_name text, p_dob date, p_tv text, p_method text, p_now timestamptz) returns text language plpgsql as $$
declare m text; begin set local role service_role; perform public.create_managed_profile(p_actor, '00000000-0000-0000-0000-0000000000b1', p_name, p_dob, 'other', p_tv, p_method, true, p_now); reset role; return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.invite_msg(p_tok text, p_profile uuid, p_now timestamptz) returns text language plpgsql as $$
declare m text; begin set local role service_role; perform public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to(p_tok, 'UTF8')), 'member', true, p_profile, p_now); reset role; return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;

-- ---------- setup: a managed adult with a live agreement, handed over, and the person types an under-18 date at FS-1
insert into public.profiles (id, group_id, full_name, date_of_birth, managed_by, relationship) values ('00000000-0000-0000-0000-0000000000f5', '00000000-0000-0000-0000-0000000000b1', 'Zed Elder', '1949-01-01', '00000000-0000-0000-0000-0000000000a2', 'grandparent');
insert into public.consent_records (id, account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values
  ('00000000-0000-0000-0000-0000000003c5', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f5', 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral', '2026-12-02 10:00:00+00');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000f5'), 1, 'STORY-100 setup: a member reads the managed adult before the handover');
create temp table _profile_before as select row_to_json(p)::text as j from public.profiles p where id = '00000000-0000-0000-0000-0000000000f5';
create temp table _consent_before as select row_to_json(c)::text as j from public.consent_records c where id = '00000000-0000-0000-0000-0000000003c5';
create temp table _log_before as select count(*)::int as n from public.activity_log where profile_id = '00000000-0000-0000-0000-0000000000f5';
select pg_temp.joiner(50, 'Google Name Fifty', '00000000-0000-0000-0000-0000000000f5');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000f5'), pg_temp.jid(50), 'STORY-100 setup: the handover gave the profile to the new account');
select is(pg_temp.save(50, 'Zed Elder', '2012-12-12'), 'under_18', 'STORY-100 AC11 the typed date is under 18: refused');

-- ---------- the account is gone, as in AC8
select is((select count(*)::int from auth.users where id = pg_temp.jid(50) or email = 'joiner50@example.test'), 0, 'STORY-100 AC11 the new account''s sign-in (auth user) is deleted');
select is((select count(*)::int from public.accounts where id = pg_temp.jid(50)), 0, 'STORY-100 AC11 the account is deleted');
select is((select count(*)::int from public.memberships where account_id = pg_temp.jid(50)), 0, 'STORY-100 AC11 and its membership');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.jid(50)), 0, 'STORY-100 AC11 and its own consent records (privacy_notice, family_visibility)');
select is((select count(*)::int from public.invite_claims where email = 'joiner50@example.test'), 0, 'STORY-100 AC11 and its claim');
select is((select count(*)::int from public.activity_log where actor_account_id = pg_temp.jid(50) or target_account_id = pg_temp.jid(50)), 0, 'STORY-100 AC11 and every activity entry about the account (the join entry and the handover entry)');
select is((select count(*)::int from public.activity_log where actor_account_id is null and action in ('join', 'handover')), 0, 'STORY-100 AC11 none is left behind with a blank actor');

-- ---------- decision B: the managed profile stays, detached and unchanged
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000f5'), 1, 'STORY-100 AC11 B the managed profile is NOT deleted');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000f5'), null, 'STORY-100 AC11 B its account_id is back to null');
select is((select row_to_json(p)::text from public.profiles p where id = '00000000-0000-0000-0000-0000000000f5'), (select j from _profile_before), 'STORY-100 AC11 B the profile row is byte for byte what it was before the handover: name, date of birth, relationship, manager, approval');
select is((select date_of_birth from public.profiles where id = '00000000-0000-0000-0000-0000000000f5'), '1949-01-01'::date, 'STORY-100 AC11 B the date of birth is the one the caregiver saved, not the typed under-18 date');
select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000f5'), 'Zed Elder', 'STORY-100 AC11 B and the name is unchanged');
select is((select managed_by from public.profiles where id = '00000000-0000-0000-0000-0000000000f5'), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-100 AC11 B the caregiver still manages it');
select is((select row_to_json(c)::text from public.consent_records c where id = '00000000-0000-0000-0000-0000000003c5'), (select j from _consent_before), 'STORY-100 AC11 B the earlier managed_adult consent record is the same row, byte for byte (same id, account, text version, method, time, still live)');
select is((select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000f5'), 1, 'STORY-100 AC11 B and no other record about the profile was added or removed');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000f5'), 1, 'STORY-100 AC11 B the profile is still visible to a member');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000f5'), 1, 'STORY-100 AC11 B and to a viewer');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f5'), 1, 'STORY-100 AC11 B and to the caregiver who manages it');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000f5'), 0, 'STORY-100 AC11 B and never to another family');
select is((select count(*)::int from public.activity_log where profile_id = '00000000-0000-0000-0000-0000000000f5'), (select n from _log_before), 'STORY-100 AC11 B the log holds no entry about the refusal on the profile (the handover entry went with the account)');

-- ---------- nothing about the refusal is written anywhere
select is(pg_temp.mentions('2012-12-12'), '', 'STORY-100 AC11 B the typed date is stored in no table of public');
select is(pg_temp.mentions('joiner50@example.test'), '', 'STORY-100 AC11 B the email is in no table of public');
select is(pg_temp.mentions('Google Name Fifty'), '', 'STORY-100 AC11 B nor the display name the sign-in came with');
select is((select refused_reason from public.invites where id = pg_temp.iid(50)), 'under_18', 'STORY-100 AC11 B the invite stays used, with the reason under_18');
select is((select used_at from public.invites where id = pg_temp.iid(50)), '2026-12-20 10:00:00+00'::timestamptz, 'STORY-100 AC11 B used_at is kept');
select is((select used_by from public.invites where id = pg_temp.iid(50)), null, 'STORY-100 AC11 B used_by no longer names the deleted account');
select is((select claim_profile_id from public.invites where id = pg_temp.iid(50)), '00000000-0000-0000-0000-0000000000f5'::uuid, 'STORY-100 AC11 B the invite still says which profile it was for (the owner can see "could not join")');
select is((select count(*)::int from public.invites i where i::text ~* '(joiner50|Google Name|2012|under-?18 flag)' ), 0, 'STORY-100 AC11 B the invite row holds no email, name or date');
select is((select count(*)::int from public.profiles p where p::text ~* '(joiner50|2012-12-12|under_18)'), 0, 'STORY-100 AC11 B the profile row holds no email, typed date or under-18 flag');

-- ---------- the profile can be handed over again once the owner has dealt with it
select is(pg_temp.invite_msg('ho-again', '00000000-0000-0000-0000-0000000000f5', '2026-12-21 10:00:00+00'), 'no error', 'STORY-100 AC11 B the detached profile is again a managed adult with no account: a new handover invite for it is accepted');

-- ---------- the leap-day rule at 28 February and 1 March (compliance, 20 Dec 2026)
-- create_managed_profile: a 29 February 2008 birth is a child on 28 February 2026 (needs the parental path) and an adult on 1 March 2026
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Leap Child', '2008-02-29', 'managed-985a8bdb', 'oral', '2026-02-28 12:00:00+00'), 'consent_missing', 'STORY-064 / STORY-092 leap day: on 28 February 2026 a 29 February 2008 birth is still a child, so the adult path (oral, managed text) is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Leap Child', '2008-02-29', 'parental-2ce4c48d', 'button', '2026-02-28 12:00:00+00'), 'no error', 'STORY-092 leap day: and the parental path works on 28 February');
select is((select kind from public.consent_records where subject_profile_id = (select id from public.profiles where full_name = 'Leap Child')), 'parental', 'STORY-092 leap day: its record is parental');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Leap Adult', '2008-02-29', 'parental-2ce4c48d', 'button', '2026-03-01 12:00:00+00'), 'consent_missing', 'STORY-064 leap day: on 1 March 2026 the same birth is an adult, so the parental path is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Leap Adult', '2008-02-29', 'managed-985a8bdb', 'oral', '2026-03-01 12:00:00+00'), 'no error', 'STORY-064 leap day: and the adult path works');
-- the India boundary of the same day: 28 February 2026 18:30 UTC is already 1 March in India
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Leap India', '2008-02-29', 'managed-985a8bdb', 'oral', '2026-02-28 18:30:00+00'), 'no error', 'STORY-064 leap day with S3-Q2: at 18:30 UTC on 28 February it is 1 March in India, so the person is an adult');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Leap India Early', '2008-02-29', 'managed-985a8bdb', 'oral', '2026-02-28 18:29:59+00'), 'consent_missing', 'STORY-064 leap day with S3-Q2: one second earlier it is 28 February in India, still a child');
-- create_invite for a handover: the same profile is refused on 28 February (under_18) and accepted on 1 March
insert into public.profiles (id, group_id, full_name, date_of_birth, managed_by, relationship) values ('00000000-0000-0000-0000-0000000000f6', '00000000-0000-0000-0000-0000000000b1', 'Leap Handover', '2008-02-29', '00000000-0000-0000-0000-0000000000a2', 'other');
select is(pg_temp.invite_msg('leap-1', '00000000-0000-0000-0000-0000000000f6', '2026-02-28 12:00:00+00'), 'under_18', 'STORY-065 AC9 leap day: a handover invite on 28 February 2026 for a 29 February 2008 birth is refused');
select is(pg_temp.invite_msg('leap-2', '00000000-0000-0000-0000-0000000000f6', '2026-03-01 12:00:00+00'), 'no error', 'STORY-065 AC9 leap day: and accepted on 1 March');
select is(pg_temp.invite_msg('leap-3', '00000000-0000-0000-0000-0000000000f6', '2026-02-28 18:30:00+00'), 'no error', 'STORY-065 AC9 leap day with S3-Q2: at 18:30 UTC on 28 February (1 March in India) it is accepted');
-- and a non-leap-year control, so the rule is not "always the 1st": a 28 February birth turns 18 on 28 February
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Feb Twentyeight', '2008-02-28', 'managed-985a8bdb', 'oral', '2026-02-28 12:00:00+00'), 'no error', 'STORY-064 control: a 28 February 2008 birth is an adult on 28 February 2026');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Feb Twentyeight Early', '2008-02-28', 'managed-985a8bdb', 'oral', '2026-02-27 12:00:00+00'), 'consent_missing', 'STORY-064 control: and still a child on 27 February');

select * from finish();
rollback;
