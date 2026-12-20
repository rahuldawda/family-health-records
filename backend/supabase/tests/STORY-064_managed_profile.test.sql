-- STORY-064 AC1-AC6, AC9-AC10 (database level) and STORY-058 cells 14-16 for managed adults: one server function creates a managed adult and
-- its consent record together; other members see the person only while a live managed_adult consent exists. Contract:
-- docs/testing/SLICE3_ACCEPTANCE.md section 3.6. Uses the shared fixture.
--   public.create_managed_profile(p_actor uuid, p_group_id uuid, p_full_name text, p_date_of_birth date, p_relationship text,
--       p_text_version text, p_method text, p_attested boolean, p_now timestamptz default now()) returns uuid      -- the new profile id; service_role only
--   The kind is decided by the server from the date of birth in Asia/Kolkata at p_now: 18 or over is `managed_adult` (capacity caregiver_on_behalf, method
--   oral or signed_form), under 18 is `parental` (capacity parent, method button; STORY-092). p_attested is "<Name> can understand this and decide for
--   themselves" plus "<Name> understood and agreed" for an adult, "I am the parent or legal guardian" plus "I agree" for a child.
--   Errors (P0001, fixed codes): not_found (the group is not the actor's), forbidden (not owner or caregiver), invalid_name, invalid_date (null or in the
--   future), invalid_relationship (null or not one of parent, spouse_or_partner, child, sibling, grandparent, other), consent_missing (not attested, a method
--   not allowed for the kind, or a text_version not published in consent_text_versions for the kind). Checked in that order. No activity_log entry is written.
begin;
select plan(73);
\ir fixtures/rls_fixture.psql

create function pg_temp.msg(q text) returns text language plpgsql as $$ declare m text; begin execute q; return 'no error'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.mk(p_actor uuid, p_group uuid, p_name text, p_dob date, p_rel text, p_tv text, p_method text, p_att boolean, p_now timestamptz default '2026-12-20 10:00:00+00') returns uuid language plpgsql as $$
declare r uuid; begin set local role service_role; r := public.create_managed_profile(p_actor, p_group, p_name, p_dob, p_rel, p_tv, p_method, p_att, p_now); reset role; return r; end $$;
create function pg_temp.mk_msg(p_actor uuid, p_group uuid, p_name text, p_dob date, p_rel text, p_tv text, p_method text, p_att boolean) returns text language plpgsql as $$
declare m text; begin perform pg_temp.mk(p_actor, p_group, p_name, p_dob, p_rel, p_tv, p_method, p_att); return 'no error'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.sees(p_account uuid, p_profile uuid) returns int language plpgsql as $$ declare r int; begin perform pg_temp.act(p_account); select count(*)::int into r from public.profiles where id = p_profile; reset role; return r; end $$;

select has_function('public', 'create_managed_profile', array['uuid', 'uuid', 'text', 'date', 'text', 'text', 'text', 'boolean', 'timestamp with time zone'], 'STORY-064 public.create_managed_profile exists');
select is(has_function_privilege('anon', 'public.create_managed_profile(uuid,uuid,text,date,text,text,text,boolean,timestamptz)', 'EXECUTE') or has_function_privilege('authenticated', 'public.create_managed_profile(uuid,uuid,text,date,text,text,text,boolean,timestamptz)', 'EXECUTE'), false, 'STORY-064 no client can execute it (A1: the one server function is the only path, so a profile cannot exist without its consent)');
select is(has_function_privilege('service_role', 'public.create_managed_profile(uuid,uuid,text,date,text,text,text,boolean,timestamptz)', 'EXECUTE'), true, 'STORY-064 service_role can');
select is((select prosecdef and proconfig = array['search_path=""'] from pg_proc where oid = 'public.create_managed_profile(uuid,uuid,text,date,text,text,text,boolean,timestamptz)'::regprocedure), true, 'STORY-064 it is SECURITY DEFINER with an empty search_path');
select is(has_table_privilege('authenticated', 'public.profiles', 'INSERT, UPDATE, DELETE'), false, 'STORY-064 A1 a client cannot insert, update or delete profiles directly');
select is(has_table_privilege('authenticated', 'public.consent_records', 'INSERT, UPDATE, DELETE'), false, 'STORY-064 A1 nor consent records');

-- ---------- AC1 the owner adds an adult, with the person's recorded agreement
create temp table _p1 as select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '  Gita Grandma  ', '1948-08-08', 'grandparent', 'managed-985a8bdb', 'oral', true) as id;
select is((select count(*)::int from public.profiles where id = (select id from _p1) and group_id = '00000000-0000-0000-0000-0000000000b1' and account_id is null and managed_by = '00000000-0000-0000-0000-0000000000a1' and relationship = 'grandparent' and full_name = 'Gita Grandma' and date_of_birth = '1948-08-08'), 1, 'STORY-064 AC1 a profile with no account, managed_by the creator, the relationship, the trimmed name and the date of birth is created in the group');
select is((select count(*)::int from public.consent_records where subject_profile_id = (select id from _p1) and kind = 'managed_adult' and capacity = 'caregiver_on_behalf' and account_id = '00000000-0000-0000-0000-0000000000a1' and method = 'oral' and text_version = 'managed-985a8bdb' and granted_at = '2026-12-20 10:00:00+00' and withdrawn_at is null and evidence_document_id is null), 1, 'STORY-064 AC1 and, in the same call, one managed_adult consent record: capacity caregiver_on_behalf, the creator''s account, oral, the text version shown, granted_at, live, no evidence');
select is((select count(*)::int from public.consent_records where subject_profile_id = (select id from _p1)), 1, 'STORY-064 AC1 exactly one record');
select is((select approved_at from public.profiles where id = (select id from _p1)), null, 'STORY-064 AC1 an adult profile has no approval step');
select is((select count(*)::int from public.activity_log), 0, 'STORY-064 no activity entry is written for adding a managed person (the action list of STORY-070 has none)');
select is((select count(*)::int from public.accounts) , 6, 'STORY-064 no account was created for the managed person');
select lives_ok($$select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Hari Husband', '1960-01-01', 'spouse_or_partner', 'managed-985a8bdb', 'signed_form', true)$$, 'STORY-064 AC1 the method signed_form is accepted too');
select is((select method from public.consent_records where subject_profile_id = (select id from public.profiles where full_name = 'Hari Husband')), 'signed_form', 'STORY-064 AC1 and recorded as signed_form');
select is((select evidence_document_id from public.consent_records where subject_profile_id = (select id from public.profiles where full_name = 'Hari Husband')), null, 'STORY-064 edge in slice 3 the optional photographed form is always null (documents arrive in slice 4)');
select lives_ok($$select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Eighteen Today', '2008-12-20', 'other', 'managed-985a8bdb', 'oral', true)$$, 'STORY-064 AC1 a person who turns 18 today (India) is an adult: the adult path and an oral method');
select is((select kind from public.consent_records where subject_profile_id = (select id from public.profiles where full_name = 'Eighteen Today')), 'managed_adult', 'STORY-064 AC1 their record is managed_adult');
create temp table _n2 as select (select count(*)::int from public.profiles) as profiles, (select count(*)::int from public.consent_records) as consents;

-- ---------- AC2 owner and caregiver may; member and viewer may not
select lives_ok($$select pg_temp.mk('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'Chitra Caregiver Added', '1955-05-05', 'parent', 'managed-985a8bdb', 'oral', true)$$, 'STORY-064 AC2 a caregiver can add an adult');
select is((select managed_by from public.profiles where full_name = 'Chitra Caregiver Added'), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-064 AC2 managed_by is the caregiver');
select is((select account_id from public.consent_records where subject_profile_id = (select id from public.profiles where full_name = 'Chitra Caregiver Added')), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-064 AC2 and so is the consent record''s account');
update _n2 set profiles = (select count(*)::int from public.profiles), consents = (select count(*)::int from public.consent_records);
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', 'Member Added', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'forbidden', 'STORY-064 AC2 a member is denied');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000b1', 'Viewer Added', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'forbidden', 'STORY-064 AC2 a viewer is denied');
select is((select count(*)::int from public.profiles) = (select profiles from _n2) and (select count(*)::int from public.consent_records) = (select consents from _n2), true, 'STORY-064 AC2 nothing was written by the denials');

-- ---------- AC3 another group: not_found, nothing written
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b1', 'Cross Added', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'not_found', 'STORY-064 AC3 the owner of G2 adding into G1 gets not_found');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a6', '00000000-0000-0000-0000-0000000000b1', 'Cross Added', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'not_found', 'STORY-064 AC3 a member of G2 gets not_found, not forbidden');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', 'Cross Added', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'not_found', 'STORY-064 AC3 the owner of G1 adding into G2 gets not_found');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b2', 'Cross Added', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'not_found', 'STORY-064 AC3 a member of G1 into G2 gets not_found');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-0000000000b1', 'Cross Added', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'not_found', 'STORY-064 AC3 an actor who is nobody gets not_found');
select is((select count(*)::int from public.profiles) = (select profiles from _n2) and (select count(*)::int from public.consent_records) = (select consents from _n2), true, 'STORY-064 AC3 nothing was written');

-- ---------- AC4 / AC5 an invalid or missing consent means no profile and no consent row
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Consent', '1950-01-01', 'parent', 'managed-985a8bdb', 'button', true), 'consent_missing', 'STORY-064 AC4 the method button is refused for an adult (a button press by the caregiver is not the person''s agreement)');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Consent', '1950-01-01', 'parent', 'managed-985a8bdb', null, true), 'consent_missing', 'STORY-064 AC4 no method is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Consent', '1950-01-01', 'parent', 'managed-985a8bdb', 'telepathy', true), 'consent_missing', 'STORY-064 AC4 a method outside the list is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Consent', '1950-01-01', 'parent', 'managed-ffffffff', 'oral', true), 'consent_missing', 'STORY-064 AC4 a text_version that is not published is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Consent', '1950-01-01', 'parent', null, 'oral', true), 'consent_missing', 'STORY-064 AC4 no text_version is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Consent', '1950-01-01', 'parent', 'parental-2ce4c48d', 'oral', true), 'consent_missing', 'STORY-064 AC4 the parental text published for another kind does not count for an adult');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Consent', '1950-01-01', 'parent', 'privacy-0a1b2c3d', 'oral', true), 'consent_missing', 'STORY-064 AC4 nor a privacy_notice text version');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Consent', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', false), 'consent_missing', 'STORY-064 AC5 without the capacity and agreement confirmation nothing is saved');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Consent', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', null), 'consent_missing', 'STORY-064 AC5 a missing confirmation counts as not confirmed');
select is((select count(*)::int from public.profiles) = (select profiles from _n2) and (select count(*)::int from public.consent_records) = (select consents from _n2), true, 'STORY-064 AC4 AC5 neither a profile nor a consent row exists after any of the refusals');
select is((select count(*)::int from public.profiles where full_name = 'No Consent'), 0, 'STORY-064 AC4 and no profile by that name');

-- one transaction: if the consent insert fails, the profile is not saved
create function pg_temp.zz_boom() returns trigger language plpgsql as $$ begin if new.subject_profile_id is not null then raise exception 'consent_write_failed'; end if; return new; end $$;
create trigger zz_boom before insert on public.consent_records for each row execute function pg_temp.zz_boom();
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Half Saved', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'consent_write_failed', 'STORY-064 A1 if the consent record cannot be written, the call fails');
drop trigger zz_boom on public.consent_records;
select is((select count(*)::int from public.profiles where full_name = 'Half Saved'), 0, 'STORY-064 A1 and the profile was not saved (no profile without its consent)');
create function pg_temp.zz_boom2() returns trigger language plpgsql as $$ begin if new.full_name = 'Half Saved Two' then raise exception 'profile_write_failed'; end if; return new; end $$;
create trigger zz_boom2 before insert on public.profiles for each row execute function pg_temp.zz_boom2();
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Half Saved Two', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'profile_write_failed', 'STORY-064 A1 if the profile cannot be written, the call fails');
drop trigger zz_boom2 on public.profiles;
select is((select count(*)::int from public.consent_records) = (select consents from _n2), true, 'STORY-064 A1 and no consent row was left without its profile');

-- ---------- AC9 / AC10 name, date, relationship
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'invalid_name', 'STORY-064 AC9 an empty name is invalid_name');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '   ', '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'invalid_name', 'STORY-064 AC9 a blank name too');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', repeat('n', 201), '1950-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'invalid_name', 'STORY-064 AC9 a name over 200 characters too');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'No Date', null, 'parent', 'managed-985a8bdb', 'oral', true), 'invalid_date', 'STORY-064 AC9 / STORY-092 AC4 a missing date of birth is refused: the age question cannot be skipped');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Future', '2999-01-01', 'parent', 'managed-985a8bdb', 'oral', true), 'invalid_date', 'STORY-064 AC9 a date in the future is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Bad Relation', '1950-01-01', 'cousin', 'managed-985a8bdb', 'oral', true), 'invalid_relationship', 'STORY-064 AC10 a relationship outside the list is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', 'Bad Relation', '1950-01-01', null, 'managed-985a8bdb', 'oral', true), 'invalid_relationship', 'STORY-064 AC10 and so is a missing one');
select is((select count(*)::int from public.profiles) = (select profiles from _n2) and (select count(*)::int from public.consent_records) = (select consents from _n2), true, 'STORY-064 AC9 AC10 none of these wrote anything');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', '', null, 'cousin', 'x', 'telepathy', false), 'forbidden', 'STORY-064 the order of checks: a member who also sends bad data is told forbidden, not what is wrong');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '', null, 'cousin', 'x', 'telepathy', false), 'invalid_name', 'STORY-064 and the owner with everything wrong is told about the name first');

-- ---------- AC6 / STORY-058 cells 14-16: visibility follows the live consent
create temp table _p2 as select pg_temp.mk('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'Visible Vimala', '1951-01-01', 'parent', 'managed-985a8bdb', 'oral', true) as id;
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', (select id from _p2)), 1, 'STORY-064 AC6 a member sees the new person while the consent is live');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a4', (select id from _p2)), 1, 'STORY-064 AC6 a viewer too');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a5', (select id from _p2)), 0, 'STORY-064 AC6 someone in another family never does');
update public.consent_records set withdrawn_at = '2026-12-21 10:00:00+00' where subject_profile_id = (select id from _p2);
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', (select id from _p2)), 0, 'STORY-064 AC6 after the consent is withdrawn a member no longer sees the person');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a4', (select id from _p2)), 0, 'STORY-064 AC6 nor a viewer');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a2', (select id from _p2)), 1, 'STORY-064 AC6 the creator still sees the person (so the record can be fixed)');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a1', (select id from _p2)), 1, 'STORY-064 AC6 and the owner');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at) select '00000000-0000-0000-0000-0000000000a2', id, 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral', '2026-12-22 10:00:00+00' from _p2;
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', (select id from _p2)), 1, 'STORY-058 cell 16 a new live managed_adult record makes the person visible again');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c7'), 1, 'STORY-064 AC6 the fixture''s P_X (live consent) is visible to a member');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c8'), 0, 'STORY-064 AC6 and P_Y (withdrawn) is not');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c8'), 0, 'STORY-064 AC6 not to a viewer either');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c8'), 1, 'STORY-064 AC6 P_Y is still visible to its creator C');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c8'), 1, 'STORY-064 AC6 and to the owner');
-- a managed profile with no consent record at all (for example made by an older build) is visible only to its creator and the owner
insert into public.profiles (id, group_id, full_name, managed_by, relationship) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1', 'Unrecorded Uma', '00000000-0000-0000-0000-0000000000a2', 'other');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000f1'), 0, 'STORY-064 AC6 a managed profile with no consent record at all is hidden from a member');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f1'), 1, 'STORY-064 AC6 and visible to its creator');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1'), 1, 'STORY-064 AC6 and the owner');
-- the reader's own family list: an adult with an account is unaffected by any of this
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c2'), 1, 'STORY-064 AC6 a member still sees every person with a login (their own consent rule is unchanged)');

-- ---------- AC7 the person appears in every member's Family list (database part)
select is((select count(*)::int from (select pg_temp.sees('00000000-0000-0000-0000-0000000000a3', id) s from public.profiles where full_name in ('Gita Grandma', 'Hari Husband')) t where s = 1), 2, 'STORY-064 AC7 a saved managed adult with live consent is in a member''s list');
select is((select count(*)::int from (select pg_temp.sees('00000000-0000-0000-0000-0000000000a4', id) s from public.profiles where full_name in ('Gita Grandma', 'Hari Husband')) t where s = 1), 2, 'STORY-064 AC7 and in a viewer''s');

select * from finish();
rollback;
