-- STORY-051 AC3 and security R4 (S5-B3): what the phone may keep. The server decides: public.my_offline_emergency_cards() (SECURITY INVOKER, so row-level security applies) returns the card rows of
--   the caller's OWN profile (profiles.account_id = auth.uid()), and of the profiles the caller manages (profiles.managed_by = auth.uid()) while the caller may still write for them (app.can_write_profile:
--   an owner or caregiver, the person's consent live, a child approved). Never another member's card, never a profile of another family, never a withdrawn or unapproved one.
--   Columns, exactly: profile_id, profile_name, birth_date, blood_group, allergies, conditions, medicines, contact_name, contact_relationship, contact_phone, contact_told_at, updated_at. No created_by, updated_by or created_at.
--   The phone replaces its whole saved set with this answer on every sync (apps/mobile/test/STORY-051.emergency-cache.test.ts), so a card that leaves this answer leaves the phone.
--   Execute: authenticated only. The function writes nothing and logs nothing. The migration is a new one after S5-B2's (the plan row said "none": see docs/testing/s5/S5-B3.md, decision 1).
-- Fixture: a1 owner (c1), a2 caregiver (c2) who manages c7 (live consent), c8 (consent withdrawn), c9 (child, not approved) and ca (child, approved), a3 member (c3), a4 viewer (c4), the other family a5 (c5) and a6 (c6).
-- Synthetic data only.
begin;
select plan(25);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.ids(p_who text) returns text language plpgsql as $f$
declare r text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  select coalesce(string_agg(right(profile_id::text, 2), ',' order by profile_id), '') into r from public.my_offline_emergency_cards();
  reset role; perform set_config('request.jwt.claims', '', true); return r;
exception when others then reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || sqlstate; end $f$;

-- a card for every person, with a contact, put there by the table owner
insert into public.emergency_cards (profile_id, blood_group, contact_name, contact_relationship, contact_phone, contact_told_at)
  select pg_temp.id(p), 'O+', 'Contact of ' || p, 'Sister', '+91 90000 11223', '2026-12-01 09:00:00+00' from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'ca']) p;
create temp table log_before as select count(*)::int n from public.activity_log;

select has_function('public', 'my_offline_emergency_cards', 'STORY-051 R4 the function public.my_offline_emergency_cards() exists');
select is((select prosecdef from pg_proc where oid = 'public.my_offline_emergency_cards()'::regprocedure), false, 'STORY-051 R4 it is SECURITY INVOKER: row-level security decides, not the function owner');
select is((select array_agg(split_part(trim(x), ' ', 1) order by o) from pg_proc p, unnest(string_to_array(regexp_replace(pg_get_function_result(p.oid), '^TABLE\((.*)\)$', '\1'), ',')) with ordinality u(x, o) where p.oid = 'public.my_offline_emergency_cards()'::regprocedure),
  array['profile_id', 'profile_name', 'birth_date', 'blood_group', 'allergies', 'conditions', 'medicines', 'contact_name', 'contact_relationship', 'contact_phone', 'contact_told_at', 'updated_at'], 'STORY-051 R4 it returns exactly the twelve columns: the card, the update time, and the name and birth date of the person (the phone keeps no age): no created_by, updated_by or created_at');
select is(has_function_privilege('anon', 'public.my_offline_emergency_cards()', 'execute'), false, 'STORY-051 R4 anon cannot run it');
select is(has_function_privilege('authenticated', 'public.my_offline_emergency_cards()', 'execute'), true, 'STORY-051 R4 a signed-in account can');

-- who gets what
select is(pg_temp.ids('a2'), 'c2,c7,ca', 'STORY-051 AC3 the caregiver: her own card and the cards of the managed people with live consent and an approved child; not the owner''s, the member''s or the viewer''s card, not the withdrawn adult, not the unapproved child');
select is(pg_temp.ids('a1'), 'c1', 'STORY-051 R4 the owner: only their own card, although they can read every card of the family online');
select is(pg_temp.ids('a3'), 'c3', 'STORY-051 R4 a member: only their own card');
select is(pg_temp.ids('a4'), 'c4', 'STORY-051 R4 a viewer: their own card (a viewer can read it, and it may be kept)');
select is(pg_temp.ids('a5'), 'c5', 'STORY-051 R4 the other family''s owner: their own card only, nothing of the first family');
select is(pg_temp.ids('a6'), 'c6', 'STORY-051 R4 the other family''s member: their own card only');
select is(pg_temp.ids('anon'), 'err:42501', 'STORY-051 R4 anon gets a refusal, not an empty list');

-- the content of a row: the contact fields and the tick are there (the card is shown whole offline), the time of the last update too
select pg_temp.act(pg_temp.id('a2'));
select is((select contact_name || '|' || contact_phone || '|' || (contact_told_at is not null)::text from public.my_offline_emergency_cards() where profile_id = pg_temp.id('c7')), 'Contact of c7|+91 90000 11223|true', 'STORY-051 R4 a managed person''s card comes with its contact and the tick');
select is((select (updated_at is not null) from public.my_offline_emergency_cards() where profile_id = pg_temp.id('c2')), true, 'STORY-051 R4 and the time of the last update, for "Last updated"');
select is((select string_agg(profile_name || '|' || birth_date::text, ',' order by profile_id) from public.my_offline_emergency_cards()), 'Carol Caregiver|1980-05-02,Xavier Xtra|1950-03-12,Kavi Kid|2018-06-06', 'STORY-051 R4 the name and the full birth date come with each in-scope card (own, managed with live consent, approved child) and with no other: not the owner''s, the member''s, the viewer''s, the withdrawn adult''s or the unapproved child''s');
reset role; select set_config('request.jwt.claims', '', true);
select pg_temp.act(pg_temp.id('a1'));
select is((select string_agg(profile_name || '|' || birth_date::text, ',') from public.my_offline_emergency_cards()), 'Olive Owner|1975-04-01', 'STORY-051 R4 the owner, who can read every profile online, gets the name and birth date of their own card only');
reset role; select set_config('request.jwt.claims', '', true);

-- the answer follows the server: each change below must take the card out of the answer (the phone then deletes it)
update public.profiles set managed_by = pg_temp.id('a1') where id = pg_temp.id('c7');
select is(pg_temp.ids('a2'), 'c2,ca', 'STORY-051 R4.3 handed over: the profile is no longer managed by her, so its card leaves her phone at the next sync');
select is(pg_temp.ids('a1'), 'c1,c7', 'STORY-051 R4.3 and arrives on the phone of the new manager');
update public.profiles set managed_by = pg_temp.id('a2') where id = pg_temp.id('c7');
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where subject_profile_id = pg_temp.id('c7') and kind = 'managed_adult';
select is(pg_temp.ids('a2'), 'c2,ca', 'STORY-051 R4.3 consent withdrawn: the card leaves the phone (processing stops)');
update public.consent_records set withdrawn_at = null where subject_profile_id = pg_temp.id('c7') and kind = 'managed_adult';
select is(pg_temp.ids('a2'), 'c2,c7,ca', 'STORY-051 R4 (setup) with consent live again the card is back');
update public.memberships set role = 'member' where account_id = pg_temp.id('a2');
select is(pg_temp.ids('a2'), 'c2', 'STORY-051 R4.3 a caregiver demoted to member: she keeps her own card and none of the managed ones');
update public.memberships set role = 'caregiver' where account_id = pg_temp.id('a2');
update public.profiles set approved_at = null, approved_by = null where id = pg_temp.id('ca');
select is(pg_temp.ids('a2'), 'c2,c7', 'STORY-051 R4.3 a child whose approval is gone: the card leaves the phone');
delete from public.profiles where id = pg_temp.id('c7');
select is(pg_temp.ids('a2'), 'c2', 'STORY-051 R4.3 profile deleted: the card is gone with it');
delete from public.memberships where account_id = pg_temp.id('a2');
select is(pg_temp.ids('a2'), '', 'STORY-051 R4.3 membership ended: nothing is returned (the phone wipes all)');

-- it writes nothing
select is((select count(*)::int from public.activity_log) - (select n from log_before), 0, 'STORY-051 R4 reading for the phone writes no activity entry');
select * from finish();
rollback;
