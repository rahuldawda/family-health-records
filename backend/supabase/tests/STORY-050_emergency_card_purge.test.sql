-- STORY-050 and compliance docs/compliance/EMERGENCY_CONTACT.md section 3 (S5-B2): the card, with the contact's name and phone, goes with the profile. Needs the S4-10 functions public.purge_account and public.purge_profile (#62),
-- so this file passes once #62 is on main; until then it fails on the missing functions. The cascade (profile_id references profiles ON DELETE CASCADE) is the proof: the purge functions do not name the table.
-- Cells: the account purge deletes the card of the account's OWN profile (STORY-088 AC4) and keeps the card of the managed person the account looked after (that person's data stays with the family); the purge of a withdrawn
-- managed person (STORY-101 AC12) deletes that person's card; nothing of another family or another person is touched. Synthetic data only.
begin;
select plan(9);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text;
begin set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; return 'err:' || s; end $f$;
create function pg_temp.cards() returns text language sql as $f$ select coalesce(string_agg(right(profile_id::text, 2), ',' order by profile_id), '') from public.emergency_cards $f$;

-- a card, with a contact, for the member's own profile (c3), the managed adult the caregiver looks after (c7), the managed adult whose consent was withdrawn (c8), the member of the other family (c6)
insert into public.emergency_cards (profile_id, blood_group, contact_name, contact_relationship, contact_phone, contact_told_at) select pg_temp.id(p), 'O+', 'Asha Synthetic', 'Sister', '+91 90000 11223', now() from unnest(array['c3', 'c7', 'c8', 'c6']) p;
select is(pg_temp.cards(), 'c3,c6,c7,c8', 'STORY-050 (setup) four cards, each with a contact');

-- the member (a3) asks to delete the account, 8 days ago
insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (pg_temp.id('a3'), now() - interval '8 days', now() + interval '22 days', 'app');
select is(pg_temp.svc($$select public.purge_account('00000000-0000-0000-0000-0000000000a3', now())$$), 'true', 'STORY-088 AC4 the account is purged');
select is(pg_temp.cards(), 'c6,c7,c8', 'STORY-050 compliance 3: the card of the account''s own profile is gone with the profile');
select is((select count(*)::int from public.emergency_cards where contact_name is not null and profile_id = pg_temp.id('c3')), 0, 'STORY-050 compliance 3: and with it the contact''s name and number');
select is((select count(*)::int from public.emergency_cards where profile_id in (pg_temp.id('c7'), pg_temp.id('c6'))), 2, 'STORY-050 the card of a managed person and of the other family are untouched by it');

-- the managed adult c8 withdrew consent 8 days ago: the purge of that person
update public.consent_records set granted_at = now() - interval '20 days', withdrawn_at = now() - interval '8 days' where subject_profile_id = pg_temp.id('c8');
select is(pg_temp.svc($$select public.purge_profile('00000000-0000-0000-0000-0000000000c8', now())$$), 'true', 'STORY-101 AC12 the withdrawn managed adult is purged');
select is(pg_temp.cards(), 'c6,c7', 'STORY-050 compliance 3: the card of the purged profile is gone');
select is((select count(*)::int from public.emergency_cards where contact_phone like '%11223%' and profile_id = pg_temp.id('c8')), 0, 'STORY-050 compliance 3: and its contact number');
select is((select count(*)::int from public.emergency_cards where profile_id in (pg_temp.id('c7'), pg_temp.id('c6'))), 2, 'STORY-050 the other cards are still there');
select * from finish();
rollback;
