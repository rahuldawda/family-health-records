-- STORY-101 security review of PR #19 (S4-4): H2 (no handover of a withdrawn profile), L15 (no whole row in an error), L16 (rate limits),
-- L17 (entries about a profile the reader cannot see are hidden), L18 (a demoted creator cannot undo). Shared fixture; synthetic people only.
-- P_X (c7, adult) and P_K2 (ca, approved child) are managed by C (a2, caregiver). P_Y (c8) is an adult whose consent is already withdrawn.
begin;
select plan(38);
\ir fixtures/rls_fixture.psql

create function pg_temp.h(t text) returns bytea language sql as $$ select sha256(convert_to(t, 'UTF8')) $$;
create function pg_temp.jid(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000001' || lpad(to_hex(n), 2, '0'))::uuid $$;
create function pg_temp.w(p_actor uuid, p_profile uuid, p_now timestamptz) returns text language plpgsql as $$
declare m text; begin perform public.withdraw_managed_consent(p_actor, p_profile, p_now); return 'ok'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.u(p_actor uuid, p_profile uuid, p_now timestamptz) returns text language plpgsql as $$
declare m text; begin perform public.undo_managed_consent_withdrawal(p_actor, p_profile, 'oral', true, 'managed-7fd51e33', p_now); return 'ok'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.uk(p_actor uuid, p_profile uuid, p_now timestamptz) returns text language plpgsql as $$
declare m text; begin perform public.undo_managed_consent_withdrawal(p_actor, p_profile, 'button', true, 'parental-a8bb4b97', p_now); return 'ok'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.inv(p_tok text, p_profile uuid, p_now timestamptz) returns text language plpgsql as $$
declare m text; begin perform public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h(p_tok), 'member', true, p_profile, p_now); return 'ok';
exception when others then get stacked diagnostics m = message_text; return m; end $$;
-- a person with a Google sign-in and a live claim, redeeming an existing invite token at p_now
create function pg_temp.redeem_msg(n int, p_tok text, p_now timestamptz) returns text language plpgsql as $$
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
create function pg_temp.log_seen(p_account uuid, p_profile uuid, p_action text) returns int language plpgsql as $$
declare r int;
begin perform pg_temp.act(p_account); select count(*)::int into r from public.activity_log where profile_id = p_profile and action = p_action; reset role; return r; end $$;
create function pg_temp.profile_seen(p_account uuid, p_profile uuid) returns int language plpgsql as $$
declare r int;
begin perform pg_temp.act(p_account); select count(*)::int into r from public.profiles where id = p_profile; reset role; return r; end $$;

\set o '00000000-0000-0000-0000-0000000000a1'
\set c '00000000-0000-0000-0000-0000000000a2'
\set m '00000000-0000-0000-0000-0000000000a3'
\set px '00000000-0000-0000-0000-0000000000c7'
\set py '00000000-0000-0000-0000-0000000000c8'
\set pk2 '00000000-0000-0000-0000-0000000000ca'

-- ---------- H2: no handover of a withdrawn profile
select is(pg_temp.inv('h-open', :'px', '2026-12-20 09:00:00+00'), 'ok', 'STORY-101 H2 (before) the owner makes a handover invite for P_X while its consent is live');
select is(pg_temp.w(:'c', :'px', '2026-12-20 10:00:00+00'), 'ok', 'STORY-101 H2 the creator withdraws P_X at t');
select is((select count(*)::int from public.invites where claim_profile_id = :'px'), 0, 'STORY-101 H2 AC8 the open invite went with the withdrawal');
select is(pg_temp.inv('h-late', :'px', '2026-12-30 10:00:01+00'), 'handover_invalid', 'STORY-101 H2 at t + 10 days create_invite for P_X is refused (handover_invalid)');
select is(pg_temp.inv('h-now', :'px', '2026-12-20 10:30:00+00'), 'handover_invalid', 'STORY-101 H2 and inside the undo window too');
select is(pg_temp.inv('h-py', :'py', '2026-12-20 10:30:00+00'), 'handover_invalid', 'STORY-101 H2 and for P_Y, whose consent was withdrawn before');
select is((select count(*)::int from public.invites where claim_profile_id in (:'px', :'py')), 0, 'STORY-101 H2 no invite row was written');
insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by, created_at, expires_at, adult_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('h-direct'), 'member', :'px', :'o', '2026-12-20 09:00:00+00', '2027-01-30 00:00:00+00', '2026-12-20 09:00:00+00');
select is(pg_temp.redeem_msg(1, 'h-direct', '2026-12-30 12:00:00+00'), 'invite_unusable', 'STORY-101 H2 AC8 at t + 10 days an invite that exists anyway cannot be redeemed (invite_unusable)');
select is((select account_id from public.profiles where id = :'px'), null, 'STORY-101 H2 P_X still has no account');
select is((select count(*)::int from public.memberships where account_id = pg_temp.jid(1)), 0, 'STORY-101 H2 and the joiner got no membership');
select is(pg_temp.profile_seen(:'m', :'px'), 0, 'STORY-101 H2 M still cannot see P_X');
select is(pg_temp.redeem_msg(2, 'h-direct', '2026-12-20 10:30:00+00'), 'invite_unusable', 'STORY-101 H2 AC8 nor inside the undo window');
delete from public.invites where id = '00000000-0000-0000-0000-0000000000d1';
select is(pg_temp.u(:'c', :'px', '2026-12-20 11:00:00+00'), 'ok', 'STORY-101 H2 (control) the creator undoes the withdrawal');
select is(pg_temp.inv('h-again', :'px', '2026-12-20 11:30:00+00'), 'ok', 'STORY-101 H2 (control) after the undo create_invite works again');
select is(pg_temp.redeem_msg(3, 'h-again', '2026-12-20 12:00:00+00'), 'no error', 'STORY-101 H2 (control) and the invite redeems');
select is((select account_id from public.profiles where id = :'px'), pg_temp.jid(3), 'STORY-101 H2 (control) P_X now has the joiner''s account');

-- ---------- L15: a clock earlier than granted_at never reaches the check constraint (a fresh profile, granted 1 Dec 10:00)
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship) values
  ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000b1', null, 'Clamp Test', '1950-01-01', '00000000-0000-0000-0000-0000000000a2', 'parent');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f3', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral', '2026-12-01 10:00:00+00');
select is(pg_temp.w(:'o', '00000000-0000-0000-0000-0000000000f3', '2026-11-01 00:00:00+00'), 'ok', 'STORY-101 L15 a withdrawal with a time before the record''s granted_at raises no constraint error');
select is((select withdrawn_at from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000f3'), '2026-12-01 10:00:00+00'::timestamptz, 'STORY-101 L15 withdrawn_at is clamped to granted_at');
select is((select at from public.activity_log where action = 'consent_withdraw' and profile_id = '00000000-0000-0000-0000-0000000000f3'), '2026-12-01 10:00:00+00'::timestamptz, 'STORY-101 L15 and the entry carries the stored time');
select is(pg_temp.w(:'o', :'pk2', '2026-12-20 10:00:00+00'), 'ok', 'STORY-101 (setup) the owner withdraws P_K2 at t');

-- ---------- L17 dropped (STORY-071 AC5): other entries about a profile the reader cannot see stay visible, nameless; consent_withdraw and consent_undo stay owner and creator only (H1)
insert into public.activity_log (group_id, actor_account_id, action, profile_id, at) values
  ('00000000-0000-0000-0000-0000000000b1', :'o', 'view', :'pk2', '2026-12-20 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000b1', :'o', 'view', :'px', '2026-12-20 10:00:00+00');
select is(pg_temp.log_seen(:'m', :'pk2', 'view'), 1, 'STORY-101 L17 dropped: a member reads the `view` entry about the withdrawn P_K2 (STORY-071 AC5)');
select is(pg_temp.log_seen(:'m', :'pk2', 'consent_withdraw'), 0, 'STORY-101 H1 but the same member reads no consent_withdraw entry about P_K2');
select is(pg_temp.log_seen(:'o', :'pk2', 'view'), 1, 'STORY-101 L17 the owner still reads it');
select is(pg_temp.log_seen(:'c', :'pk2', 'view'), 1, 'STORY-101 L17 so does the creator');
select is(pg_temp.log_seen(:'m', :'px', 'view'), 1, 'STORY-101 L17 (control) an entry about a visible profile (P_X, live again) is read by a member');

-- ---------- L18: a creator demoted to viewer or member cannot undo, but still sees the profile
update public.memberships set role = 'viewer' where account_id = :'c';
select is(pg_temp.profile_seen(:'c', :'pk2'), 1, 'STORY-101 L18 the demoted creator still sees the withdrawn profile (STORY-058 cell 14)');
select is(pg_temp.uk(:'c', :'pk2', '2026-12-20 12:00:00+00'), 'forbidden', 'STORY-101 L18 but as a viewer cannot undo the withdrawal (forbidden)');
select is(pg_temp.uk(:'m', :'pk2', '2026-12-20 12:00:00+00'), 'forbidden', 'STORY-101 L18 (control) a member who is not the creator cannot either');
update public.memberships set role = 'member' where account_id = :'c';
select is(pg_temp.uk(:'c', :'pk2', '2026-12-20 12:00:00+00'), 'forbidden', 'STORY-101 L18 nor as a member');
update public.memberships set role = 'caregiver' where account_id = :'c';
select is(pg_temp.uk(:'c', :'pk2', '2026-12-20 12:00:00+00'), 'ok', 'STORY-101 L18 (control) as a caregiver again the creator can undo');
select is(pg_temp.w(:'o', :'pk2', '2026-12-20 12:05:00+00'), 'ok', 'STORY-101 L18 (control) the owner withdraws again');
select is(pg_temp.uk(:'o', :'pk2', '2026-12-20 12:10:00+00'), 'ok', 'STORY-101 L18 (control) and the owner can undo');

-- ---------- L16: 20 an hour per account, per kind. C does 20 withdraw and undo cycles on a fresh profile within one hour
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship) values
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000b1', null, 'Rate Test', '1950-01-01', '00000000-0000-0000-0000-0000000000a2', 'parent');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f2', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral', '2026-12-01 10:00:00+00');
create function pg_temp.cycles(p_n int) returns text language plpgsql as $$
declare i int; r text; base timestamptz := '2026-12-22 05:00:00+00';
begin
  for i in 1..p_n loop
    r := pg_temp.w('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f2', base + (i * 2) * interval '1 second');
    if r <> 'ok' then return 'withdraw ' || i || ': ' || r; end if;
    r := pg_temp.u('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f2', base + (i * 2 + 1) * interval '1 second');
    if r <> 'ok' then return 'undo ' || i || ': ' || r; end if;
  end loop;
  return 'ok';
end $$;
select is(pg_temp.cycles(20), 'ok', 'STORY-101 L16 twenty withdraw and undo cycles in an hour by one account are all accepted');
select is(pg_temp.w(:'c', '00000000-0000-0000-0000-0000000000f2', '2026-12-22 05:30:00+00'), 'rate_limited', 'STORY-101 L16 the 21st withdrawal in the hour is refused (rate_limited)');
select is((select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000f2' and withdrawn_at is null), 1, 'STORY-101 L16 and the refusal changed nothing (one live record)');
select is(pg_temp.w(:'o', '00000000-0000-0000-0000-0000000000f2', '2026-12-22 05:31:00+00'), 'ok', 'STORY-101 L16 another account (the owner) is not limited by C''s count');
select is(pg_temp.u(:'c', '00000000-0000-0000-0000-0000000000f2', '2026-12-22 05:32:00+00'), 'rate_limited', 'STORY-101 L16 the 21st undo in the hour is refused (rate_limited), with its own counter');
select is(pg_temp.u(:'c', '00000000-0000-0000-0000-0000000000f2', '2026-12-22 06:00:01+00'), 'ok', 'STORY-101 L16 an hour later the creator can undo again');

select * from finish();
rollback;
