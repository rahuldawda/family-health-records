-- STORY-092 AC1, AC2, AC4-AC9, AC11 (database level; AC3 is slice 4): a child's profile needs the parent's recorded attestation and the owner's approval.
-- Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.6. Uses the shared fixture (P_K waits for approval, P_K2 is approved by O).
-- The child path of public.create_managed_profile (see STORY-064_managed_profile.test.sql): a date of birth under 18 in Asia/Kolkata at p_now means
-- kind parental, capacity parent, method button, text version published for `parental`, p_attested = "I am the parent or legal guardian" plus "I agree".
-- A child created by the owner is approved at once (approved_at = p_now, approved_by = the owner); one created by a caregiver waits (both null).
--   public.approve_child_profile(p_actor uuid, p_profile_id uuid, p_now timestamptz default now()) returns void       -- service_role only
--   public.decline_child_profile(p_actor uuid, p_profile_id uuid) returns void                                        -- service_role only
-- Errors (P0001): not_found (the profile is not in the actor's group, or does not exist), forbidden (not the owner), invalid_target (not a child profile,
-- or for decline one that is already approved). Approving an approved child again changes nothing. Declining deletes the profile and its consent record(s)
-- and nothing else is written anywhere (S3-Q1; no notice for the creator, design decision 20 Dec 2026).
begin;
select plan(89);
\ir fixtures/rls_fixture.psql

create function pg_temp.msg(q text) returns text language plpgsql as $$ declare m text; begin execute q; return 'no error'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.mk(p_actor uuid, p_name text, p_dob date, p_tv text, p_method text, p_att boolean, p_group uuid default '00000000-0000-0000-0000-0000000000b1', p_now timestamptz default '2026-12-20 10:00:00+00') returns uuid language plpgsql as $$
declare r uuid; begin set local role service_role; r := public.create_managed_profile(p_actor, p_group, p_name, p_dob, 'child', p_tv, p_method, p_att, p_now); reset role; return r; end $$;
create function pg_temp.mk_msg(p_actor uuid, p_name text, p_dob date, p_tv text, p_method text, p_att boolean, p_group uuid default '00000000-0000-0000-0000-0000000000b1') returns text language plpgsql as $$
declare m text; begin perform pg_temp.mk(p_actor, p_name, p_dob, p_tv, p_method, p_att, p_group); return 'no error'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.sees(p_account uuid, p_profile uuid) returns int language plpgsql as $$ declare r int; begin perform pg_temp.act(p_account); select count(*)::int into r from public.profiles where id = p_profile; reset role; return r; end $$;
create function pg_temp.approve_msg(p_actor uuid, p_profile uuid, p_now timestamptz default '2026-12-21 09:00:00+00') returns text language plpgsql as $$ declare m text; begin set local role service_role; perform public.approve_child_profile(p_actor, p_profile, p_now); reset role; return 'no error'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.decline_msg(p_actor uuid, p_profile uuid) returns text language plpgsql as $$ declare m text; begin set local role service_role; perform public.decline_child_profile(p_actor, p_profile); reset role; return 'no error'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
-- row counts of every table in public, as one jsonb: a decline must change only profiles and consent_records
create function pg_temp.counts() returns jsonb language sql as $$
  select jsonb_object_agg(c.relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', c.relname), false, true, '')))[1]::text::int)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' $$;
create function pg_temp.mentions(p_text text) returns text language sql as $$
  select coalesce(string_agg(c.relname, ',' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and query_to_xml(format('select * from public.%I', c.relname), false, true, '')::text like '%' || p_text || '%' $$;

select has_function('public', 'approve_child_profile', array['uuid', 'uuid', 'timestamp with time zone'], 'STORY-092 public.approve_child_profile exists');
select has_function('public', 'decline_child_profile', array['uuid', 'uuid'], 'STORY-092 public.decline_child_profile exists');
select is(has_function_privilege('anon', 'public.approve_child_profile(uuid,uuid,timestamptz)', 'EXECUTE') or has_function_privilege('authenticated', 'public.approve_child_profile(uuid,uuid,timestamptz)', 'EXECUTE') or has_function_privilege('anon', 'public.decline_child_profile(uuid,uuid)', 'EXECUTE') or has_function_privilege('authenticated', 'public.decline_child_profile(uuid,uuid)', 'EXECUTE'), false, 'STORY-092 no client can execute either function');
select is(has_function_privilege('service_role', 'public.approve_child_profile(uuid,uuid,timestamptz)', 'EXECUTE') and has_function_privilege('service_role', 'public.decline_child_profile(uuid,uuid)', 'EXECUTE'), true, 'STORY-092 service_role can execute both');
select is((select bool_and(prosecdef and proconfig = array['search_path=""']) from pg_proc where proname in ('approve_child_profile', 'decline_child_profile') and pronamespace = 'public'::regnamespace), true, 'STORY-092 both are SECURITY DEFINER with an empty search_path');

-- ---------- AC1 / AC2 a child created by the owner: the parental record, approved at once
create temp table _k1 as select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', 'Kala Kid', '2016-03-03', 'parental-2ce4c48d', 'button', true) as id;
select is((select count(*)::int from public.profiles where id = (select id from _k1) and account_id is null and managed_by = '00000000-0000-0000-0000-0000000000a1' and relationship = 'child' and date_of_birth = '2016-03-03'), 1, 'STORY-092 AC2 the child profile is created: no account, managed by the adult, the date of birth');
select is((select count(*)::int from public.consent_records where subject_profile_id = (select id from _k1) and kind = 'parental' and capacity = 'parent' and method = 'button' and account_id = '00000000-0000-0000-0000-0000000000a1' and text_version = 'parental-2ce4c48d' and granted_at = '2026-12-20 10:00:00+00' and withdrawn_at is null and evidence_document_id is null), 1, 'STORY-092 AC2 with one parental record: kind parental, capacity parent, method button, subject the child, account the signed-in adult, the C10 text version, granted_at, no evidence');
select is((select count(*)::int from public.consent_records where subject_profile_id = (select id from _k1)), 1, 'STORY-092 AC2 exactly one');
select is((select approved_at from public.profiles where id = (select id from _k1)), '2026-12-20 10:00:00+00'::timestamptz, 'STORY-092 AC7 a child created by the owner is approved at once (the time of creation)');
select is((select approved_by from public.profiles where id = (select id from _k1)), '00000000-0000-0000-0000-0000000000a1'::uuid, 'STORY-092 AC7 approved by the owner');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', (select id from _k1)), 1, 'STORY-092 AC7 so every member can read it');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a4', (select id from _k1)), 1, 'STORY-092 AC7 a viewer too');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a5', (select id from _k1)), 0, 'STORY-092 AC7 and nobody in another family');
select is((select count(*)::int from public.activity_log), 0, 'STORY-092 out of scope: approving or adding a child writes no activity entry');
select is((select count(*)::int from public.accounts), 6, 'STORY-092 AC10 no account exists for the child (OD-009)');

-- the day before, the day of and the day after the 18th birthday (India time at p_now)
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Day Before', '2008-12-21', 'managed-985a8bdb', 'oral', true), 'consent_missing', 'STORY-092 AC1 a person whose 18th birthday is tomorrow is a child: the adult method and text are refused');
select lives_ok($$select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', 'Day Before', '2008-12-21', 'parental-2ce4c48d', 'button', true, '00000000-0000-0000-0000-0000000000b1', '2026-12-20 10:00:00+00')$$, 'STORY-092 AC1 the parental step is the one that works for them');
select is((select kind from public.consent_records where subject_profile_id = (select id from public.profiles where full_name = 'Day Before')), 'parental', 'STORY-092 AC1 and the record is parental');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Day Of', '2008-12-20', 'parental-2ce4c48d', 'button', true), 'consent_missing', 'STORY-092 AC1 on the 18th birthday the person is an adult: the parental step is refused');
select lives_ok($$select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', 'Day Of', '2008-12-20', 'managed-985a8bdb', 'oral', true)$$, 'STORY-092 AC1 and the adult path works');
select lives_ok($$select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', 'Day After', '2008-12-19', 'managed-985a8bdb', 'signed_form', true)$$, 'STORY-092 AC1 the day after too');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Day After', '2008-12-19', 'parental-2ce4c48d', 'button', true), 'consent_missing', 'STORY-092 AC1 and the parental step is refused for them');
select lives_ok($$select pg_temp.mk('00000000-0000-0000-0000-0000000000a1', 'Midnight India', '2008-12-21', 'managed-985a8bdb', 'oral', true, '00000000-0000-0000-0000-0000000000b1', '2026-12-20 18:30:00+00')$$, 'STORY-092 S3-Q2 at 18:30 UTC on the 20th it is the 21st in India: the person is 18 today, the adult path works');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'Day Before', '2008-12-21', 'parental-2ce4c48d', 'button', false), 'consent_missing', 'STORY-092 AC1 the parental step also needs the attestation ("I am the parent or legal guardian" and "I agree")');
select is((select count(*)::int from public.profiles where full_name = 'Day Before'), 1, 'STORY-092 AC1 and nothing was saved for the refused attempt (still one, from the earlier success)');

-- ---------- AC4 the date of birth cannot be skipped
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a1', 'No Date Kid', null, 'parental-2ce4c48d', 'button', true), 'invalid_date', 'STORY-092 AC4 a request without a date of birth is refused');
select is((select count(*)::int from public.profiles where full_name = 'No Date Kid'), 0, 'STORY-092 AC4 and nothing is saved');

-- ---------- AC5 only the owner or a caregiver; AC6 consent shape
create temp table _n3 as select (select count(*)::int from public.profiles) as profiles, (select count(*)::int from public.consent_records) as consents;
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a3', 'Member Kid', '2016-01-01', 'parental-2ce4c48d', 'button', true), 'forbidden', 'STORY-092 AC5 / A3 a member cannot add a child');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a4', 'Viewer Kid', '2016-01-01', 'parental-2ce4c48d', 'button', true), 'forbidden', 'STORY-092 AC5 / A3 a viewer cannot');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a5', 'Cross Kid', '2016-01-01', 'parental-2ce4c48d', 'button', true), 'not_found', 'STORY-092 AC5 someone from another family gets not_found');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a2', 'Oral Kid', '2016-01-01', 'parental-2ce4c48d', 'oral', true), 'consent_missing', 'STORY-092 AC6 a child with the method oral is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a2', 'Signed Kid', '2016-01-01', 'parental-2ce4c48d', 'signed_form', true), 'consent_missing', 'STORY-092 AC6 signed_form too');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a2', 'No Method Kid', '2016-01-01', 'parental-2ce4c48d', null, true), 'consent_missing', 'STORY-092 AC6 no method too');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a2', 'Wrong Text Kid', '2016-01-01', 'managed-985a8bdb', 'button', true), 'consent_missing', 'STORY-092 AC6 the managed-adult text does not count as the parental text');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a2', 'Unpublished Kid', '2016-01-01', 'parental-ffffffff', 'button', true), 'consent_missing', 'STORY-092 AC6 an unpublished text_version is refused');
select is(pg_temp.mk_msg('00000000-0000-0000-0000-0000000000a2', 'Null Text Kid', '2016-01-01', null, 'button', true), 'consent_missing', 'STORY-092 AC6 a missing text_version is refused');
select is((select count(*)::int from public.profiles) = (select profiles from _n3) and (select count(*)::int from public.consent_records) = (select consents from _n3), true, 'STORY-092 AC5 AC6 no profile and no consent row exists after any of those refusals');

-- ---------- AC7 a child added by a caregiver waits for the owner
create temp table _k2 as select pg_temp.mk('00000000-0000-0000-0000-0000000000a2', 'Wait Wanda Kid', '2017-07-07', 'parental-2ce4c48d', 'button', true) as id;
select is((select approved_at is null and approved_by is null from public.profiles where id = (select id from _k2)), true, 'STORY-092 AC7 a child created by a caregiver is waiting: no approval yet');
select is((select managed_by from public.profiles where id = (select id from _k2)), '00000000-0000-0000-0000-0000000000a2'::uuid, 'STORY-092 AC7 managed by the caregiver, who is the creator');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a2', (select id from _k2)), 1, 'STORY-092 AC7 the creator can read it');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a1', (select id from _k2)), 1, 'STORY-092 AC7 the owner can read it');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', (select id from _k2)), 0, 'STORY-092 AC7 a member cannot');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a4', (select id from _k2)), 0, 'STORY-092 AC7 nor a viewer');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c9'), 0, 'STORY-058 cell 15 the fixture''s waiting child P_K is hidden from a member');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ca'), 1, 'STORY-058 cell 15 and the approved child P_K2 is visible');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c9'), 1, 'STORY-058 cell 15 P_K is visible to its creator C');
-- the creator is not a child's lasting reader: another caregiver who did not create it does not see a waiting child
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'c2@example.test');
insert into public.accounts (id, display_name, age_confirmed_at) values ('00000000-0000-0000-0000-0000000000a7', 'Second Caregiver', '2026-12-01 09:00:00+00');
insert into public.profiles (id, group_id, account_id, full_name, date_of_birth) values ('00000000-0000-0000-0000-0000000000f7', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a7', 'Second Caregiver', '1982-02-02');
insert into public.memberships (account_id, group_id, role, own_profile_id) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000b1', 'caregiver', '00000000-0000-0000-0000-0000000000f7');
insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values ('00000000-0000-0000-0000-0000000000a7', 'privacy_notice', 'self', 'privacy-0a1b2c3d', 'button', '2026-12-01 09:00:00+00'), ('00000000-0000-0000-0000-0000000000a7', 'family_visibility', 'self', 'family-4e5f6a7b', 'button', '2026-12-01 09:00:00+00');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a7', (select id from _k2)), 0, 'STORY-092 AC7 a second caregiver, who did not create the child, cannot read it while it waits (only the creator and the owner can)');

-- ---------- AC7 / AC8 approval
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a2', (select id from _k2)), 'forbidden', 'STORY-092 AC8 the creating caregiver cannot approve their own child');
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a3', (select id from _k2)), 'forbidden', 'STORY-092 AC8 a member cannot approve');
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a4', (select id from _k2)), 'forbidden', 'STORY-092 AC8 a viewer cannot approve');
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a5', (select id from _k2)), 'not_found', 'STORY-092 AC8 the owner of another family gets not_found');
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a6', (select id from _k2)), 'not_found', 'STORY-092 AC8 a member of another family gets not_found, not forbidden');
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f9'), 'not_found', 'STORY-092 AC8 a profile that does not exist is not_found');
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7'), 'invalid_target', 'STORY-092 AC8 approving an adult managed profile is invalid_target');
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c3'), 'invalid_target', 'STORY-092 AC8 and approving a member''s own profile is invalid_target');
select is((select approved_at is null from public.profiles where id = (select id from _k2)), true, 'STORY-092 AC8 after all the refusals the child is still waiting');
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a1', (select id from _k2), '2026-12-21 09:00:00+00'), 'no error', 'STORY-092 AC7 the owner approves');
select is((select approved_at from public.profiles where id = (select id from _k2)), '2026-12-21 09:00:00+00'::timestamptz, 'STORY-092 AC7 approved_at is the approval time');
select is((select approved_by from public.profiles where id = (select id from _k2)), '00000000-0000-0000-0000-0000000000a1'::uuid, 'STORY-092 AC7 approved_by is the owner');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', (select id from _k2)), 1, 'STORY-092 AC7 now every member can read the child');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a4', (select id from _k2)), 1, 'STORY-092 AC7 a viewer too');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a7', (select id from _k2)), 1, 'STORY-092 AC7 and the second caregiver');
select is(pg_temp.approve_msg('00000000-0000-0000-0000-0000000000a1', (select id from _k2), '2026-12-22 09:00:00+00'), 'no error', 'STORY-092 AC7 approving again is accepted');
select is((select approved_at from public.profiles where id = (select id from _k2)), '2026-12-21 09:00:00+00'::timestamptz, 'STORY-092 AC7 and changes nothing (the first approval time stands)');
select is((select count(*)::int from public.activity_log), 0, 'STORY-092 out of scope: approval writes no activity entry');
-- consent still matters after approval: a withdrawn parental record hides an approved child again
update public.consent_records set withdrawn_at = '2026-12-23 10:00:00+00' where subject_profile_id = (select id from _k2);
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', (select id from _k2)), 0, 'STORY-092 AC7 an approved child whose parental consent is withdrawn is hidden from members again');
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a1', (select id from _k2)), 1, 'STORY-092 AC7 and still visible to the owner');
update public.consent_records set withdrawn_at = null where subject_profile_id = (select id from _k2);

-- ---------- AC9 decline: the profile and its consent record are deleted, nothing about the child is kept, nobody is told
create temp table _k3 as select pg_temp.mk('00000000-0000-0000-0000-0000000000a2', 'Decline Dev Kid', '2015-09-09', 'parental-2ce4c48d', 'button', true) as id;
create temp table _before as select pg_temp.counts() as c;
select is(pg_temp.decline_msg('00000000-0000-0000-0000-0000000000a2', (select id from _k3)), 'forbidden', 'STORY-092 AC9 the creating caregiver cannot decline (only the owner decides)');
select is(pg_temp.decline_msg('00000000-0000-0000-0000-0000000000a3', (select id from _k3)), 'forbidden', 'STORY-092 AC9 a member cannot');
select is(pg_temp.decline_msg('00000000-0000-0000-0000-0000000000a5', (select id from _k3)), 'not_found', 'STORY-092 AC9 the owner of another family gets not_found');
select is(pg_temp.decline_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ca'), 'invalid_target', 'STORY-092 AC9 an approved child cannot be declined');
select is(pg_temp.decline_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c7'), 'invalid_target', 'STORY-092 AC9 nor an adult managed profile');
select is(pg_temp.decline_msg('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c3'), 'invalid_target', 'STORY-092 AC9 nor a member''s own profile');
select is(pg_temp.counts() = (select c from _before), true, 'STORY-092 AC9 none of the refused declines changed anything');
select is(pg_temp.decline_msg('00000000-0000-0000-0000-0000000000a1', (select id from _k3)), 'no error', 'STORY-092 AC9 the owner declines the waiting child');
select is((select count(*)::int from public.profiles where id = (select id from _k3)), 0, 'STORY-092 AC9 the profile is deleted');
select is((select count(*)::int from public.consent_records where subject_profile_id = (select id from _k3)), 0, 'STORY-092 AC9 and its consent record');
select is((select count(*)::int from public.consent_records where kind = 'parental' and subject_profile_id is null), 0, 'STORY-092 AC9 and no parental record is left behind with a blank subject (the foreign key would only null it)');
select is(pg_temp.mentions('Decline Dev Kid'), '', 'STORY-092 AC9 the child''s name is in no table');
select is(pg_temp.mentions('2015-09-09'), '', 'STORY-092 AC9 nor the date of birth');
select is((select count(*)::int from jsonb_each(pg_temp.counts()) j where j.value <> (select c -> j.key from _before)), 2, 'STORY-092 AC9 only two tables changed: profiles and consent_records');
select is((select (pg_temp.counts() ->> 'profiles')::int - (select (c ->> 'profiles')::int from _before)), -1, 'STORY-092 AC9 profiles lost exactly one row');
select is((select (pg_temp.counts() ->> 'consent_records')::int - (select (c ->> 'consent_records')::int from _before)), -1, 'STORY-092 AC9 consent_records lost exactly one row');
select is(pg_temp.decline_msg('00000000-0000-0000-0000-0000000000a1', (select id from _k3)), 'not_found', 'STORY-092 AC9 declining again finds nothing');

-- ---------- AC10 / AC11
select is((select count(*)::int from public.memberships m join public.profiles p on p.id = m.own_profile_id where p.date_of_birth > '2008-12-20'), 0, 'STORY-092 AC10 no membership (no account) has an under-18 own profile in the fixture');
update public.profiles set date_of_birth = '2000-01-01' where id = '00000000-0000-0000-0000-0000000000ca';
select is(pg_temp.sees('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000ca'), 1, 'STORY-092 AC11 when a child turns 18 nothing changes by itself: the approved child is still visible');
select is((select count(*)::int from public.consent_records where subject_profile_id = '00000000-0000-0000-0000-0000000000ca' and kind = 'parental' and withdrawn_at is null), 1, 'STORY-092 AC11 the parental record is still live');
select is((select approved_at is not null from public.profiles where id = '00000000-0000-0000-0000-0000000000ca'), true, 'STORY-092 AC11 and the approval stands');
select is((select account_id from public.profiles where id = '00000000-0000-0000-0000-0000000000ca'), null, 'STORY-092 AC11 and no account was created (handover is STORY-065)');

select * from finish();
rollback;
