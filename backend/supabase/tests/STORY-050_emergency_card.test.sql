-- STORY-050 AC1 to AC4 (S5-B2) and compliance docs/compliance/EMERGENCY_CONTACT.md: the table public.emergency_cards (migration 20261222010000 or later), one card per profile, row-level security by the matrix.
-- Contract: docs/testing/s5/S5-B2.md. Columns: profile_id uuid primary key references profiles ON DELETE CASCADE; blood_group text (null or A+ A- B+ B- AB+ AB- O+ O- Unknown); allergies, conditions, medicines text[] not null default '{}';
-- contact_name, contact_relationship, contact_phone text; contact_told_at timestamptz; created_at, created_by, updated_at, updated_by (set by the database for a signed-in caller, whatever the client sends).
-- A contact (any of the three fields) needs contact_told_at (check). contact_told_at is the time the tick was given: the database sets it to now() when it goes from null to a value, keeps it while it stays a value, clears it with null.
-- authenticated: select; insert and update on the card columns only (not created_*, updated_*, and profile_id cannot be changed); no delete; anon nothing. "Edit" is the matrix row "Upload, edit" (STORY-059 cells): owner and caregiver any
-- profile they may write for, member only their own, viewer never, every role of another family never; a hidden or unapproved profile (consent withdrawn, child not approved) is not writable by anyone. Read: whoever can see the profile.
-- Synthetic data only. The purge cells (account and profile) are in STORY-050_emergency_card_purge.test.sql, which needs the S4-10 functions.
begin;
select plan(71);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
-- one statement as an account; returns 'rows:N' or 'err:<sqlstate>' (the JWT claims are cleared afterwards, so the table owner has no signed-in caller)
create function pg_temp.as_do(p_who text, q text) returns text language plpgsql as $f$
declare n int; s text;
begin
  if p_who = 'anon' then set local role anon; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  execute q; get diagnostics n = row_count; reset role; perform set_config('request.jwt.claims', '', true); return 'rows:' || n;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s; end $f$;
create function pg_temp.as_val(p_who text, q text) returns text language plpgsql as $f$
declare r text; s text;
begin perform pg_temp.act(pg_temp.id(p_who)); execute q into r; reset role; perform set_config('request.jwt.claims', '', true); return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s; end $f$;
-- try to INSERT a card for the profile as the account: 'allowed' (and the row is removed again by the table owner) or 'denied' (42501)
create function pg_temp.try_insert(p_who text, p_profile text) returns text language plpgsql as $f$
declare r text;
begin
  r := pg_temp.as_do(p_who, format($q$insert into public.emergency_cards (profile_id, blood_group) values (%L, 'O+')$q$, pg_temp.id(p_profile)));
  if r = 'rows:1' then delete from public.emergency_cards where profile_id = pg_temp.id(p_profile); return 'allowed'; end if;
  if r = 'err:42501' then return 'denied'; end if;
  return 'odd:' || r;
end $f$;
-- try to UPDATE the card of the profile as the account (the row exists): 'allowed' only when one row changed (the value is put back), 'denied' when no row (the policy hides it) or 42501
create function pg_temp.try_update(p_who text, p_profile text) returns text language plpgsql as $f$
declare r text;
begin
  r := pg_temp.as_do(p_who, format($q$update public.emergency_cards set blood_group = 'B+' where profile_id = %L$q$, pg_temp.id(p_profile)));
  if r = 'rows:1' then update public.emergency_cards set blood_group = 'O+' where profile_id = pg_temp.id(p_profile); return 'allowed'; end if;
  if r in ('rows:0', 'err:42501') then return 'denied'; end if;
  return 'odd:' || r;
end $f$;
create function pg_temp.seen(p_who text) returns text language plpgsql as $f$
declare r text; begin perform pg_temp.act(pg_temp.id(p_who));
  select coalesce(string_agg(right(profile_id::text, 2), ',' order by profile_id), '') into r from public.emergency_cards; reset role; perform set_config('request.jwt.claims', '', true); return r; end $f$;

-- ---------- privileges and shape
select has_table('public', 'emergency_cards', 'STORY-050 the table emergency_cards exists');
select col_is_pk('public', 'emergency_cards', 'profile_id', 'STORY-050 AC2 one card per profile: profile_id is the primary key');
select is((select confdeltype from pg_constraint where conrelid = 'public.emergency_cards'::regclass and contype = 'f' and confrelid = 'public.profiles'::regclass), 'c', 'STORY-050 compliance 3: profile_id references profiles ON DELETE CASCADE (the card goes with the profile)');
select is((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.emergency_cards'::regclass), true, 'STORY-050 row security is enabled and forced');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'emergency_cards' and column_name in ('contact_email', 'contact_address', 'contact_dob', 'contact_photo')), 0, 'STORY-050 compliance 1: the contact has no email, address, date of birth or photo column');
select is(has_table_privilege('anon', 'public.emergency_cards', 'select') or has_table_privilege('anon', 'public.emergency_cards', 'insert') or has_table_privilege('anon', 'public.emergency_cards', 'update'), false, 'STORY-050 anon has no privilege on the table');
select is(has_table_privilege('authenticated', 'public.emergency_cards', 'delete'), false, 'STORY-050 a signed-in client cannot delete a card (clearing is saving it empty)');
select is(has_column_privilege('authenticated', 'public.emergency_cards', 'updated_by', 'update') or has_column_privilege('authenticated', 'public.emergency_cards', 'created_by', 'insert') or has_column_privilege('authenticated', 'public.emergency_cards', 'updated_at', 'update'), false, 'STORY-050 AC2 the client cannot write who saved the card or when');
select is(has_column_privilege('authenticated', 'public.emergency_cards', 'profile_id', 'update'), false, 'STORY-050 AC2 the profile of a card cannot be changed');
select is(pg_temp.as_do('anon', 'select * from public.emergency_cards'), 'err:42501', 'STORY-050 AC4 anon cannot read');

-- ---------- AC3: who may insert, cell by cell (profiles: c1 owner, c2 caregiver, c3 member, c4 viewer, c7 managed adult with live consent, ca approved child, c8 managed adult with consent withdrawn, c9 child not approved, c5 and c6 the other family)
update public.consent_records set withdrawn_at = null where subject_profile_id is not null and subject_profile_id <> pg_temp.id('c8');
select is(pg_temp.try_insert('a1', 'c1') || pg_temp.try_insert('a1', 'c2') || pg_temp.try_insert('a1', 'c3') || pg_temp.try_insert('a1', 'c4'), 'allowedallowedallowedallowed', 'STORY-050 AC3 owner inserts a card for every person of the family');
select is(pg_temp.try_insert('a1', 'c7') || pg_temp.try_insert('a1', 'ca'), 'allowedallowed', 'STORY-050 AC3 owner inserts for a managed adult and an approved child');
select is(pg_temp.try_insert('a1', 'c8') || pg_temp.try_insert('a1', 'c9'), 'denieddenied', 'STORY-050 AC3 not for a managed adult whose consent is withdrawn, nor a child not yet approved (nobody may write for a hidden or unapproved profile)');
select is(pg_temp.try_insert('a1', 'c5') || pg_temp.try_insert('a1', 'c6'), 'denieddenied', 'STORY-050 AC3 not for the other family');
select is(pg_temp.try_insert('a2', 'c1') || pg_temp.try_insert('a2', 'c2') || pg_temp.try_insert('a2', 'c3') || pg_temp.try_insert('a2', 'c4') || pg_temp.try_insert('a2', 'c7') || pg_temp.try_insert('a2', 'ca'), 'allowedallowedallowedallowedallowedallowed', 'STORY-050 AC3 caregiver inserts for any person of the family');
select is(pg_temp.try_insert('a2', 'c8') || pg_temp.try_insert('a2', 'c9') || pg_temp.try_insert('a2', 'c5'), 'denieddenieddenied', 'STORY-050 AC3 caregiver: not a withdrawn adult (even the one they created), not an unapproved child, not the other family');
select is(pg_temp.try_insert('a3', 'c3'), 'allowed', 'STORY-050 AC3 member inserts for their own profile');
select is(pg_temp.try_insert('a3', 'c1') || pg_temp.try_insert('a3', 'c2') || pg_temp.try_insert('a3', 'c4') || pg_temp.try_insert('a3', 'c7') || pg_temp.try_insert('a3', 'ca') || pg_temp.try_insert('a3', 'c5'), 'denieddenieddenieddenieddenieddenied', 'STORY-050 AC3 member: for nobody else, managed people and children included');
select is(pg_temp.try_insert('a4', 'c4') || pg_temp.try_insert('a4', 'c1') || pg_temp.try_insert('a4', 'c3') || pg_temp.try_insert('a4', 'c7') || pg_temp.try_insert('a4', 'c5'), 'denieddenieddenieddenieddenied', 'STORY-050 AC3 viewer: for nobody, their own profile included');
select is(pg_temp.try_insert('a5', 'c5') || pg_temp.try_insert('a5', 'c6') || pg_temp.try_insert('a5', 'c1') || pg_temp.try_insert('a5', 'c3'), 'allowedalloweddenieddenied', 'STORY-050 AC3 the other family''s owner: their own family, and nothing of the first family');
select is(pg_temp.try_insert('a6', 'c6') || pg_temp.try_insert('a6', 'c3') || pg_temp.try_insert('a6', 'c1'), 'alloweddenieddenied', 'STORY-050 AC3 the other family''s member: their own profile only');
select is(pg_temp.as_do('anon', format($q$insert into public.emergency_cards (profile_id) values (%L)$q$, pg_temp.id('c3'))), 'err:42501', 'STORY-050 AC3 anon cannot insert');

-- ---------- AC3: who may update (a card exists for every profile, put there by the table owner)
insert into public.emergency_cards (profile_id, blood_group, created_at, updated_at) select pg_temp.id(p), 'O+', '2026-12-01 09:00:00+00', '2026-12-01 09:00:00+00' from unnest(array['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'ca']) p;
select is(pg_temp.try_update('a1', 'c1') || pg_temp.try_update('a1', 'c2') || pg_temp.try_update('a1', 'c3') || pg_temp.try_update('a1', 'c4') || pg_temp.try_update('a1', 'c7') || pg_temp.try_update('a1', 'ca'), 'allowedallowedallowedallowedallowedallowed', 'STORY-050 AC3 owner updates the card of any person of the family');
select is(pg_temp.try_update('a1', 'c8') || pg_temp.try_update('a1', 'c9') || pg_temp.try_update('a1', 'c5') || pg_temp.try_update('a1', 'c6'), 'denieddenieddenieddenied', 'STORY-050 AC3 not the withdrawn adult''s, the unapproved child''s, or the other family''s');
select is(pg_temp.try_update('a2', 'c1') || pg_temp.try_update('a2', 'c2') || pg_temp.try_update('a2', 'c3') || pg_temp.try_update('a2', 'c4') || pg_temp.try_update('a2', 'c7') || pg_temp.try_update('a2', 'ca'), 'allowedallowedallowedallowedallowedallowed', 'STORY-050 AC3 caregiver updates the card of any person of the family');
select is(pg_temp.try_update('a2', 'c8') || pg_temp.try_update('a2', 'c9') || pg_temp.try_update('a2', 'c5'), 'denieddenieddenied', 'STORY-050 AC3 caregiver: not the hidden or unapproved ones, not the other family''s');
select is(pg_temp.try_update('a3', 'c3'), 'allowed', 'STORY-050 AC3 member updates their own card');
select is(pg_temp.try_update('a3', 'c1') || pg_temp.try_update('a3', 'c2') || pg_temp.try_update('a3', 'c4') || pg_temp.try_update('a3', 'c7') || pg_temp.try_update('a3', 'ca') || pg_temp.try_update('a3', 'c5'), 'denieddenieddenieddenieddenieddenied', 'STORY-050 AC3 member: no other card');
select is(pg_temp.try_update('a4', 'c4') || pg_temp.try_update('a4', 'c1') || pg_temp.try_update('a4', 'c7'), 'denieddenieddenied', 'STORY-050 AC3 viewer: no card, their own included');
select is(pg_temp.try_update('a5', 'c5') || pg_temp.try_update('a5', 'c6') || pg_temp.try_update('a5', 'c1') || pg_temp.try_update('a5', 'c3'), 'allowedalloweddenieddenied', 'STORY-050 AC3 the other family''s owner updates their own family''s cards, nothing of the first family''s');
select is(pg_temp.try_update('a6', 'c6') || pg_temp.try_update('a6', 'c3'), 'alloweddenied', 'STORY-050 AC3 the other family''s member: their own, nothing of the first family');
select is(pg_temp.as_do('anon', $q$update public.emergency_cards set blood_group = 'B+'$q$), 'err:42501', 'STORY-050 AC3 anon cannot update');
select is((select count(*)::int from public.emergency_cards where blood_group = 'B+'), 0, 'STORY-050 AC3 (control) every probe was put back: no card was left changed');

-- ---------- AC4: who reads which card
select is(pg_temp.seen('a1'), 'c1,c2,c3,c4,c7,c8,c9,ca', 'STORY-050 AC4 owner reads every card of the family, the hidden and unapproved profiles'' too (and none of the other family)');
select is(pg_temp.seen('a2'), 'c1,c2,c3,c4,c7,c8,c9,ca', 'STORY-050 AC4 caregiver (who created c8 and c9) reads the same');
select is(pg_temp.seen('a3'), 'c1,c2,c3,c4,c7,ca', 'STORY-050 AC4 member reads every card of a person they can see, not the hidden withdrawn adult''s or the unapproved child''s');
select is(pg_temp.seen('a4'), 'c1,c2,c3,c4,c7,ca', 'STORY-050 AC4 viewer reads the same');
select is(pg_temp.seen('a5'), 'c5,c6', 'STORY-050 AC4 the other family''s owner reads their family''s cards and none of the first family''s');
select is(pg_temp.seen('a6'), 'c5,c6', 'STORY-050 AC4 and so does their member');

-- ---------- AC1 and AC2: saving, saving again, and who the database says saved
delete from public.emergency_cards;
select is(pg_temp.as_do('a2', $q$insert into public.emergency_cards (profile_id, blood_group, allergies, conditions, medicines, contact_name, contact_relationship, contact_phone, contact_told_at)
   values ('00000000-0000-0000-0000-0000000000c7', 'B+', array['Penicillin','Peanuts'], array['Type 2 diabetes'], array['Metformin 500 mg morning'], 'Asha Synthetic', 'Daughter', '+91 98765 43210', now())$q$), 'rows:1', 'STORY-050 AC1 the caregiver saves a full card for the managed adult');
select is(pg_temp.as_val('a3', $q$select blood_group || '|' || allergies::text || '|' || conditions::text || '|' || medicines::text || '|' || contact_name || '|' || contact_relationship || '|' || contact_phone from public.emergency_cards where profile_id = '00000000-0000-0000-0000-0000000000c7'$q$),
   'B+|{Penicillin,Peanuts}|{"Type 2 diabetes"}|{"Metformin 500 mg morning"}|Asha Synthetic|Daughter|+91 98765 43210', 'STORY-050 AC1 reading it back as another member returns the same values, the arrays in order');
select is((select created_by || '|' || updated_by from public.emergency_cards where profile_id = pg_temp.id('c7'))::text, pg_temp.id('a2')::text || '|' || pg_temp.id('a2')::text, 'STORY-050 AC2 created_by and updated_by are the caregiver');
select is(pg_temp.as_do('a2', $q$insert into public.emergency_cards (profile_id) values ('00000000-0000-0000-0000-0000000000c7')$q$), 'err:23505', 'STORY-050 AC2 a second INSERT for the same profile is refused: one card per profile');
update public.emergency_cards set created_at = '2026-12-01 09:00:00+00', updated_at = '2026-12-01 09:00:00+00', contact_told_at = '2026-12-01 09:00:00+00' where profile_id = pg_temp.id('c7');
select is(pg_temp.as_do('a1', $q$insert into public.emergency_cards (profile_id, blood_group, contact_name, contact_told_at) values ('00000000-0000-0000-0000-0000000000c7', 'O+', 'Asha Synthetic', now())
   on conflict (profile_id) do update set blood_group = excluded.blood_group, allergies = excluded.allergies, conditions = excluded.conditions, medicines = excluded.medicines, contact_name = excluded.contact_name, contact_relationship = excluded.contact_relationship, contact_phone = excluded.contact_phone, contact_told_at = excluded.contact_told_at$q$), 'rows:1', 'STORY-050 AC2 saving again (an upsert, as the apps do) updates the same row');
select is((select count(*)::int from public.emergency_cards where profile_id = pg_temp.id('c7')), 1, 'STORY-050 AC2 still one card for the profile');
select is((select blood_group from public.emergency_cards where profile_id = pg_temp.id('c7')), 'O+', 'STORY-050 AC2 with the new values');
select is((select updated_by from public.emergency_cards where profile_id = pg_temp.id('c7')), pg_temp.id('a1'), 'STORY-050 AC2 updated_by is now the owner who saved');
select is((select created_by from public.emergency_cards where profile_id = pg_temp.id('c7')), pg_temp.id('a2'), 'STORY-050 AC2 and created_by is still the caregiver who made the card');
select is((select updated_at = now() and created_at = '2026-12-01 09:00:00+00' from public.emergency_cards where profile_id = pg_temp.id('c7')), true, 'STORY-050 AC2 updated_at is the time of the save, created_at is untouched');
select is(pg_temp.as_do('a2', $q$insert into public.emergency_cards (profile_id, updated_by, created_by, updated_at, created_at) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3', '2000-01-01', '2000-01-01')$q$), 'err:42501', 'STORY-050 AC2 a client cannot even name who saved the card or when: those columns are not writable');
select is(pg_temp.as_do('a2', $q$update public.emergency_cards set profile_id = '00000000-0000-0000-0000-0000000000c1' where profile_id = '00000000-0000-0000-0000-0000000000c7'$q$), 'err:42501', 'STORY-050 AC2 a card cannot be moved to another profile');

-- ---------- AC5 in the database: the blood group list (the check), and the other shape rules
select is(pg_temp.as_do('a1', $q$insert into public.emergency_cards (profile_id, blood_group) values ('00000000-0000-0000-0000-0000000000c1', 'C+')$q$), 'err:23514', 'STORY-050 AC5 a blood group outside the list is refused by the table');
select is(pg_temp.as_do('a1', $q$insert into public.emergency_cards (profile_id, blood_group) values ('00000000-0000-0000-0000-0000000000c2', 'o+')$q$), 'err:23514', 'STORY-050 AC5 and a lower-case one');
select is((select count(*)::int from unnest(array['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown']) g where pg_temp.as_do('a1', format($q$insert into public.emergency_cards (profile_id, blood_group) values (%L, %L) on conflict (profile_id) do update set blood_group = excluded.blood_group$q$, pg_temp.id('c1'), g)) = 'rows:1'), 9, 'STORY-050 AC5 every blood group of the list is accepted');
select is(pg_temp.as_do('a1', $q$update public.emergency_cards set blood_group = null where profile_id = '00000000-0000-0000-0000-0000000000c1'$q$), 'rows:1', 'STORY-050 AC6 and the blood group can be left empty (null)');
select is(pg_temp.as_do('a1', $q$update public.emergency_cards set allergies = null where profile_id = '00000000-0000-0000-0000-0000000000c1'$q$), 'err:23502', 'STORY-050 AC6 a list is never null: an empty list is {}');
select is(pg_temp.as_do('a1', $q$insert into public.emergency_cards (profile_id) values ('00000000-0000-0000-0000-0000000000c2')$q$), 'rows:1', 'STORY-050 AC6 a card with every field empty saves');
select is((select blood_group is null and allergies = '{}' and conditions = '{}' and medicines = '{}' and contact_name is null and contact_relationship is null and contact_phone is null and contact_told_at is null from public.emergency_cards where profile_id = pg_temp.id('c2')), true, 'STORY-050 AC6 and reads back as empty everywhere');

-- ---------- compliance 1: the contact needs the tick, the tick is the database''s time
select is(pg_temp.as_do('a1', $q$insert into public.emergency_cards (profile_id, contact_name) values ('00000000-0000-0000-0000-0000000000c3', 'Asha Synthetic')$q$), 'err:23514', 'STORY-050 compliance 1: a contact name without contact_told_at is refused');
select is(pg_temp.as_do('a1', $q$insert into public.emergency_cards (profile_id, contact_phone) values ('00000000-0000-0000-0000-0000000000c3', '112')$q$), 'err:23514', 'STORY-050 compliance 1: and a phone without it');
select is(pg_temp.as_do('a1', $q$insert into public.emergency_cards (profile_id, contact_relationship) values ('00000000-0000-0000-0000-0000000000c3', 'Sister')$q$), 'err:23514', 'STORY-050 compliance 1: and a relationship without it');
select is(pg_temp.as_do('a1', $q$insert into public.emergency_cards (profile_id, contact_name, contact_told_at) values ('00000000-0000-0000-0000-0000000000c3', 'Asha Synthetic', '2000-01-01')$q$), 'rows:1', 'STORY-050 compliance 1: with the tick it saves');
select is((select contact_told_at = now() from public.emergency_cards where profile_id = pg_temp.id('c3')), true, 'STORY-050 compliance 1: contact_told_at is the time of the save, not the time the client sent');
update public.emergency_cards set contact_told_at = '2026-12-10 09:00:00+00' where profile_id = pg_temp.id('c3');
select is(pg_temp.as_do('a1', $q$update public.emergency_cards set blood_group = 'A+', contact_told_at = now() where profile_id = '00000000-0000-0000-0000-0000000000c3'$q$), 'rows:1', 'STORY-050 compliance 1: saving again with the tick still given');
select is((select contact_told_at from public.emergency_cards where profile_id = pg_temp.id('c3')), '2026-12-10 09:00:00+00'::timestamptz, 'STORY-050 compliance 1: keeps the time of the first tick (it does not move to now)');
select is(pg_temp.as_do('a1', $q$update public.emergency_cards set contact_name = null, contact_told_at = null where profile_id = '00000000-0000-0000-0000-0000000000c3'$q$), 'rows:1', 'STORY-050 compliance 1: clearing the contact clears the tick');
select is((select contact_told_at is null and contact_name is null from public.emergency_cards where profile_id = pg_temp.id('c3')), true, 'STORY-050 compliance 1: both are empty again');

-- ---------- compliance 1: the contact is nowhere but in the card: not in the activity log, not in any other table (generic scan of every text column of public and app)
update public.emergency_cards set contact_name = 'Zebulon Contactperson', contact_relationship = 'Friend', contact_phone = '+91 70000 11223', contact_told_at = now() where profile_id = pg_temp.id('c2');
select is(pg_temp.as_do('a2', $q$update public.emergency_cards set contact_name = 'Zebulon Contactperson', contact_phone = '+91 70000 11223', contact_told_at = now() where profile_id = '00000000-0000-0000-0000-0000000000c2'$q$), 'rows:1', 'STORY-050 compliance 1: (setup) the caregiver saves a contact');
create function pg_temp.holders(p_needle text) returns text[] language plpgsql as $f$
declare c record; n bigint; out text[] := '{}';
begin
  for c in select col.table_schema, col.table_name, col.column_name from information_schema.columns col join information_schema.tables t on t.table_schema = col.table_schema and t.table_name = col.table_name and t.table_type = 'BASE TABLE'
            where col.table_schema in ('public', 'app') and (col.data_type in ('text', 'character varying', 'jsonb', 'json') or (col.data_type = 'ARRAY')) order by 1, 2, 3 loop
    execute format('select count(*) from %I.%I where %I::text like %L', c.table_schema, c.table_name, c.column_name, '%' || p_needle || '%') into n;
    if n > 0 then out := out || (c.table_name || '.' || c.column_name); end if;
  end loop; return out;
end $f$;
select is(pg_temp.holders('Zebulon Contactperson'), array['emergency_cards.contact_name'], 'STORY-050 compliance 1: the contact''s name is in emergency_cards.contact_name and in no other column of any table (the activity log included)');
select is(pg_temp.holders('70000 11223'), array['emergency_cards.contact_phone'], 'STORY-050 compliance 1: and the phone only in emergency_cards.contact_phone');
select is((select count(*)::int from public.activity_log where action = 'edit' and profile_id = pg_temp.id('c2')) , 0, 'STORY-050 compliance 1: saving a card writes no activity entry that names it (the log has ids and the action only, and a card save is not logged here)');
select * from finish();
rollback;
