-- STORY-067 AC12 (slice 3 PR 1): redeeming an invite writes one `join` entry in activity_log, in the same transaction, holding ids only.
-- It lives in its own file because STORY-067_redeem_invite.test.sql is a protected slice 2 file (docs/testing/SLICE3_ACCEPTANCE.md section 3.2).
-- Contract for the entry: actor_account_id = the new account, group_id = the invite's group, invite_id = the invite, at = the redeem time
-- (p_now); target_account_id, profile_id, document_id, old_role and new_role are null.
begin;
select plan(22);

create function pg_temp.zz_fill_sub() returns trigger language plpgsql as $$ begin new.google_sub := coalesce(new.google_sub, 'sub-' || split_part(new.email, '@', 1)); return new; end $$;
create trigger zz_fill_sub before insert on public.invite_claims for each row execute function pg_temp.zz_fill_sub();
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'sister@example.test'),
  ('00000000-0000-0000-0000-0000000000a3', 'brother@example.test');
insert into auth.identities (provider_id, user_id, identity_data, provider)
  select 'sub-' || split_part(email, '@', 1), id, '{}'::jsonb, 'google' from auth.users where email like '%@example.test';
insert into public.consent_text_versions (kind, text_version) values ('privacy_notice', 'privacy-0a1b2c3d'), ('family_visibility', 'family-4e5f6a7b') on conflict do nothing;
update public.consent_text_versions set published_at = now() where text_version in ('privacy-0a1b2c3d', 'family-4e5f6a7b');
insert into public.accounts (id, display_name) values ('00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b1', 'Join family', '00000000-0000-0000-0000-0000000000a1');
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'Olive Owner');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'owner', '00000000-0000-0000-0000-0000000000c1');
insert into public.invites (id, group_id, token_hash, role, created_by, expires_at) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-sister', 'UTF8')), 'member', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b1', sha256(convert_to('tok-brother', 'UTF8')), 'viewer', '00000000-0000-0000-0000-0000000000a1', '2026-12-26 10:00:00+00');
insert into public.invite_claims (email, invite_id, expires_at, display_name) values
  ('sister@example.test', '00000000-0000-0000-0000-0000000000d1', '2026-12-19 12:10:00+00', 'Sita Sister'),
  ('brother@example.test', '00000000-0000-0000-0000-0000000000d2', '2026-12-19 12:10:00+00', 'Bhanu Brother');

-- ---------- a failing log write fails the redeem: the entry is in the same transaction as the action
create function pg_temp.zz_boom() returns trigger language plpgsql as $$ begin raise exception 'log_write_failed'; end $$;
create trigger zz_boom before insert on public.activity_log for each row execute function pg_temp.zz_boom();
set local role service_role;
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-sister', 'UTF8')), '00000000-0000-0000-0000-0000000000a2', 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'log_write_failed', 'STORY-067 AC12 / STORY-070 if the join entry cannot be written, the redeem fails');
reset role;
select is((select count(*)::int from public.accounts where id = '00000000-0000-0000-0000-0000000000a2'), 0, 'STORY-067 AC12 and no account was created');
select is((select count(*)::int from public.memberships where account_id = '00000000-0000-0000-0000-0000000000a2'), 0, 'STORY-067 AC12 no membership');
select is((select count(*)::int from public.consent_records where account_id = '00000000-0000-0000-0000-0000000000a2'), 0, 'STORY-067 AC12 no consent record');
select is((select used_at from public.invites where id = '00000000-0000-0000-0000-0000000000d1'), null, 'STORY-067 AC12 the invite is still unused');
select is(app.has_live_claim('sister@example.test', '2026-12-19 12:06:00+00'), true, 'STORY-067 AC12 and the claim is kept, so the person can retry');
drop trigger zz_boom on public.activity_log;

-- ---------- the happy path writes exactly one join entry
set local role service_role;
select lives_ok($$select public.redeem_invite(sha256(convert_to('tok-sister', 'UTF8')), '00000000-0000-0000-0000-0000000000a2', 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-19 12:05:00+00')$$, 'STORY-067 AC12 redeem_invite runs');
reset role;
select is((select count(*)::int from public.activity_log where action = 'join'), 1, 'STORY-067 AC12 exactly one join entry');
select is((select count(*)::int from public.activity_log), 1, 'STORY-067 AC12 and nothing else was written to the log');
select is((select actor_account_id from public.activity_log where action = 'join'), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-067 AC12 the actor is the new account');
select is((select group_id from public.activity_log where action = 'join'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-067 AC12 the group is the invite''s group');
select is((select invite_id from public.activity_log where action = 'join'), '00000000-0000-0000-0000-0000000000d1'::uuid, 'STORY-067 AC12 the invite id is recorded');
select is((select at from public.activity_log where action = 'join'), '2026-12-19 12:05:00+00'::timestamptz, 'STORY-067 AC12 the time is the redeem time (injected clock)');
select is((select count(*)::int from public.activity_log where action = 'join' and target_account_id is null and profile_id is null and document_id is null and old_role is null and new_role is null), 1, 'STORY-067 AC12 every other column is empty');

-- ---------- STORY-070 AC12: ids only. The entry never holds the email, the display name or a date of birth.
select is((select count(*)::int from public.activity_log where row_to_json(activity_log)::text ~* '(sister|example\.test|sita|@)'), 0, 'STORY-070 AC12 the join entry holds no email and no name (checked on the whole row as text)');
select is((select count(*)::int from public.activity_log a, json_each_text(row_to_json(a)) kv where kv.value is not null and kv.value !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and kv.value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(\+[0-9]{2}:[0-9]{2}|Z)$' and kv.value <> 'join'), 0, 'STORY-070 AC12 every value in the entry is an id, the action word or the entry time: no name, no email, no date of birth can be in it');

-- ---------- a refused redeem writes no entry
set local role service_role;
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-sister', 'UTF8')), '00000000-0000-0000-0000-0000000000a3', 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-19 12:05:00+00')$$, 'P0001', 'invite_used', 'STORY-067 AC12 redeeming a used invite is refused');
select throws_ok($$select public.redeem_invite(sha256(convert_to('tok-brother', 'UTF8')), '00000000-0000-0000-0000-0000000000a3', 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-19 12:11:00+00')$$, 'P0001', 'claim_expired', 'STORY-067 AC12 a redeem with an expired claim is refused');
reset role;
select is((select count(*)::int from public.activity_log), 1, 'STORY-067 AC12 refused redeems wrote no entry');

-- ---------- a second join is a second entry, with its own invite
set local role service_role;
select lives_ok($$select public.redeem_invite(sha256(convert_to('tok-brother', 'UTF8')), '00000000-0000-0000-0000-0000000000a3', 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-19 12:09:00+00')$$, 'STORY-067 AC12 the brother redeems within his claim');
reset role;
select is((select array_agg(invite_id order by at) from public.activity_log where action = 'join'), array['00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2']::uuid[], 'STORY-067 AC12 one join entry per redeem, each with its invite');
select is((select count(*)::int from public.activity_log where action = 'join' and actor_account_id = '00000000-0000-0000-0000-0000000000a3' and group_id = '00000000-0000-0000-0000-0000000000b1'), 1, 'STORY-067 AC12 the brother''s entry names the brother');

select * from finish();
rollback;
