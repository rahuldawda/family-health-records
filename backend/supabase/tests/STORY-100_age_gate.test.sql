-- STORY-100 AC5-AC8, AC11, AC12 and STORY-070 AC13: the "About you" save and the under-18 age gate, at the database level.
-- Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.5. Uses the shared fixture (every fixture account is already confirmed adult).
--   accounts.age_confirmed_at timestamptz (null until FS-1 is saved with an adult date of birth; no client can write it; no default)
--   app.my_group_id() returns null while the caller's age_confirmed_at is null (on top of the consent rule), so every policy built on it matches nothing;
--   the caller's own membership row is hidden too (a group-scoped table returns 0 rows). The caller can still read their own accounts row.
--   public.save_about_you(p_account_id uuid, p_full_name text, p_date_of_birth date, p_now timestamptz default now()) returns text   -- service_role only
--     'saved'     : the caller's own profile gets the trimmed name and the date of birth; age_confirmed_at = p_now
--     'under_18'  : (the date of birth is under 18 in Asia/Kolkata at p_now) in the same call the account, its own profile, membership, consent records,
--                   claim, activity entries and the auth user are deleted; the invite keeps used_at and gets refused_reason = 'under_18'. It returns, it does
--                   not raise, because a raise would roll the deletions back.
--     errors (P0001): not_found (no membership for the account), invalid_name (blank after trimming, or over 200 characters), invalid_date (null, or later
--                   than today in Asia/Kolkata at p_now), already_saved (age_confirmed_at is set and the call carries a different name or date of birth)
--   public.get_about_you(p_account_id uuid) returns jsonb   -- service_role only; {full_name, date_of_birth (ISO string or null), confirmed (boolean)}
--     for the account's OWN profile, readable before the gate opens: FS-1 needs it to prefill the name (and, after a handover, the saved date of birth)
--     because the gate hides every profile from the account until FS-1 is saved. errors (P0001): not_found.
begin;
select plan(122);
\ir fixtures/rls_fixture.psql

create function pg_temp.msg(q text) returns text language plpgsql as $$ declare m text; begin execute q; return 'no error'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
-- A person who joined through the real redeem_invite at 2026-12-20 10:00 UTC (so they have an account, an own profile or a handed-over one, a membership,
-- two consent records and a join entry) and has NOT yet done FS-1. Returns the account id.
create function pg_temp.joiner(n int, p_name text, p_role text default 'member', p_group uuid default '00000000-0000-0000-0000-0000000000b1', p_claim_profile uuid default null, p_inviter uuid default '00000000-0000-0000-0000-0000000000a1') returns uuid language plpgsql as $$
declare
  v_id uuid := ('00000000-0000-0000-0000-0000000001' || lpad(to_hex(n), 2, '0'))::uuid;
  v_inv uuid := ('00000000-0000-0000-0000-0000000002' || lpad(to_hex(n), 2, '0'))::uuid;
  v_email text := 'joiner' || n || '@example.test';
begin
  insert into auth.users (id, email) values (v_id, v_email);
  insert into auth.identities (provider_id, user_id, identity_data, provider) values ('sub-joiner' || n, v_id, '{}'::jsonb, 'google');
  insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by, expires_at) values (v_inv, p_group, sha256(convert_to('tok-joiner' || n, 'UTF8')), p_role, p_claim_profile, p_inviter, '2026-12-27 10:00:00+00');
  insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub) values (v_email, v_inv, '2026-12-20 10:10:00+00', p_name, 'sub-joiner' || n);
  perform public.redeem_invite(sha256(convert_to('tok-joiner' || n, 'UTF8')), v_id, 'privacy-0a1b2c3d', 'family-4e5f6a7b', 'button', '2026-12-20 10:00:00+00');
  return v_id;
end $$;
create function pg_temp.jid(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000001' || lpad(to_hex(n), 2, '0'))::uuid $$;
create function pg_temp.iid(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000002' || lpad(to_hex(n), 2, '0'))::uuid $$;
create function pg_temp.save(n int, p_name text, p_dob date, p_now timestamptz default '2026-12-20 12:00:00+00') returns text language plpgsql as $$ declare r text; begin set local role service_role; r := public.save_about_you(pg_temp.jid(n), p_name, p_dob, p_now); reset role; return r; end $$;
create function pg_temp.save_msg(n int, p_name text, p_dob date, p_now timestamptz default '2026-12-20 12:00:00+00') returns text language plpgsql as $$ declare m text; begin perform pg_temp.save(n, p_name, p_dob, p_now); return 'no error'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.about(n int) returns jsonb language plpgsql as $$ declare r jsonb; begin set local role service_role; r := public.get_about_you(pg_temp.jid(n)); reset role; return r; end $$;
create function pg_temp.mygroup(p uuid) returns uuid language plpgsql as $$ declare r uuid; begin perform pg_temp.act(p); r := app.my_group_id(); reset role; return r; end $$;
create function pg_temp.myrole(p uuid) returns text language plpgsql as $$ declare r text; begin perform pg_temp.act(p); r := app.my_role(); reset role; return r; end $$;
create function pg_temp.visible(p uuid, t text) returns int language plpgsql as $$ declare r int; begin perform pg_temp.act(p); execute format('select count(*)::int from public.%I', t) into r; reset role; return r; end $$;
-- Names of the public tables with a row that mentions a string anywhere: used for "stored nowhere".
create function pg_temp.mentions(p_text text) returns text language sql as $$
  select coalesce(string_agg(c.relname, ',' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and query_to_xml(format('select * from public.%I', c.relname), false, true, '')::text like '%' || p_text || '%' $$;
-- The tables that still hold a row about the person (by account id, own profile and email) among those the age gate must clean.
create function pg_temp.traces(n int) returns text language sql as $$
  select concat_ws(',',
    case when exists (select 1 from auth.users where id = pg_temp.jid(n) or email = 'joiner' || n || '@example.test') then 'auth.users' end,
    case when exists (select 1 from auth.identities where user_id = pg_temp.jid(n)) then 'auth.identities' end,
    case when exists (select 1 from public.accounts where id = pg_temp.jid(n)) then 'accounts' end,
    case when exists (select 1 from public.profiles where account_id = pg_temp.jid(n)) then 'profiles' end,
    case when exists (select 1 from public.memberships where account_id = pg_temp.jid(n)) then 'memberships' end,
    case when exists (select 1 from public.consent_records where account_id = pg_temp.jid(n)) then 'consent_records' end,
    case when exists (select 1 from public.invite_claims where email = 'joiner' || n || '@example.test') then 'invite_claims' end,
    case when exists (select 1 from public.activity_log where actor_account_id = pg_temp.jid(n) or target_account_id = pg_temp.jid(n)) then 'activity_log' end) $$;

-- ---------- structure
select has_function('public', 'get_about_you', array['uuid'], 'STORY-100 public.get_about_you exists (FS-1 reads the saved name and date of birth through it)');
select is(has_function_privilege('anon', 'public.get_about_you(uuid)', 'EXECUTE') or has_function_privilege('authenticated', 'public.get_about_you(uuid)', 'EXECUTE'), false, 'STORY-100 no client can execute get_about_you');
select is(has_function_privilege('service_role', 'public.get_about_you(uuid)', 'EXECUTE'), true, 'STORY-100 service_role can');
select has_function('public', 'save_about_you', array['uuid', 'text', 'date', 'timestamp with time zone'], 'STORY-100 public.save_about_you exists');
select is(has_function_privilege('anon', 'public.save_about_you(uuid,text,date,timestamptz)', 'EXECUTE'), false, 'STORY-100 anon cannot execute save_about_you');
select is(has_function_privilege('authenticated', 'public.save_about_you(uuid,text,date,timestamptz)', 'EXECUTE'), false, 'STORY-100 authenticated cannot execute it: only the Edge Function can, with the verified account id');
select is(has_function_privilege('service_role', 'public.save_about_you(uuid,text,date,timestamptz)', 'EXECUTE'), true, 'STORY-100 service_role can');
select is((select prosecdef and proconfig = array['search_path=""'] from pg_proc where oid = 'public.save_about_you(uuid,text,date,timestamptz)'::regprocedure), true, 'STORY-100 save_about_you is SECURITY DEFINER with an empty search_path');
select col_type_is('public', 'accounts', 'age_confirmed_at', 'timestamp with time zone', 'STORY-100 accounts.age_confirmed_at is a timestamptz');
select col_is_null('public', 'accounts', 'age_confirmed_at', 'STORY-100 and may be null (new accounts have not done FS-1)');
select is((select count(*)::int from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum where d.adrelid = 'public.accounts'::regclass and a.attname = 'age_confirmed_at'), 0, 'STORY-100 age_confirmed_at has no default: no account can start confirmed');
select is(has_column_privilege('authenticated', 'public.accounts', 'age_confirmed_at', 'UPDATE'), false, 'STORY-100 AC6 a client cannot write age_confirmed_at');
select is(has_table_privilege('authenticated', 'public.accounts', 'UPDATE'), false, 'STORY-100 AC6 nor update accounts at all');

-- ---------- AC6 the gate. Positive control first: the confirmed fixture member M sees the family.
select is(pg_temp.mygroup('00000000-0000-0000-0000-0000000000a3'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-100 AC6 positive control: a confirmed member with live consent gets their group');
select is(pg_temp.myrole('00000000-0000-0000-0000-0000000000a3'), 'member', 'STORY-100 AC6 positive control: and their role');
select cmp_ok(pg_temp.visible('00000000-0000-0000-0000-0000000000a3', 'profiles'), '>=', 6, 'STORY-100 AC6 positive control: M sees the family''s profiles');
select is(pg_temp.visible('00000000-0000-0000-0000-0000000000a3', 'groups'), 1, 'STORY-100 AC6 positive control: M sees their group');
select cmp_ok(pg_temp.visible('00000000-0000-0000-0000-0000000000a3', 'memberships'), '>=', 4, 'STORY-100 AC6 positive control: M sees the family''s memberships');

select pg_temp.joiner(1, 'Nina Newcomer');
select is((select age_confirmed_at from public.accounts where id = pg_temp.jid(1)), null, 'STORY-100 AC6 redeem_invite leaves age_confirmed_at null: a new account has not done FS-1');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.jid(1) and withdrawn_at is null), 2, 'STORY-100 AC6 setup: Nina has a membership and two live consent records');
select is(pg_temp.about(1), '{"full_name": "Nina Newcomer", "date_of_birth": null, "confirmed": false}'::jsonb, 'STORY-100 AC1 FS-1 is prefilled with the account''s display name and an empty date of birth, and knows it is not confirmed yet');
select is(pg_temp.mygroup(pg_temp.jid(1)), null, 'STORY-100 AC6 with no confirmed date of birth app.my_group_id() is null');
select is(pg_temp.myrole(pg_temp.jid(1)), null, 'STORY-100 AC6 and app.my_role() too');
select is(pg_temp.visible(pg_temp.jid(1), 'profiles'), 0, 'STORY-100 AC6 she sees no profile (not even her own)');
select is(pg_temp.visible(pg_temp.jid(1), 'groups'), 0, 'STORY-100 AC6 no group');
select is(pg_temp.visible(pg_temp.jid(1), 'memberships'), 0, 'STORY-100 AC6 no membership (not even her own)');
select is(pg_temp.visible(pg_temp.jid(1), 'activity_log'), 0, 'STORY-100 AC6 no activity entries (the join entry is in her own group)');
select is(pg_temp.visible(pg_temp.jid(1), 'accounts'), 1, 'STORY-100 AC6 she can still read her own account row (the app learns from it that FS-1 is due)');
select pg_temp.act(pg_temp.jid(1));
select throws_ok($$update public.profiles set full_name = 'Renamed' where account_id = '00000000-0000-0000-0000-000000000101'$$, '42501', null, 'STORY-100 AC6 no write is accepted: a direct update of her profile is denied');
select throws_ok($$insert into public.profiles (group_id, full_name) values ('00000000-0000-0000-0000-0000000000b1', 'Sneaky')$$, '42501', null, 'STORY-100 AC6 nor an insert');
select throws_ok($$update public.accounts set age_confirmed_at = now() where id = '00000000-0000-0000-0000-000000000101'$$, '42501', null, 'STORY-100 AC6 she cannot open the gate herself by writing age_confirmed_at');
select throws_ok($$update public.memberships set role = 'owner' where account_id = '00000000-0000-0000-0000-000000000101'$$, '42501', null, 'STORY-100 AC6 nor promote herself');
reset role;
select is((select full_name from public.profiles where account_id = pg_temp.jid(1)), 'Nina Newcomer', 'STORY-100 AC6 nothing was written');

-- the admin functions follow the same gate: an owner who has not confirmed sees no family
update public.accounts set age_confirmed_at = null where id = '00000000-0000-0000-0000-0000000000a1';
set local role service_role;
select is(pg_temp.msg($$select public.change_member_role('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', 'viewer')$$), 'not_found', 'STORY-100 AC6 an unconfirmed owner cannot change roles (not_found, like RLS)');
select is(pg_temp.msg($$select public.transfer_ownership('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2')$$), 'not_found', 'STORY-100 AC6 nor transfer ownership');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', sha256('\x01'::bytea), 'member', true)$$), 'not_found', 'STORY-100 AC6 nor create an invite');
select is(pg_temp.msg($$select public.list_open_invites('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1')$$), 'not_found', 'STORY-100 AC6 nor list invites');
reset role;
update public.accounts set age_confirmed_at = '2026-12-01 09:00:00+00' where id = '00000000-0000-0000-0000-0000000000a1';
-- consent is still required on top of the date of birth
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where account_id = '00000000-0000-0000-0000-0000000000a3' and kind = 'family_visibility';
select is(pg_temp.mygroup('00000000-0000-0000-0000-0000000000a3'), null, 'STORY-100 AC6 a confirmed adult who withdrew consent still gets no group');
update public.consent_records set withdrawn_at = null where account_id = '00000000-0000-0000-0000-0000000000a3' and kind = 'family_visibility';

-- ---------- AC5 an adult date of birth saves the name and the date, and opens the gate
select is(pg_temp.save(1, '  Nina Newcomer-Rao  ', '1988-04-09'), 'saved', 'STORY-100 AC5 an adult date of birth is saved');
select is((select full_name from public.profiles where account_id = pg_temp.jid(1)), 'Nina Newcomer-Rao', 'STORY-100 AC5 the trimmed name is on her own profile');
select is((select date_of_birth from public.profiles where account_id = pg_temp.jid(1)), '1988-04-09'::date, 'STORY-100 AC5 and the date of birth');
select is((select age_confirmed_at from public.accounts where id = pg_temp.jid(1)), '2026-12-20 12:00:00+00'::timestamptz, 'STORY-100 AC5 age_confirmed_at is the save time (injected clock)');
select is(pg_temp.mygroup(pg_temp.jid(1)), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-100 AC5 from then on app.my_group_id() returns her group');
select is(pg_temp.myrole(pg_temp.jid(1)), 'member', 'STORY-100 AC5 and her role');
select cmp_ok(pg_temp.visible(pg_temp.jid(1), 'profiles'), '>=', 6, 'STORY-100 AC5 she now sees the family''s profiles');
select cmp_ok(pg_temp.visible(pg_temp.jid(1), 'memberships'), '>=', 4, 'STORY-100 AC5 and memberships');
select is((select count(*)::int from public.profiles where group_id = '00000000-0000-0000-0000-0000000000b1' and account_id = pg_temp.jid(1)), 1, 'STORY-100 AC5 she still has exactly one own profile (no new one was made)');
select is(pg_temp.save(1, 'Nina Newcomer-Rao', '1988-04-09', '2026-12-20 13:00:00+00'), 'saved', 'STORY-100 edge a repeated Continue with the same values answers saved');
select is((select age_confirmed_at from public.accounts where id = pg_temp.jid(1)), '2026-12-20 12:00:00+00'::timestamptz, 'STORY-100 edge and changes nothing (the first confirmation time stands)');
select is(pg_temp.save_msg(1, 'Nina Newcomer-Rao', '1990-01-01'), 'already_saved', 'STORY-100 edge a different date of birth after a save is refused (editing details is a later story)');
select is(pg_temp.save_msg(1, 'Someone Else', '1988-04-09'), 'already_saved', 'STORY-100 edge and so is a different name');
select is(pg_temp.save_msg(1, 'Nina Newcomer-Rao', '2015-01-01'), 'already_saved', 'STORY-100 edge an under-18 date after a save never deletes a confirmed adult''s account');
select is(pg_temp.traces(1), 'auth.users,auth.identities,accounts,profiles,memberships,consent_records,activity_log', 'STORY-100 edge the confirmed account is intact after the refused calls (every table still holds her)');
select is((select date_of_birth from public.profiles where account_id = pg_temp.jid(1)), '1988-04-09'::date, 'STORY-100 edge and her date of birth is unchanged');

-- ---------- validation: nothing is written on an error
select pg_temp.joiner(2, 'Vera Validation');
select is(pg_temp.save_msg(2, '', '1990-01-01'), 'invalid_name', 'STORY-100 AC4 an empty name is invalid_name');
select is(pg_temp.save_msg(2, '   ', '1990-01-01'), 'invalid_name', 'STORY-100 AC4 a blank name too');
select is(pg_temp.save_msg(2, null, '1990-01-01'), 'invalid_name', 'STORY-100 AC4 a null name too');
select is(pg_temp.save_msg(2, repeat('x', 201), '1990-01-01'), 'invalid_name', 'STORY-100 AC4 a name over 200 characters too');
select is(pg_temp.save_msg(2, 'Vera Validation', null), 'invalid_date', 'STORY-100 AC3 a missing date is invalid_date');
select is(pg_temp.save_msg(2, 'Vera Validation', '2026-12-21'), 'invalid_date', 'STORY-100 AC3 a date after today in India is invalid_date');
select is(pg_temp.save_msg(2, 'Vera Validation', '2026-12-21', '2026-12-20 18:29:59+00'), 'invalid_date', 'STORY-100 AC3 a date one second before midnight in India is still tomorrow');
select is((select age_confirmed_at from public.accounts where id = pg_temp.jid(2)), null, 'STORY-100 AC4 none of the errors confirmed the account');
select is((select full_name from public.profiles where account_id = pg_temp.jid(2)), 'Vera Validation', 'STORY-100 AC4 nor changed the profile');
select pg_temp.joiner(3, 'Walt Whitespace');
select is(pg_temp.save_msg(99, 'Nobody', '1985-02-02'), 'not_found', 'STORY-100 an account that does not exist is not_found');
select is((select pg_temp.msg('select pg_temp.about(98)')), 'not_found', 'STORY-100 get_about_you for an account that does not exist is not_found');
insert into auth.users (id, email) values (pg_temp.jid(5), 'joiner5@example.test');
insert into public.accounts (id, display_name) values (pg_temp.jid(5), 'Removed Person');
select is(pg_temp.save_msg(5, 'Removed Person', '1985-02-02'), 'not_found', 'STORY-100 an account whose membership was removed is not_found');
select is((select age_confirmed_at from public.accounts where id = pg_temp.jid(5)), null, 'STORY-100 and gains nothing');

-- ---------- AC7 boundary at the 18th birthday, in India
select pg_temp.joiner(10, 'Bea Boundary'); select pg_temp.joiner(11, 'Cal Boundary'); select pg_temp.joiner(12, 'Dee Boundary'); select pg_temp.joiner(13, 'Eli Boundary');
select is(pg_temp.save(10, 'Bea Boundary', '2008-12-20', '2026-12-20 12:00:00+00'), 'saved', 'STORY-100 AC7 a person whose 18th birthday is today is accepted');
select is(pg_temp.save(11, 'Cal Boundary', '2008-12-21', '2026-12-20 12:00:00+00'), 'under_18', 'STORY-100 AC7 a person whose 18th birthday is tomorrow is refused');
select is(pg_temp.save(12, 'Dee Boundary', '2008-12-21', '2026-12-20 18:29:59+00'), 'under_18', 'STORY-100 AC7 at 23:59:59 India time on the 20th the 21st is still tomorrow: refused');
select is(pg_temp.save(13, 'Eli Boundary', '2008-12-21', '2026-12-20 18:30:00+00'), 'saved', 'STORY-100 AC7 at midnight India time (18:30 UTC, when the UTC date is still the 20th) the 21st is today: accepted');
select is(pg_temp.traces(11) || pg_temp.traces(12), '', 'STORY-100 AC7 the refused ones left nothing behind');
select is(pg_temp.mygroup(pg_temp.jid(13)), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-100 AC7 and the accepted one is in');
select pg_temp.joiner(14, 'Fay Leap'); select pg_temp.joiner(15, 'Gus Leap');
select is(pg_temp.save(14, 'Fay Leap', '2008-02-29', '2026-02-28 12:00:00+00'), 'under_18', 'STORY-100 AC7 a 29 February birth is not yet 18 on 28 February (contract: the 18th birthday is 1 March in a year without a 29 February)');
select is(pg_temp.save(15, 'Gus Leap', '2008-02-29', '2026-03-01 12:00:00+00'), 'saved', 'STORY-100 AC7 and is 18 on 1 March');
select pg_temp.joiner(16, 'Hal Newborn');
select is(pg_temp.save(16, 'Hal Newborn', '2026-12-21', '2026-12-20 18:30:00+00'), 'under_18', 'STORY-100 AC3 a date that is today in India is a valid date (not invalid_date) and, being a newborn, is under 18');

-- ---------- AC8 under 18: everything about the person is gone, in the same call
select pg_temp.joiner(20, 'Young Person');
select is((select count(*)::int from public.activity_log where action = 'join' and actor_account_id = pg_temp.jid(20)), 1, 'STORY-100 AC8 setup: the redeem wrote the join entry');
select is((select count(*)::int from public.consent_records where account_id = pg_temp.jid(20)), 2, 'STORY-100 AC8 setup: two consent records');
create temp table _others as select
  (select count(*)::int from public.accounts) as accounts, (select count(*)::int from public.profiles) as profiles, (select count(*)::int from public.memberships) as memberships,
  (select count(*)::int from public.consent_records where account_id <> pg_temp.jid(20)) as consents, (select count(*)::int from auth.users) as users;
select is(pg_temp.save(20, 'Young Person', '2012-05-17'), 'under_18', 'STORY-100 AC8 a date of birth under 18 is refused: the call answers under_18 (it returns, it does not raise, so the deletions stand)');
select is(pg_temp.traces(20), '', 'STORY-100 AC8 no row about the person remains in auth.users, auth.identities, accounts, profiles, memberships, consent_records, invite_claims or activity_log');
select is((select count(*)::int from public.activity_log where action = 'join' and actor_account_id is null), 0, 'STORY-070 AC13 no join entry with a nulled actor is left either (the entry is deleted before the account, so the foreign key cannot orphan it)');
select is((select count(*)::int from public.activity_log where invite_id = pg_temp.iid(20)), 0, 'STORY-070 AC13 and no entry points at the invite they used');
select is(pg_temp.mentions('2012-05-17'), '', 'STORY-100 AC8 the date of birth is stored nowhere: no row of any table in public mentions it');
select is(pg_temp.mentions('Young Person'), '', 'STORY-100 AC8 nor the name');
select is(pg_temp.mentions('joiner20@example.test'), '', 'STORY-100 AC8 nor the email');
select is((select count(*)::int from auth.users where email = 'joiner20@example.test'), 0, 'STORY-100 AC8 the Supabase sign-in (the auth user) is gone');
select is((select count(*)::int from auth.sessions where user_id = pg_temp.jid(20)), 0, 'STORY-100 AC8 and any session');
select is((select count(*)::int from auth.refresh_tokens where user_id = pg_temp.jid(20)::text), 0, 'STORY-100 AC8 and any refresh token');
select is((select used_at from public.invites where id = pg_temp.iid(20)), '2026-12-20 10:00:00+00'::timestamptz, 'STORY-100 AC8 the invite keeps used_at (it was used at the redeem)');
select is((select refused_reason from public.invites where id = pg_temp.iid(20)), 'under_18', 'STORY-100 AC8 and gets the reason under_18');
select is((select used_by from public.invites where id = pg_temp.iid(20)), null, 'STORY-100 AC8 and no longer names the account that used it');
select is((select count(*)::int from public.invites where id = pg_temp.iid(20) and group_id = '00000000-0000-0000-0000-0000000000b1' and role = 'member'), 1, 'STORY-100 AC8 the invite row itself stays (the owner sees why it did not work)');
select is((select count(*)::int from public.accounts) = (select accounts from _others) - 1 and (select count(*)::int from public.profiles) = (select profiles from _others) - 1 and (select count(*)::int from public.memberships) = (select memberships from _others) - 1 and (select count(*)::int from public.consent_records) = (select consents from _others) and (select count(*)::int from auth.users) = (select users from _others) - 1, true, 'STORY-100 AC8 exactly one account, one profile, one membership, two consent records and one auth user went: nobody else lost anything');
select is(pg_temp.save_msg(20, 'Young Person', '2012-05-17'), 'not_found', 'STORY-100 AC8 a second attempt finds nobody (and cannot recreate anything)');
select is(pg_temp.mygroup(pg_temp.jid(20)), null, 'STORY-100 AC8 and the person has no group, as nobody');
set local role service_role;
select is((select e->>'status' from jsonb_array_elements(public.list_open_invites('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '2026-12-21 10:00:00+00')) e where e->>'id' = pg_temp.iid(20)::text), 'refused_under_18', 'STORY-066 AC5 the owner''s invite list shows the refused invite as refused_under_18');
reset role;
-- the under-18 date of birth never reaches any later row either
select pg_temp.joiner(21, 'Next Person');
select is(pg_temp.mentions('2012-05-17'), '', 'STORY-100 AC8 and still nowhere after the next joiner');

-- ---------- AC8 under 18 with a different role
select pg_temp.joiner(22, 'Young Caregiver', 'caregiver');
select is(pg_temp.save(22, 'Young Caregiver', '2010-01-01'), 'under_18', 'STORY-100 AC8 the role does not change the rule (a caregiver invite)');
select is(pg_temp.traces(22), '', 'STORY-100 AC8 and nothing remains');
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b1' and role = 'owner'), 1, 'STORY-100 AC8 the family still has its owner');

-- ---------- AC11 handover: the saved name and date are shown, the gate stays closed until the person confirms
select pg_temp.joiner(30, 'Xavier From Google', 'member', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000a2');
select is((select own_profile_id from public.memberships where account_id = pg_temp.jid(30)), '00000000-0000-0000-0000-0000000000c7'::uuid, 'STORY-100 AC11 setup: the handover linked P_X as the own profile');
select is((select date_of_birth from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'), '1950-03-12'::date, 'STORY-100 AC11 setup: P_X already holds the caregiver''s saved date of birth');
select is(pg_temp.mygroup(pg_temp.jid(30)), null, 'STORY-100 AC11 a saved date of birth on the claimed profile does not open the gate: the person confirms their own details first');
select is(pg_temp.about(30), '{"full_name": "Xavier Xtra", "date_of_birth": "1950-03-12", "confirmed": false}'::jsonb, 'STORY-100 AC11 FS-1 shows the profile''s saved name and date of birth, not yet confirmed');
select is(pg_temp.save(30, 'Xavier Xtra Senior', '1950-03-12'), 'saved', 'STORY-100 AC11 confirming (and correcting the name) saves');
select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000c7'), 'Xavier Xtra Senior', 'STORY-100 AC11 on the same profile: the corrected name is on P_X, not on a new profile');
select is((select count(*)::int from public.profiles where account_id = pg_temp.jid(30)), 1, 'STORY-100 AC11 no second profile exists');
select is(pg_temp.about(30), '{"full_name": "Xavier Xtra Senior", "date_of_birth": "1950-03-12", "confirmed": true}'::jsonb, 'STORY-100 AC11 afterwards get_about_you reports it confirmed');
select is(pg_temp.mygroup(pg_temp.jid(30)), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-100 AC11 and the gate is open');
-- S4-4 H2: a withdrawn profile cannot be handed over; P_Y's consent is live again for this cell (test data only)
update public.consent_records set withdrawn_at = null where subject_profile_id = '00000000-0000-0000-0000-0000000000c8';
select pg_temp.joiner(31, 'Yara Younger', 'member', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-0000000000a2');
select is(pg_temp.save(31, 'Yara Yonder', '2012-12-12'), 'under_18', 'STORY-100 AC11 the same under-18 rule applies to a corrected date on a handed-over profile');
select is(pg_temp.traces(31), '', 'STORY-100 AC11 no account, auth user, membership, consent record, claim or entry remains for her');
select is(pg_temp.mentions('2012-12-12'), '', 'STORY-100 AC11 and the under-18 date is stored nowhere (what becomes of the managed profile itself is a question for the team lead, contract section 7)');

-- ---------- AC12 the first owner, through the bootstrap invite, goes through FS-1 too
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b8', 'Bootstrap family', null);
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000c0', '00000000-0000-0000-0000-0000000000b8', null, 'Founder Person');
select pg_temp.joiner(40, 'Founder Person', 'owner', '00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000c0', null);
select is((select role from public.memberships where account_id = pg_temp.jid(40)), 'owner', 'STORY-100 AC12 setup: the founder is the owner');
select is(pg_temp.mygroup(pg_temp.jid(40)), null, 'STORY-100 AC12 the founder sees nothing until FS-1 is saved');
select is(pg_temp.save(40, 'Founder Person', '1972-06-15'), 'saved', 'STORY-100 AC12 an adult founder is saved');
select is(pg_temp.mygroup(pg_temp.jid(40)), '00000000-0000-0000-0000-0000000000b8'::uuid, 'STORY-100 AC12 and then sees the family');
insert into public.groups (id, name, created_by) values ('00000000-0000-0000-0000-0000000000b7', 'Second bootstrap family', null);
insert into public.profiles (id, group_id, account_id, full_name) values ('00000000-0000-0000-0000-0000000000ce', '00000000-0000-0000-0000-0000000000b7', null, 'Young Founder');
select pg_temp.joiner(42, 'Young Founder', 'owner', '00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000ce', null);
select is(pg_temp.save(42, 'Young Founder', '2011-03-03'), 'under_18', 'STORY-100 AC12 an under-18 founder is refused like anyone');
select is(pg_temp.traces(42), '', 'STORY-100 AC12 and nothing about the founder remains');
select is((select count(*)::int from public.memberships where group_id = '00000000-0000-0000-0000-0000000000b7'), 0, 'STORY-100 edge the bootstrap family is left with no member (cleaning it up is DATA_INVENTORY row 27''s follow-up)');
select is((select count(*)::int from public.groups where id = '00000000-0000-0000-0000-0000000000b7'), 1, 'STORY-100 edge and the group row itself is not deleted by this story');

-- ---------- the gate and the rest of the family are independent
select is(pg_temp.mygroup('00000000-0000-0000-0000-0000000000a1'), '00000000-0000-0000-0000-0000000000b1'::uuid, 'STORY-100 the confirmed owner of the fixture still has the group after all of the above');
select is(pg_temp.mygroup('00000000-0000-0000-0000-0000000000a5'), '00000000-0000-0000-0000-0000000000b2'::uuid, 'STORY-100 and so does the other family''s owner');

select * from finish();
rollback;
