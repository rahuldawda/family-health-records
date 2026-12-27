-- STORY-065 / security review R13 (docs/security/reviews/slice-3-pr4-5.md; team lead 20 Dec 2026): a handover invite is bound to the email of the person it is for. The owner types the
-- email in the Edge Function create-invite, which stores only a keyed hash (HMAC-SHA256 with RATE_LIMIT_HMAC_KEY over 'handover-email:' || lower(trim(email)), computed in the function,
-- never in SQL) in invites.handover_email_hmac (bytea, 32 bytes, nullable, only with claim_profile_id). The database half, with the hash as an argument:
--   public.create_handover_invite(p_actor, p_group_id, p_token_hash, p_role, p_adult_confirmed, p_claim_profile_id, p_email_hmac bytea, p_now)  -- service_role only; wraps create_invite
--     (the same checks, order, limits and audit entry); a null profile is handover_invalid; a null or non-32-byte hash is invalid_email, after the create_invite checks, writing nothing
--   public.invite_email_matches(p_token_hash, p_email_hmac) -- true for an ordinary invite, a matching hash or an unknown token (no hint); FALSE for a handover invite and any other hash, a null included
--   public.clear_expired_handover_emails(p_now) -- clears the hash of invites expired at p_now, returns how many; invalid_now for a future clock (more than 5 minutes) or null
--   a trigger clears the hash when used_at or refused_reason is set (redeem, the under-18 refusal)
-- The wrapper is the only thing that binds: a handover invite made by calling create_invite directly is unbound (the protected slice 3 tests do that). Contract: docs/testing/SLICE3_ACCEPTANCE.md
-- section 3.7 as amended by amend-handover-email.mjs. Uses the shared fixture.
begin;
select plan(62);
\ir fixtures/rls_fixture.psql

create function pg_temp.h(t text) returns bytea language sql as $$ select sha256(convert_to(t, 'UTF8')) $$;
create function pg_temp.e(t text) returns bytea language sql as $$ select sha256(convert_to('handover-email:' || lower(btrim(t)), 'UTF8')) $$;   -- stands in for the keyed hash
create function pg_temp.hi(p_actor uuid, p_group uuid, p_tok text, p_role text, p_adult boolean, p_profile uuid, p_hash bytea, p_now timestamptz default '2026-12-20 10:00:00+00') returns text language plpgsql as $$
declare m text;
begin
  set local role service_role;
  perform public.create_handover_invite(p_actor, p_group, pg_temp.h(p_tok), p_role, p_adult, p_profile, p_hash, p_now);
  reset role;
  return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m;
end $$;
create function pg_temp.ordinary(p_tok text, p_now timestamptz default '2026-12-20 10:00:00+00') returns text language plpgsql as $$
declare m text;
begin
  set local role service_role;
  perform public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h(p_tok), 'member', true, null, p_now);
  reset role;
  return 'no error';
exception when others then get stacked diagnostics m = message_text; reset role; return m;
end $$;
create function pg_temp.matches(p_tok text, p_hash bytea) returns text language plpgsql as $$ declare r text; begin set local role service_role; r := coalesce(public.invite_email_matches(pg_temp.h(p_tok), p_hash)::text, 'null'); reset role; return r; end $$;
create function pg_temp.hash_of(p_tok text) returns bytea language sql as $$ select handover_email_hmac from public.invites where token_hash = pg_temp.h(p_tok) $$;
create function pg_temp.n_invites() returns int language sql as $$ select count(*)::int from public.invites $$;

-- ---------- structure
select has_column('public', 'invites', 'handover_email_hmac', 'R13 invites.handover_email_hmac exists');
select col_type_is('public', 'invites', 'handover_email_hmac', 'bytea', 'R13 it is bytea');
select col_is_null('public', 'invites', 'handover_email_hmac', 'R13 and nullable');
select has_function('public', 'create_handover_invite', array['uuid', 'uuid', 'bytea', 'text', 'boolean', 'uuid', 'bytea', 'timestamp with time zone'], 'R13 public.create_handover_invite exists');
select has_function('public', 'invite_email_matches', array['bytea', 'bytea'], 'R13 public.invite_email_matches exists');
select has_function('public', 'clear_expired_handover_emails', array['timestamp with time zone'], 'R13 public.clear_expired_handover_emails exists');
select is((select bool_and(has_function_privilege('service_role', oid, 'EXECUTE') and not has_function_privilege('authenticated', oid, 'EXECUTE') and not has_function_privilege('anon', oid, 'EXECUTE')) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('create_handover_invite', 'invite_email_matches', 'clear_expired_handover_emails')), true, 'R13 all three are executable by service_role only');
select is((select bool_and(prosecdef and proconfig = array['search_path=""']) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('create_handover_invite', 'invite_email_matches', 'clear_expired_handover_emails')), true, 'R13 and are SECURITY DEFINER with an empty search_path');
select is(pg_temp.state($$insert into public.invites (group_id, token_hash, role, claim_profile_id, handover_email_hmac) values ('00000000-0000-0000-0000-0000000000b1', pg_temp.h('c1'), 'member', '00000000-0000-0000-0000-0000000000c7', '\x0102')$$), '23514', 'R13 a hash that is not 32 bytes is rejected by the table');
select is(pg_temp.state($$insert into public.invites (group_id, token_hash, role, claim_profile_id, handover_email_hmac) values ('00000000-0000-0000-0000-0000000000b1', pg_temp.h('c2'), 'member', null, pg_temp.e('a@b.test'))$$), '23514', 'R13 a hash on an invite with no claimed profile is rejected by the table (only handover invites hold one)');

-- ---------- create_handover_invite: the same checks, order and limits as create_invite
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-ok', 'member', true, '00000000-0000-0000-0000-0000000000c7', pg_temp.e('xavier@example.test')), 'no error', 'R13 the owner creates a handover invite for P_X with the hash of the person''s email');
select is(pg_temp.hash_of('h-ok'), pg_temp.e('xavier@example.test'), 'R13 the invite holds exactly that hash');
select is((select octet_length(handover_email_hmac) from public.invites where token_hash = pg_temp.h('h-ok')), 32, 'R13 32 bytes');
select is((select count(*)::int from public.invites where token_hash = pg_temp.h('h-ok') and claim_profile_id = '00000000-0000-0000-0000-0000000000c7' and role = 'member' and created_by = '00000000-0000-0000-0000-0000000000a1' and expires_at = '2026-12-27 10:00:00+00' and used_at is null), 1, 'R13 with the claimed profile, role, creator and the usual 7 days');
select is((select count(*)::int from public.activity_log where action = 'invite' and invite_id = (select id from public.invites where token_hash = pg_temp.h('h-ok'))), 1, 'R13 and the usual invite entry (ids only)');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'h-c', 'member', true, '00000000-0000-0000-0000-0000000000c7', pg_temp.e('a@b.test')), 'forbidden', 'R13 a caregiver is forbidden');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b1', 'h-x', 'member', true, '00000000-0000-0000-0000-0000000000c7', pg_temp.e('a@b.test')), 'not_found', 'R13 the owner of another family gets not_found');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-r', 'owner', true, '00000000-0000-0000-0000-0000000000c7', pg_temp.e('a@b.test')), 'invalid_role', 'R13 an owner invite is invalid_role');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-a', 'member', false, '00000000-0000-0000-0000-0000000000c7', pg_temp.e('a@b.test')), 'adult_not_confirmed', 'R13 without the age confirmation: adult_not_confirmed');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-p', 'member', true, '00000000-0000-0000-0000-0000000000c2', pg_temp.e('a@b.test')), 'handover_invalid', 'R13 a profile that already has an account: handover_invalid');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-n', 'member', true, null, pg_temp.e('a@b.test')), 'handover_invalid', 'R13 no profile at all is handover_invalid (this function is only for handover)');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-k', 'member', true, '00000000-0000-0000-0000-0000000000ca', pg_temp.e('a@b.test')), 'under_18', 'R13 a child: under_18');
select is(pg_temp.n_invites(), 1, 'R13 none of those refusals wrote an invite (only the first one exists)');
-- STORY-101 H2: a handover invite for a profile whose managed consent is withdrawn (P_Y in the fixture) is refused, and writes nothing
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-withdrawn', 'member', true, '00000000-0000-0000-0000-0000000000c8', pg_temp.e('yara@example.test')), 'handover_invalid', 'STORY-101 H2 a handover invite for a withdrawn profile (P_Y) is refused with handover_invalid');
update public.consent_records set withdrawn_at = null where subject_profile_id = '00000000-0000-0000-0000-0000000000c8';  -- P_Y's consent is live again for the rest of this file (H2: a withdrawn profile cannot be handed over)
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-null', 'member', true, '00000000-0000-0000-0000-0000000000c8', null), 'invalid_email', 'R13 a null hash is invalid_email');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-31', 'member', true, '00000000-0000-0000-0000-0000000000c8', '\x0102'::bytea), 'invalid_email', 'R13 a hash that is not 32 bytes is invalid_email');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-33', 'member', true, '00000000-0000-0000-0000-0000000000c8', pg_temp.e('a@b.test') || '\x00'::bytea), 'invalid_email', 'R13 nor 33');
select is(pg_temp.n_invites(), 1, 'R13 invalid_email writes no invite: the create_invite part is rolled back with it');
select is((select count(*)::int from public.activity_log where action = 'invite'), 1, 'R13 and no log entry');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'h-order', 'member', true, '00000000-0000-0000-0000-0000000000c8', null), 'forbidden', 'R13 order: a caregiver with a null hash is told forbidden first, invalid_email only comes after the create_invite checks');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-order-2', 'member', true, '00000000-0000-0000-0000-0000000000c2', null), 'handover_invalid', 'R13 order: a profile with an account and a null hash is handover_invalid first');
-- the limits are the same ones: 20 open invites per group
insert into public.invites (group_id, token_hash, role, created_by, created_at, expires_at)
  select '00000000-0000-0000-0000-0000000000b1', pg_temp.h('open-' || i), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-20 09:00:00+00', '2026-12-27 09:00:00+00' from generate_series(1, 19) i;
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-cap', 'member', true, '00000000-0000-0000-0000-0000000000c8', pg_temp.e('yara@example.test')), 'too_many_open_invites', 'R13 the cap of 20 open invites applies (20 are open: 19 seeded and the first handover invite)');
select is(pg_temp.n_invites(), 20, 'R13 and the refused one wrote nothing');
delete from public.invites where token_hash = pg_temp.h('open-1');
update public.invites set used_at = '2026-12-20 10:00:30+00' where token_hash = pg_temp.h('open-2');

-- ---------- ordinary invites hold no hash
select is(pg_temp.ordinary('ord-1'), 'no error', 'R13 an ordinary invite is created');
select is(pg_temp.hash_of('ord-1'), null, 'R13 and holds no hash');
select is((select count(*)::int from public.invites where claim_profile_id is null and handover_email_hmac is not null), 0, 'R13 no invite without a claimed profile holds a hash');

-- ---------- invite_email_matches
select is(pg_temp.matches('h-ok', pg_temp.e('xavier@example.test')), 'true', 'R13 a handover invite matches the hash it was made with');
select is(pg_temp.matches('h-ok', pg_temp.e('  Xavier@Example.TEST ')), 'true', 'R13 case and spaces do not matter (the function normalises before hashing, so the same hash)');
select is(pg_temp.matches('h-ok', pg_temp.e('someone.else@example.test')), 'false', 'R13 another email: false');
select is(pg_temp.matches('h-ok', pg_temp.h('xavier@example.test')), 'false', 'R13 the bare hash of the email, without the keyed prefix: false');
select is(pg_temp.matches('h-ok', null), 'false', 'R13 a missing hash is false, not true (a null must never open a bound invite)');
select is(pg_temp.matches('h-ok', '\x0102'::bytea), 'false', 'R13 and so is a hash of the wrong length');
select is(pg_temp.matches('ord-1', pg_temp.e('anyone@example.test')), 'true', 'R13 an ordinary invite matches any email');
select is(pg_temp.matches('ord-1', null), 'true', 'R13 and a null');
select is(pg_temp.matches('no-such-token', pg_temp.e('anyone@example.test')), 'true', 'R13 an unknown token answers true, so the answer gives no hint (prepare-invite then reports the invite as unusable itself)');
select is(pg_temp.matches('no-such-token', null), 'true', 'R13 also for a null hash');

-- ---------- the hash goes when the invite is used or refused
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-used', 'member', true, '00000000-0000-0000-0000-0000000000c8', pg_temp.e('yara@example.test')), 'no error', 'R13 setup: a second handover invite (P_Y)');
update public.invites set expires_at = expires_at + interval '1 day' where token_hash = pg_temp.h('h-used');
select isnt(pg_temp.hash_of('h-used'), null, 'R13 changing something else leaves the hash');
update public.invites set used_at = '2026-12-20 11:00:00+00' where token_hash = pg_temp.h('h-used');
select is(pg_temp.hash_of('h-used'), null, 'R13 setting used_at clears the hash');
update public.invites set handover_email_hmac = pg_temp.e('zed@example.test') where token_hash = pg_temp.h('h-ok');
update public.invites set refused_reason = 'under_18', used_at = '2026-12-20 11:00:00+00' where token_hash = pg_temp.h('h-ok');
select is(pg_temp.hash_of('h-ok'), null, 'R13 setting refused_reason (the under-18 refusal) clears it too');
-- through the real redeem path
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000151', 'zed.person@example.test');
insert into auth.identities (provider_id, user_id, identity_data, provider) values ('sub-zed', '00000000-0000-0000-0000-000000000151', '{}'::jsonb, 'google');
insert into public.profiles (id, group_id, full_name, date_of_birth, managed_by, relationship) values ('00000000-0000-0000-0000-0000000000f5', '00000000-0000-0000-0000-0000000000b1', 'Zed Elder', '1949-01-01', '00000000-0000-0000-0000-0000000000a2', 'grandparent');
select is(pg_temp.hi('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'h-redeem', 'viewer', true, '00000000-0000-0000-0000-0000000000f5', pg_temp.e('zed.person@example.test')), 'no error', 'R13 setup: a handover invite for Zed');
insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) values ('zed.person@example.test', (select id from public.invites where token_hash = pg_temp.h('h-redeem')), '2026-12-20 10:10:00+00', 'Zed', 'sub-zed');
set local role service_role;
select lives_ok($$select public.redeem_invite(sha256(convert_to('h-redeem', 'UTF8')), '00000000-0000-0000-0000-000000000151', 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-20 10:05:00+00')$$, 'R13 the handover is redeemed');
reset role;
select is(pg_temp.hash_of('h-redeem'), null, 'R13 redeem_invite sets used_at, so the hash is gone once the invite is used');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000f5'), '00000000-0000-0000-0000-000000000151'::uuid, 'R13 and the profile was handed over');

-- ---------- clear_expired_handover_emails
insert into public.invites (group_id, token_hash, role, claim_profile_id, created_by, created_at, expires_at, handover_email_hmac) values
  ('00000000-0000-0000-0000-0000000000b1', pg_temp.h('exp-old'), 'member', '00000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-0000000000a1', '2026-12-01 10:00:00+00', '2026-12-08 10:00:00+00', pg_temp.e('old@example.test')),
  ('00000000-0000-0000-0000-0000000000b1', pg_temp.h('exp-live'), 'member', '00000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-0000000000a1', '2026-12-19 10:00:00+00', now() + interval '7 days', pg_temp.e('live@example.test'));
set local role service_role;
select is(public.clear_expired_handover_emails('2026-12-19 12:00:00+00'), 1, 'R13 the nightly clean-up clears the hash of the one invite that expired unused');
reset role;
select is(pg_temp.hash_of('exp-old'), null, 'R13 the expired invite no longer holds a hash');
select is(pg_temp.hash_of('exp-live'), pg_temp.e('live@example.test'), 'R13 an invite that has not expired keeps it');
set local role service_role;
select is(public.clear_expired_handover_emails('2026-12-19 12:00:00+00'), 0, 'R13 a second run clears nothing');
select throws_ok($$select public.clear_expired_handover_emails(now() + interval '6 minutes')$$, 'P0001', 'invalid_now', 'R13 a clock more than 5 minutes ahead is invalid_now');
select throws_ok($$select public.clear_expired_handover_emails(null)$$, 'P0001', 'invalid_now', 'R13 and null');
select is(public.clear_expired_handover_emails(now() + interval '4 minutes') >= 0, true, 'R13 a few minutes of clock skew is accepted');
reset role;
select is(pg_temp.hash_of('exp-live'), pg_temp.e('live@example.test'), 'R13 a refused clock cleared nothing');

select * from finish();
rollback;
