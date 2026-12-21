-- STORY-050 compliance 1 and security review #81 (S5-B2): M-81-1 size and format limits on the server, M-81-2 a changed contact needs a new tick, M-81-3 each save writes one ids-only activity entry
-- with the action word emergency_edit, and L-81-1 the write call the apps use. Contract: docs/testing/s5/S5-B2.md. Table: public.emergency_cards (see STORY-050_emergency_card.test.sql).
--   M-81-1 (CHECK constraints, sqlstate 23514): allergies, conditions, medicines: at most 30 items, each 1 to 200 characters; contact_name and contact_relationship at most 100 characters;
--          contact_phone only digits, space, +, -, ( and ), at least one digit, at most 20 characters. A direct REST write that breaks one is refused (insert and update alike).
--   M-81-2: on UPDATE, when name, relationship or phone differs from the old row, contact_told_at must differ from the old contact_told_at (the client's own new tick; the database stores now()); otherwise the
--          write is refused with P0001 (message contact_tick_needed, no field). A contact that does not change keeps its old tick, whatever is sent for it.
--   M-81-3: an AFTER INSERT OR UPDATE trigger writes one activity_log row per save: group_id of the profile, actor_account_id = the signed-in account, action 'emergency_edit', profile_id; every other column null.
--          A refused write writes nothing. No contact or card text is in any column of the entry.
--   L-81-1: the apps INSERT a new card and UPDATE an existing one by profile_id (no PostgREST merge-duplicates upsert: it sets profile_id, which has no UPDATE grant, and is refused).
-- Synthetic data only.
begin;
select plan(64);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.as_do(p_who text, q text) returns text language plpgsql as $f$
declare n int; s text;
begin
  perform pg_temp.act(pg_temp.id(p_who));
  execute q; get diagnostics n = row_count; reset role; perform set_config('request.jwt.claims', '', true); return 'rows:' || n;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s; end $f$;
-- INSERT one card for c1 as the owner a1 with the given columns and values (raw SQL), then remove it again as the table owner: 'rows:1' or 'err:<sqlstate>'
create function pg_temp.lim_ins(cols text, vals text) returns text language plpgsql as $f$
declare r text;
begin
  r := pg_temp.as_do('a1', format('insert into public.emergency_cards (profile_id, %s) values (%L, %s)', cols, pg_temp.id('c1'), vals));
  delete from public.emergency_cards where profile_id = pg_temp.id('c1'); return r;
end $f$;
-- UPDATE the existing card of c1 (seeded by the table owner) as a1; the card is put back to the seed afterwards
create function pg_temp.seed() returns void language plpgsql as $f$
begin
  delete from public.emergency_cards where profile_id = pg_temp.id('c1');
  insert into public.emergency_cards (profile_id, blood_group, contact_name, contact_relationship, contact_phone, contact_told_at)
  values (pg_temp.id('c1'), 'O+', 'Zebulon Contactperson', 'Sister', '+91 70000 11223', '2026-12-01 09:00:00+00');
end $f$;
create function pg_temp.lim_upd(setlist text) returns text language plpgsql as $f$
declare r text;
begin
  perform pg_temp.seed();
  r := pg_temp.as_do('a1', format('update public.emergency_cards set %s where profile_id = %L', setlist, pg_temp.id('c1')));
  return r;
end $f$;
create function pg_temp.told() returns timestamptz language sql as $f$ select contact_told_at from public.emergency_cards where profile_id = pg_temp.id('c1') $f$;

-- ---------- M-81-1: counts
select is(pg_temp.lim_ins('allergies', $v$array(select 'a' || g from generate_series(1, 30) g)$v$), 'rows:1', 'STORY-050 M-81-1 30 allergies are accepted');
select is(pg_temp.lim_ins('allergies', $v$array(select 'a' || g from generate_series(1, 31) g)$v$), 'err:23514', 'STORY-050 M-81-1 31 allergies are refused');
select is(pg_temp.lim_ins('conditions', $v$array(select 'a' || g from generate_series(1, 30) g)$v$), 'rows:1', 'STORY-050 M-81-1 30 conditions are accepted');
select is(pg_temp.lim_ins('conditions', $v$array(select 'a' || g from generate_series(1, 31) g)$v$), 'err:23514', 'STORY-050 M-81-1 31 conditions are refused');
select is(pg_temp.lim_ins('medicines', $v$array(select 'a' || g from generate_series(1, 30) g)$v$), 'rows:1', 'STORY-050 M-81-1 30 medicines are accepted');
select is(pg_temp.lim_ins('medicines', $v$array(select 'a' || g from generate_series(1, 31) g)$v$), 'err:23514', 'STORY-050 M-81-1 31 medicines are refused');
-- ---------- M-81-1: item lengths
select is(pg_temp.lim_ins('allergies', $v$array[repeat('a', 200)]$v$), 'rows:1', 'STORY-050 M-81-1 an allergy of 200 characters is accepted');
select is(pg_temp.lim_ins('allergies', $v$array[repeat('a', 201)]$v$), 'err:23514', 'STORY-050 M-81-1 an allergy of 201 characters is refused');
select is(pg_temp.lim_ins('allergies', $v$array['Penicillin', '']$v$), 'err:23514', 'STORY-050 M-81-1 an empty allergy is refused');
select is(pg_temp.lim_ins('conditions', $v$array[repeat('a', 200)]$v$), 'rows:1', 'STORY-050 M-81-1 a condition of 200 characters is accepted');
select is(pg_temp.lim_ins('conditions', $v$array[repeat('a', 201)]$v$), 'err:23514', 'STORY-050 M-81-1 a condition of 201 characters is refused');
select is(pg_temp.lim_ins('conditions', $v$array['Asthma', '']$v$), 'err:23514', 'STORY-050 M-81-1 an empty condition is refused');
select is(pg_temp.lim_ins('medicines', $v$array[repeat('a', 200)]$v$), 'rows:1', 'STORY-050 M-81-1 a medicine of 200 characters is accepted');
select is(pg_temp.lim_ins('medicines', $v$array[repeat('a', 201)]$v$), 'err:23514', 'STORY-050 M-81-1 a medicine of 201 characters is refused');
select is(pg_temp.lim_ins('medicines', $v$array['Metformin', '']$v$), 'err:23514', 'STORY-050 M-81-1 an empty medicine is refused');
select is(pg_temp.lim_ins('allergies', $v$array[null, 'x']$v$), 'err:23514', 'STORY-050 M-81-1 a null item in a list is refused');
-- ---------- M-81-1: contact text
select is(pg_temp.lim_ins('contact_name, contact_told_at', $v$repeat('n', 100), now()$v$), 'rows:1', 'STORY-050 M-81-1 a contact name of 100 characters is accepted');
select is(pg_temp.lim_ins('contact_name, contact_told_at', $v$repeat('n', 101), now()$v$), 'err:23514', 'STORY-050 M-81-1 a contact name of 101 characters is refused');
select is(pg_temp.lim_ins('contact_relationship, contact_told_at', $v$repeat('n', 100), now()$v$), 'rows:1', 'STORY-050 M-81-1 a relationship of 100 characters is accepted');
select is(pg_temp.lim_ins('contact_relationship, contact_told_at', $v$repeat('n', 101), now()$v$), 'err:23514', 'STORY-050 M-81-1 a relationship of 101 characters is refused');
-- ---------- M-81-1: phone
select is(pg_temp.lim_ins('contact_phone, contact_told_at', $v$'+91 98765 43210', now()$v$), 'rows:1', 'STORY-050 M-81-1 +91 98765 43210 is a phone number');
select is(pg_temp.lim_ins('contact_phone, contact_told_at', $v$'(022) 5555-0100', now()$v$), 'rows:1', 'STORY-050 M-81-1 (022) 5555-0100 is a phone number');
select is(pg_temp.lim_ins('contact_phone, contact_told_at', $v$repeat('1', 20), now()$v$), 'rows:1', 'STORY-050 M-81-1 a phone number of 20 characters is accepted');
select is(pg_temp.lim_ins('contact_phone, contact_told_at', $v$repeat('1', 21), now()$v$), 'err:23514', 'STORY-050 M-81-1 a phone number of 21 characters is refused');
select is(pg_temp.lim_ins('contact_phone, contact_told_at', $v$'call me maybe', now()$v$), 'err:23514', 'STORY-050 M-81-1 text is not a phone number');
select is(pg_temp.lim_ins('contact_phone, contact_told_at', $v$'98765x43210', now()$v$), 'err:23514', 'STORY-050 M-81-1 a letter among the digits is refused');
select is(pg_temp.lim_ins('contact_phone, contact_told_at', $v$'+ - ( ) ----', now()$v$), 'err:23514', 'STORY-050 M-81-1 signs without a digit are not a phone number');
select is(pg_temp.lim_ins('contact_phone, contact_told_at', $v$'<b>9876543210</b>', now()$v$), 'err:23514', 'STORY-050 M-81-1 markup is not a phone number');
select is(pg_temp.lim_ins('contact_phone, contact_told_at', $v$'98765' || chr(10) || '43210', now()$v$), 'err:23514', 'STORY-050 M-81-1 a line break is not a phone number');
-- the same limits on UPDATE (a direct PATCH)
select is(pg_temp.lim_upd($v$allergies = array(select 'a' || g from generate_series(1, 31) g)$v$), 'err:23514', 'STORY-050 M-81-1 an update to 31 allergies is refused');
select is(pg_temp.lim_upd($v$medicines = array[repeat('a', 201)]$v$), 'err:23514', 'STORY-050 M-81-1 an update to a medicine of 201 characters is refused');
select is(pg_temp.lim_upd($v$contact_name = repeat('n', 101), contact_told_at = now()$v$), 'err:23514', 'STORY-050 M-81-1 an update to a contact name of 101 characters is refused');
select is(pg_temp.lim_upd($v$contact_phone = 'abc', contact_told_at = now()$v$), 'err:23514', 'STORY-050 M-81-1 an update to a phone of letters is refused');
select is(pg_temp.lim_upd($v$allergies = array['Penicillin'], blood_group = 'B+'$v$), 'rows:1', 'STORY-050 M-81-1 a normal update still works');

-- ---------- M-81-2: a changed contact needs a new tick (the card of c1 is seeded: Zebulon Contactperson, Sister, +91 70000 11223, ticked 1 Dec 2026)
select is(pg_temp.lim_upd($v$contact_phone = '+91 70000 99999', contact_told_at = '2026-12-01 09:00:00+00'$v$), 'err:P0001', 'STORY-050 M-81-2 a changed phone with the old tick echoed is refused');
select is(pg_temp.lim_upd($v$contact_phone = '+91 70000 99999'$v$), 'err:P0001', 'STORY-050 M-81-2 a changed phone with no tick sent is refused');
select is(pg_temp.lim_upd($v$contact_name = 'Someone Else', contact_told_at = '2026-12-01 09:00:00+00'$v$), 'err:P0001', 'STORY-050 M-81-2 a changed name with the old tick echoed is refused');
select is(pg_temp.lim_upd($v$contact_relationship = 'Brother', contact_told_at = '2026-12-01 09:00:00+00'$v$), 'err:P0001', 'STORY-050 M-81-2 a changed relationship with the old tick echoed is refused');
select is(pg_temp.lim_upd($v$contact_name = 'Someone Else', contact_phone = '+91 70000 99999', contact_relationship = 'Friend', contact_told_at = '2026-12-01 09:00:00+00'$v$), 'err:P0001', 'STORY-050 M-81-2 a whole new person with the old tick echoed is refused');
select is(pg_temp.lim_upd($v$contact_phone = '+91 70000 99999', contact_told_at = '2026-12-22 09:00:00+00'$v$), 'rows:1', 'STORY-050 M-81-2 a changed phone with a new tick is accepted');
select is(pg_temp.told(), now(), 'STORY-050 M-81-2 and the stored tick is the database time, not the client''s');
select is(pg_temp.lim_upd($v$contact_name = 'Someone Else', contact_phone = '+91 70000 99999', contact_relationship = 'Friend', contact_told_at = now()$v$), 'rows:1', 'STORY-050 M-81-2 a whole new person with a new tick is accepted');
select is(pg_temp.lim_upd($v$blood_group = 'B+', contact_told_at = '2026-12-01 09:00:00+00'$v$), 'rows:1', 'STORY-050 M-81-2 an update that leaves the contact alone is accepted with the tick echoed');
select is(pg_temp.told(), '2026-12-01 09:00:00+00'::timestamptz, 'STORY-050 M-81-2 and the old tick is kept');
select is(pg_temp.lim_upd($v$blood_group = 'B+', contact_told_at = '2026-12-22 09:00:00+00'$v$), 'rows:1', 'STORY-050 M-81-2 a new tick for the same contact is accepted');
select is(pg_temp.told(), '2026-12-01 09:00:00+00'::timestamptz, 'STORY-050 M-81-2 and the old tick still stands (the contact did not change)');
select is(pg_temp.lim_upd($v$contact_name = null, contact_relationship = null, contact_phone = null, contact_told_at = null$v$), 'rows:1', 'STORY-050 M-81-2 clearing the contact needs no tick');
select is(pg_temp.lim_upd($v$contact_name = 'Zebulon Contactperson'$v$), 'rows:1', 'STORY-050 M-81-2 writing the same name again is not a change');

-- ---------- M-81-3: one ids-only entry per save
create temp table base as select count(*)::int n from public.activity_log where action = 'emergency_edit';
delete from public.emergency_cards where profile_id in (pg_temp.id('c1'), pg_temp.id('c3'), pg_temp.id('c7'));
select is(pg_temp.as_do('a1', format($q$insert into public.emergency_cards (profile_id, blood_group, contact_name, contact_phone, contact_told_at) values (%L, 'O+', 'Zebulon Contactperson', '+91 70000 11223', now())$q$, pg_temp.id('c1'))), 'rows:1', 'STORY-050 M-81-3 the owner saves a first card');
select is((select count(*)::int from public.activity_log where action = 'emergency_edit') - (select n from base), 1, 'STORY-050 M-81-3 one entry with the action emergency_edit was written');
select is((select row(group_id, actor_account_id, profile_id)::text from public.activity_log where action = 'emergency_edit' order by at desc, id limit 1), row(pg_temp.id('b1'), pg_temp.id('a1'), pg_temp.id('c1'))::text, 'STORY-050 M-81-3 it names the family, the account that saved and the profile');
select is((select count(*)::int from public.activity_log where action = 'emergency_edit' and (target_account_id is not null or invite_id is not null or document_id is not null or old_role is not null or new_role is not null)), 0, 'STORY-050 M-81-3 every other column of the entry is empty');
select is(pg_temp.as_do('a1', format($q$update public.emergency_cards set blood_group = 'B+' where profile_id = %L$q$, pg_temp.id('c1'))), 'rows:1', 'STORY-050 M-81-3 the owner changes the blood group');
select is((select count(*)::int from public.activity_log where action = 'emergency_edit') - (select n from base), 2, 'STORY-050 M-81-3 the second save is a second entry');
select is(pg_temp.as_do('a2', format($q$insert into public.emergency_cards (profile_id, blood_group) values (%L, 'A+')$q$, pg_temp.id('c7'))), 'rows:1', 'STORY-050 M-81-3 a caregiver saves a managed adult''s card');
select is((select actor_account_id::text || ',' || profile_id::text from public.activity_log where action = 'emergency_edit' and profile_id = pg_temp.id('c7')), pg_temp.id('a2')::text || ',' || pg_temp.id('c7')::text, 'STORY-050 M-81-3 the entry names the caregiver and the managed person');
select is(pg_temp.as_do('a4', format($q$insert into public.emergency_cards (profile_id, blood_group) values (%L, 'A+')$q$, pg_temp.id('c3'))), 'err:42501', 'STORY-050 M-81-3 a viewer''s write is refused');
select is((select count(*)::int from public.activity_log where action = 'emergency_edit') - (select n from base), 3, 'STORY-050 M-81-3 and a refused write left no entry');
select is((select count(*)::int from public.activity_log a where action = 'emergency_edit' and row_to_json(a)::text ~* 'Zebulon|Contactperson|70000|11223|Penicillin'), 0, 'STORY-050 M-81-3 no column of any entry holds contact or card text');
select is((select count(*)::int from public.activity_log where action = 'emergency_edit' and at is null), 0, 'STORY-050 M-81-3 the entries are dated');

-- ---------- L-81-1: the write call of the apps: INSERT for a new card, UPDATE by profile_id for an existing one
select is(pg_temp.as_do('a1', format($q$insert into public.emergency_cards (profile_id, blood_group) values (%L, 'A+') on conflict (profile_id) do update set profile_id = excluded.profile_id, blood_group = excluded.blood_group$q$, pg_temp.id('c1'))), 'err:42501', 'STORY-050 L-81-1 a merge-duplicates upsert (it sets profile_id) is refused: the apps must not use it');
select is(pg_temp.as_do('a1', format($q$insert into public.emergency_cards (profile_id, blood_group) values (%L, 'A+')$q$, pg_temp.id('c1'))), 'err:23505', 'STORY-050 L-81-1 a second INSERT for the same profile is refused with 23505 (the app then updates)');
select is(pg_temp.as_do('a1', format($q$update public.emergency_cards set blood_group = 'A+', allergies = '{}', conditions = '{}', medicines = '{}', contact_name = null, contact_relationship = null, contact_phone = null, contact_told_at = null where profile_id = %L$q$, pg_temp.id('c1'))), 'rows:1', 'STORY-050 L-81-1 the UPDATE by profile_id with all eight card columns (and not profile_id) works');
select is(pg_temp.as_do('a3', format($q$update public.emergency_cards set blood_group = 'A+' where profile_id = %L$q$, pg_temp.id('c1'))), 'rows:0', 'STORY-050 L-81-1 an UPDATE by a member on another person''s card changes nothing');

select * from finish();
rollback;
