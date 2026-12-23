-- STORY-100 AC4, STORY-088, security review CR1: the caregiver left before the handover (managed_by is empty), and the person then enters a date of birth under 18 (a typo is enough).
-- The profile is still a caregiver's record: it is detached with its consent record, not deleted. Before: deleted with the record left behind, or, with a document, an error that left
-- the account stuck behind the age step. Synthetic data only.
begin;
select plan(9);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
-- a person taken over from a caregiver who has since left: an account, the old profile, a used hand-over invite and the record the caregiver made (its account id gone with them)
create function pg_temp.taken_over(p_acct text, p_profile text, p_invite text, p_email text) returns void language plpgsql as $f$
begin
  insert into auth.users (id, email) values (pg_temp.id(p_acct), p_email);
  insert into public.accounts (id, display_name) values (pg_temp.id(p_acct), 'Handed Over');
  insert into public.profiles (id, group_id, account_id, full_name, managed_by) values (pg_temp.id(p_profile), pg_temp.id('b1'), pg_temp.id(p_acct), 'Handed Over', null);
  insert into public.memberships (account_id, group_id, role, own_profile_id) values (pg_temp.id(p_acct), pg_temp.id('b1'), 'member', pg_temp.id(p_profile));
  insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by, expires_at, used_at, used_by)
  values (pg_temp.id(p_invite), pg_temp.id('b1'), sha256(convert_to(p_email, 'UTF8')), 'member', pg_temp.id(p_profile), pg_temp.id('a1'), now() + interval '1 day', now(), pg_temp.id(p_acct));
  insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method)
  values (null, pg_temp.id(p_profile), 'managed_adult', 'caregiver_on_behalf', 'managed-985a8bdb', 'oral');
end $f$;
create function pg_temp.say(p_acct text) returns text language sql as $f$ select public.save_about_you(pg_temp.id(p_acct), 'Handed Over', (now() - interval '10 years')::date) $f$;
create function pg_temp.left_of(p_profile text) returns text language sql as
  $f$ select (select count(*) from public.profiles where id = pg_temp.id(p_profile) and account_id is null)::text || ' detached, '
          || (select count(*) from public.consent_records where subject_profile_id = pg_temp.id(p_profile))::text || ' record' $f$;
create function pg_temp.orphans() returns int language sql as $f$ select count(*)::int from public.consent_records where kind in ('managed_adult', 'parental') and subject_profile_id is null $f$;

select pg_temp.taken_over('b7', 'd7', 'e7', 'no-documents@example.test');
select pg_temp.taken_over('b8', 'd8', 'e8', 'with-documents@example.test');
insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, status)
values (pg_temp.id('f1'), pg_temp.id('d8'), pg_temp.id('a1'), repeat('b', 64), repeat('1', 64), 'application/pdf', 1010, 'ready');

select is(pg_temp.say('b7'), 'under_18', 'STORY-100 CR1 the refusal answers as usual (no documents)');
select is(pg_temp.left_of('d7'), '1 detached, 1 record', 'STORY-100 CR1 the profile is detached and keeps its consent record');
select is((select count(*)::int from auth.users where id = pg_temp.id('b7')), 0, 'STORY-100 CR1 and the account is gone');
select is(pg_temp.orphans(), 0, 'STORY-088 CR1 no consent record is left without its profile');
select is(pg_temp.err($$select pg_temp.say('b8')$$), null, 'STORY-100 CR1 with a document the refusal does not fail');
select is(pg_temp.left_of('d8'), '1 detached, 1 record', 'STORY-100 CR1 the profile is detached and keeps its consent record (with documents)');
select is((select count(*)::int from public.documents where profile_id = pg_temp.id('d8')), 1, 'STORY-100 CR1 the document stays with the profile');
select is((select count(*)::int from auth.users where id = pg_temp.id('b8')), 0, 'STORY-100 CR1 and that account is gone, not stuck at the age step');
select is(pg_temp.orphans(), 0, 'STORY-088 CR1 still no record without its profile');
select * from finish();
rollback;
