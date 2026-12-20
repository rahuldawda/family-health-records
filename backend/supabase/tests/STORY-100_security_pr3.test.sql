-- Security review of slice 3 PR 3 (docs/security/reviews/slice-3-pr3.md, 20 Dec 2026), the database half:
--   H1  Auth's own audit log (auth.audit_log_entries) keeps the email, the Google name and the IP address in a row's payload; there is no foreign key, so nothing cascades.
--       After an under-18 refusal no audit row of the deleted account remains (payload->>'actor_id'), and none holds its email, name or IP address. The same for the slice 2
--       orphan purge (remove_orphan_auth_users). Rows of other people are untouched, and an adult's rows stay.
--   M2  (compliance agrees, 20 Dec 2026) an under-18 FOUNDER (the bootstrap profile, managed_by null) keeps no profile and no name: the profile is deleted. A handed-over
--       managed profile (managed_by set) is still detached and kept, decision B (STORY-100_handover_refusal.test.sql).
--   L8  app.age_gate_open(uuid) is not executable by authenticated; app.my_age_gate_open() (no argument, the caller only) is.
-- Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.5 (AC8 "nothing kept" now lists auth.audit_log_entries; amend-security-pr3.mjs). Uses the shared fixture.
begin;
select plan(44);
\ir fixtures/rls_fixture.psql

create function pg_temp.jid(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000001' || lpad(to_hex(n), 2, '0'))::uuid $$;
create function pg_temp.iid(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000002' || lpad(to_hex(n), 2, '0'))::uuid $$;
create function pg_temp.joiner(n int, p_name text, p_group uuid default '00000000-0000-0000-0000-0000000000b1', p_claim_profile uuid default null, p_inviter uuid default '00000000-0000-0000-0000-0000000000a1') returns uuid language plpgsql as $$
declare v_id uuid := pg_temp.jid(n); v_inv uuid := pg_temp.iid(n); v_email text := 'joiner' || n || '@example.test';
begin
  insert into auth.users (id, email) values (v_id, v_email);
  insert into auth.identities (provider_id, user_id, identity_data, provider) values ('sub-joiner' || n, v_id, '{}'::jsonb, 'google');
  insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by, expires_at) values (v_inv, p_group, sha256(convert_to('tok-joiner' || n, 'UTF8')), case when p_claim_profile is not null and p_inviter is null then 'owner' else 'member' end, p_claim_profile, p_inviter, '2026-12-27 10:00:00+00');
  insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) values (v_email, v_inv, '2026-12-20 10:10:00+00', p_name, 'sub-joiner' || n);
  perform public.redeem_invite(sha256(convert_to('tok-joiner' || n, 'UTF8')), v_id, 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-20 10:00:00+00');
  return v_id;
end $$;
create function pg_temp.save(n int, p_name text, p_dob date, p_now timestamptz default '2026-12-20 12:00:00+00') returns text language plpgsql as $$ declare r text; begin set local role service_role; r := public.save_about_you(pg_temp.jid(n), p_name, p_dob, p_now); reset role; return r; end $$;
-- three realistic rows of Auth's audit log for a user, shaped as GoTrue writes them (payload with actor_id, actor_username = the email, actor_name = the Google name, log_type,
-- action, traits; an IP address): a sign-up, a login and a token refresh
create function pg_temp.audit(p_user uuid, p_email text, p_name text, p_ip text) returns void language plpgsql as $$
declare a text;
begin
  foreach a in array array['user_signedup', 'login', 'token_refreshed'] loop
    insert into auth.audit_log_entries (instance_id, id, payload, created_at, ip_address)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(),
            json_build_object('action', a, 'actor_id', p_user, 'actor_username', p_email, 'actor_name', p_name, 'actor_via_sso', false, 'log_type', 'account', 'traits', json_build_object('provider', 'google')),
            '2026-12-20 10:00:00+00', p_ip);
  end loop;
end $$;
create function pg_temp.n_audit(p_user uuid) returns int language sql as $$ select count(*)::int from auth.audit_log_entries where payload->>'actor_id' = p_user::text $$;
create function pg_temp.n_audit_text(p_text text) returns int language sql as $$ select count(*)::int from auth.audit_log_entries where payload::text like '%' || p_text || '%' or ip_address = p_text $$;
create function pg_temp.mentions(p_text text) returns text language sql as $$
  select coalesce(string_agg(c.relname, ',' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and query_to_xml(format('select * from public.%I', c.relname), false, true, '')::text like '%' || p_text || '%' $$;

-- ---------- H1 the refusal leaves nothing in Auth's audit log
select pg_temp.joiner(60, 'Young Audit');
select pg_temp.audit(pg_temp.jid(60), 'joiner60@example.test', 'Young Audit Google', '203.0.113.60');
select pg_temp.joiner(61, 'Adult Audit');
select pg_temp.audit(pg_temp.jid(61), 'joiner61@example.test', 'Adult Audit Google', '203.0.113.61');
select pg_temp.audit('00000000-0000-0000-0000-0000000000a3', 'm@example.test', 'Mina Member', '203.0.113.3');
select is(pg_temp.n_audit(pg_temp.jid(60)), 3, 'H1 setup: three audit rows for the person who will be refused');
select is(pg_temp.save(60, 'Young Audit', '2012-05-17'), 'under_18', 'H1 the under-18 date is refused');
select is(pg_temp.n_audit(pg_temp.jid(60)), 0, 'H1 no audit row remains whose payload actor_id is the deleted account');
select is(pg_temp.n_audit_text('joiner60@example.test'), 0, 'H1 and none holds the email');
select is(pg_temp.n_audit_text('Young Audit Google'), 0, 'H1 nor the Google name');
select is(pg_temp.n_audit_text('203.0.113.60'), 0, 'H1 nor the IP address');
select is((select count(*)::int from auth.audit_log_entries where payload::text like '%' || pg_temp.jid(60)::text || '%'), 0, 'H1 nor the account id anywhere in a payload');
select is(pg_temp.n_audit(pg_temp.jid(61)), 3, 'H1 control: another person''s audit rows are untouched by the refusal');
select is(pg_temp.n_audit('00000000-0000-0000-0000-0000000000a3'), 3, 'H1 control: so are a member''s');
select is(pg_temp.save(61, 'Adult Audit', '1988-04-09'), 'saved', 'H1 control: an adult is saved');
select is(pg_temp.n_audit(pg_temp.jid(61)), 3, 'H1 control: and an adult''s audit rows are kept (only a refusal removes them)');
select is(pg_temp.mentions('joiner60@example.test'), '', 'H1 the email is also in no table of public');

-- ---------- H1 the same for the slice 2 orphan purge
insert into auth.users (id, email, created_at) values
  (pg_temp.jid(70), 'orphan70@example.test', '2026-12-18 08:00:00+00'),
  (pg_temp.jid(71), 'orphan71@example.test', '2026-12-20 09:30:00+00');
select pg_temp.audit(pg_temp.jid(70), 'orphan70@example.test', 'Old Orphan Google', '203.0.113.70');
select pg_temp.audit(pg_temp.jid(71), 'orphan71@example.test', 'Young Orphan Google', '203.0.113.71');
select is(pg_temp.n_audit(pg_temp.jid(70)), 3, 'H1 orphan setup: an auth user older than 24 hours with no account has audit rows');
set local role service_role;
select is(public.remove_orphan_auth_users('2026-12-20 10:00:00+00'), 1, 'H1 the purge removes exactly the old orphan');
reset role;
select is((select count(*)::int from auth.users where id = pg_temp.jid(70)), 0, 'H1 the old orphan''s sign-in is gone');
select is(pg_temp.n_audit(pg_temp.jid(70)), 0, 'H1 and no audit row of that orphan remains');
select is(pg_temp.n_audit_text('orphan70@example.test') + pg_temp.n_audit_text('Old Orphan Google') + pg_temp.n_audit_text('203.0.113.70'), 0, 'H1 holding no email, name or IP address');
select is(pg_temp.n_audit(pg_temp.jid(71)), 3, 'H1 a young orphan''s rows are kept (the join may still be in progress)');
select is(pg_temp.n_audit(pg_temp.jid(61)) + pg_temp.n_audit('00000000-0000-0000-0000-0000000000a3'), 6, 'H1 and so are the rows of members');

-- ---------- M2 an under-18 founder keeps no profile and no name
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b7', 'Founder family', null);
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000ce', '00000000-0000-0000-0000-0000000000b7', null, 'Young Founder Two');
select pg_temp.joiner(80, 'Young Founder Two', '00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000ce', null);
select is((select own_profile_id from public.memberships where account_id = pg_temp.jid(80)), '00000000-0000-0000-0000-0000000000ce'::uuid, 'M2 setup: the founder took the pre-made bootstrap profile (managed_by is null)');
select is((select managed_by from public.profiles where id = '00000000-0000-0000-0000-0000000000ce'), null, 'M2 setup: nobody manages it');
select is(pg_temp.save(80, 'Young Founder Two', '2011-03-03'), 'under_18', 'M2 the under-18 founder is refused');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000ce'), 0, 'M2 the bootstrap profile is DELETED, not detached');
select is(pg_temp.mentions('Young Founder Two'), '', 'M2 the founder''s name is in no table of public');
select is(pg_temp.mentions('2011-03-03'), '', 'M2 nor the typed date');
select is((select count(*)::int from public.profiles where group_id = '00000000-0000-0000-0000-0000000000b7'), 0, 'M2 the bootstrap family holds no profile at all afterwards');
select is((select count(*)::int from public.groups where id = '00000000-0000-0000-0000-0000000000b7'), 1, 'M2 the group row stays (cleaning up an emptied bootstrap family is DATA_INVENTORY row 27''s follow-up)');
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b7'), 0, 'M2 and it has no member');
-- a claimed profile with a manager is a handover and is still detached and kept (decision B)
insert into public.profiles (id, group_id, full_name, date_of_birth, managed_by, relationship) values ('00000000-0000-0000-0000-0000000000cf', '00000000-0000-0000-0000-0000000000b1', 'Managed Elder Two', '1950-01-01', '00000000-0000-0000-0000-0000000000a2', 'parent');
select pg_temp.joiner(81, 'Managed Google Name', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000cf', '00000000-0000-0000-0000-0000000000a1');
select is(pg_temp.save(81, 'Managed Elder Two', '2012-12-12'), 'under_18', 'M2 control: a handed-over person with a manager who types an under-18 date is refused');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000cf' and account_id is null and full_name = 'Managed Elder Two' and date_of_birth = '1950-01-01'), 1, 'M2 control: and the managed profile is detached and kept unchanged (decision B)');
select is(pg_temp.mentions('2012-12-12'), '', 'M2 control: with the typed date in no table');
-- a profile made by redeem for the account itself (no pre-made profile) is deleted, as before
select pg_temp.joiner(82, 'Plain Young');
select is(pg_temp.save(82, 'Plain Young', '2012-01-01'), 'under_18', 'M2 control: an ordinary joiner under 18 is refused');
select is(pg_temp.mentions('Plain Young'), '', 'M2 control: and their name is nowhere');

-- ---------- L8 the age gate helper answers one question, about the caller
select is(has_function_privilege('authenticated', 'app.age_gate_open(uuid)', 'EXECUTE'), false, 'L8 authenticated can no longer execute app.age_gate_open(uuid), which answers for any account id');
select is(has_function_privilege('anon', 'app.age_gate_open(uuid)', 'EXECUTE'), false, 'L8 nor anon');
select isnt(to_regprocedure('app.my_age_gate_open()'), null, 'L8 app.my_age_gate_open() exists, with no argument');
select is(coalesce(has_function_privilege('authenticated', to_regprocedure('app.my_age_gate_open()'), 'EXECUTE'), false), true, 'L8 authenticated can execute it (the memberships policy calls it)');
select is(coalesce(has_function_privilege('anon', to_regprocedure('app.my_age_gate_open()'), 'EXECUTE'), false), false, 'L8 anon cannot');
select is((select pronargs::int from pg_proc where oid = to_regprocedure('app.my_age_gate_open()')), 0, 'L8 it takes no account id, so it can only be about the caller');
create function pg_temp.gate_as(p_account uuid) returns text language plpgsql as $$ declare r text; begin perform pg_temp.act(p_account); execute 'select app.my_age_gate_open()::text' into r; reset role; return r; exception when others then reset role; return 'error'; end $$;
select is(pg_temp.gate_as('00000000-0000-0000-0000-0000000000a3'), 'true', 'L8 for a confirmed adult (M) it is true');
select is((select count(*)::int from public.memberships) >= 4, true, 'L8 and the memberships policy that uses it still lets the superuser see the family (sanity)');
select pg_temp.joiner(83, 'Unconfirmed Person');
select is(pg_temp.gate_as(pg_temp.jid(83)), 'false', 'L8 for an account that has not done FS-1 it is false');
create function pg_temp.n_members_as(p_account uuid) returns int language plpgsql as $$ declare r int; begin perform pg_temp.act(p_account); select count(*)::int into r from public.memberships; reset role; return r; end $$;
select is(pg_temp.n_members_as('00000000-0000-0000-0000-0000000000a3') >= 4, true, 'L8 the memberships policy built on it still lets a confirmed member read the family');
select is(pg_temp.n_members_as(pg_temp.jid(83)), 0, 'L8 and an account that has not done FS-1 reads no membership, not even its own');

select * from finish();
rollback;
