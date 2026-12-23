-- STORY-088, OD-031 (CONSENT.md section 5.1): deleting an account deletes the consent rows about that person's OWN profile, whoever recorded them.
-- Rows the person recorded for OTHER people stay. Rows already left behind (a managed_adult or parental row whose profile was deleted) are removed by app.delete_orphaned_consent_rows(),
-- which the migration runs once; this file proves that nothing else can match it. Synthetic data only.
begin;
select plan(14);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.about(p_profile text) returns int language sql as $f$ select count(*)::int from public.consent_records where subject_profile_id = pg_temp.id(p_profile) $f$;
create function pg_temp.orphans() returns int language sql as $f$ select count(*)::int from public.consent_records where kind in ('managed_adult', 'parental') and subject_profile_id is null $f$;
create function pg_temp.purge(p_acct text) returns boolean language plpgsql as $f$
declare r boolean;
begin
  insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (pg_temp.id(p_acct), now() - interval '8 days', now() + interval '22 days', 'app');
  select public.purge_account(pg_temp.id(p_acct)) into r; return r;
end $f$;

-- M (c3) and V (c4) had no login once: C recorded their consent then (for V as a child), and they have taken their profiles over since
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values
  (pg_temp.id('a2'), pg_temp.id('c3'), 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral'),
  (pg_temp.id('a2'), pg_temp.id('c4'), 'parental', 'parent', 'parental-2ce4c48d', 'button');
-- M also recorded one for somebody else (P_X)
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values
  (pg_temp.id('a3'), pg_temp.id('c7'), 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'signed_form');

select is(pg_temp.purge('a3'), true, 'STORY-088 (setup) M''s account is purged');
select is(pg_temp.orphans(), 0, 'STORY-088 OD-031 the record C made about M before the handover goes with M');
select is((select count(*)::int from public.consent_records where subject_profile_id = pg_temp.id('c7') and account_id is null and method = 'signed_form'), 1,
          'STORY-088 OD-031 the record M made for somebody else stays, with no account id');
select is(pg_temp.about('c4') || ',' || pg_temp.about('c7') || ',' || pg_temp.about('c8') || ',' || pg_temp.about('c9') || ',' || pg_temp.about('ca'), '1,2,1,1,1',
          'STORY-088 and the records about every other person are as they were');
-- the recorder goes first, then the person
select is(pg_temp.purge('a2'), true, 'STORY-088 (setup) the recorder C is purged first');
select is((select count(*)::int from public.consent_records where subject_profile_id = pg_temp.id('c4') and account_id is null), 1, 'STORY-088 the record about V stays while V does, without C''s id');
select is(pg_temp.purge('a4'), true, 'STORY-088 (setup) then V is purged');
select is(pg_temp.orphans(), 0, 'STORY-088 OD-031 and the record C made about V goes too, though no account is left on it');

-- ---------- the rows left behind before this fix: what the clean-up matches, and what it must not
-- one of every other shape: own privacy and family rows (subject empty), a disclaimer, a live managed adult, a withdrawn one, two children, a row with no account about a living profile
insert into public.consent_records (account_id, kind, capacity, text_version, method) values (pg_temp.id('a1'), 'disclaimer', 'self', 'disclaimer-ca2e694a', 'button');
create temp table kept as select * from public.consent_records;
select is((select count(*)::int from kept where subject_profile_id is null and kind in ('privacy_notice', 'family_visibility', 'disclaimer')) > 0
          and exists (select 1 from kept where account_id is null and subject_profile_id is not null) and exists (select 1 from kept where kind = 'parental')
          and exists (select 1 from kept where kind = 'managed_adult' and withdrawn_at is not null), true, 'STORY-088 (setup) every shape that must survive is there');
-- two orphans as the old purge_account left them: a profile deleted under a record that somebody else made (one recorder still here, one already gone)
insert into public.profiles (id, group_id, full_name) values (pg_temp.id('d9'), pg_temp.id('b1'), 'Gone Person');
insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values
  (pg_temp.id('a1'), pg_temp.id('d9'), 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral'),
  (null, pg_temp.id('d9'), 'parental', 'parent', 'parental-2ce4c48d', 'button');
delete from public.profiles where id = pg_temp.id('d9');
select is(pg_temp.orphans(), 2, 'STORY-088 (setup) two orphaned rows');
select is(app.delete_orphaned_consent_rows(), 2, 'STORY-088 OD-031 the clean-up removes both and answers only the count');
select results_eq($$select * from public.consent_records order by id$$, $$select * from kept order by id$$, 'STORY-088 and nothing else: every other row is as it was');
select is(app.delete_orphaned_consent_rows(), 0, 'STORY-088 a second run finds nothing');
select is(has_function_privilege('anon', 'app.delete_orphaned_consent_rows()', 'execute') or has_function_privilege('authenticated', 'app.delete_orphaned_consent_rows()', 'execute'), false, 'STORY-088 no client can run the clean-up');
select * from finish();
rollback;
