-- STORY-050 security review #81, Low (S5-B2): the actor of an emergency_edit entry is the signed-in caller (auth.uid()); with no signed-in caller nothing is written. And the nit: no contact, no tick.
-- Cells: a signed-in save writes exactly one entry with the caller as actor (insert and update); a write by the table owner or the service role writes none; deleting an account that created a card
-- (the key clears created_by with an automatic update) writes none; a card with no contact name, relationship or phone has contact_told_at null after insert and after update. Synthetic data only.
begin;
select plan(13);
\ir fixtures/rls_fixture.psql

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.as_do(p_who text, q text) returns text language plpgsql as $f$
declare n int; s text;
begin
  if p_who = 'service' then set local role service_role; else perform pg_temp.act(pg_temp.id(p_who)); end if;
  execute q; get diagnostics n = row_count; reset role; perform set_config('request.jwt.claims', '', true); return 'rows:' || n;
exception when others then get stacked diagnostics s = returned_sqlstate; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s; end $f$;
create function pg_temp.entries() returns int language sql as $f$ select count(*)::int from public.activity_log where action = 'emergency_edit' $f$;
create temp table mark (n int);
insert into mark values (pg_temp.entries());
create function pg_temp.since() returns int language sql as $f$ select pg_temp.entries() - (select n from mark) $f$;
create function pg_temp.remark() returns void language sql as $f$ update mark set n = pg_temp.entries() $f$;

-- signed in: exactly one entry, the caller is the actor
select is(pg_temp.as_do('a1', format($q$insert into public.emergency_cards (profile_id, blood_group) values (%L, 'O+')$q$, pg_temp.id('c1'))), 'rows:1', 'STORY-050 actor: the owner saves a card');
select is(pg_temp.since(), 1, 'STORY-050 actor: a signed-in save writes exactly one entry');
select is((select actor_account_id::text from public.activity_log where action = 'emergency_edit' and profile_id = pg_temp.id('c1')), pg_temp.id('a1')::text, 'STORY-050 actor: the caller is the actor');
select pg_temp.remark();
select is(pg_temp.as_do('a2', format($q$update public.emergency_cards set blood_group = 'B+' where profile_id = %L$q$, pg_temp.id('c1'))), 'rows:1', 'STORY-050 actor: a caregiver changes it');
select is((select count(*)::int from public.activity_log where action = 'emergency_edit' and profile_id = pg_temp.id('c1') and actor_account_id = pg_temp.id('a2')), 1, 'STORY-050 actor: the update has exactly one entry, with the caregiver as actor, not the account that created the card');

-- no signed-in caller: nothing is written
select pg_temp.remark();
update public.emergency_cards set blood_group = 'A+' where profile_id = pg_temp.id('c1');
insert into public.emergency_cards (profile_id, blood_group) values (pg_temp.id('c2'), 'O+');
select is(pg_temp.since(), 0, 'STORY-050 actor: a write by the table owner (no signed-in caller) writes no entry');
select pg_temp.as_do('service', format($q$update public.emergency_cards set blood_group = 'AB+' where profile_id = %L$q$, pg_temp.id('c1')));
select pg_temp.as_do('service', format($q$insert into public.emergency_cards (profile_id, blood_group) values (%L, 'O+')$q$, pg_temp.id('c3')));
select is(pg_temp.since(), 0, 'STORY-050 actor: a service-role write writes no entry (refused or not)');
select is((select count(*)::int from public.activity_log where action = 'emergency_edit' and actor_account_id is null), 0, 'STORY-050 actor: no entry anywhere names nobody as the actor');

-- deleting the account that created a card clears created_by (an automatic update) and writes no entry
select pg_temp.as_do('a2', format($q$insert into public.emergency_cards (profile_id, blood_group) values (%L, 'A+')$q$, pg_temp.id('c7')));
select pg_temp.remark();
select is((select created_by::text from public.emergency_cards where profile_id = pg_temp.id('c7')), pg_temp.id('a2')::text, 'STORY-050 actor (setup): the caregiver created the managed person''s card');
delete from public.accounts where id = pg_temp.id('a2');
select is((select created_by from public.emergency_cards where profile_id = pg_temp.id('c7')), null, 'STORY-050 actor: deleting the account cleared created_by');
select is(pg_temp.since(), 0, 'STORY-050 actor: and wrote no entry (and none with a null actor)');

-- the nit: no contact, no tick
delete from public.emergency_cards where profile_id in (pg_temp.id('c1'), pg_temp.id('c3'));
select pg_temp.as_do('a1', format($q$insert into public.emergency_cards (profile_id, blood_group, contact_told_at) values (%L, 'O+', now())$q$, pg_temp.id('c1')));
select is((select contact_told_at from public.emergency_cards where profile_id = pg_temp.id('c1')), null, 'STORY-050 nit: a card with no contact has contact_told_at null after insert, whatever the client sent');
select pg_temp.as_do('a1', format($q$update public.emergency_cards set blood_group = 'B+', contact_told_at = now() where profile_id = %L$q$, pg_temp.id('c1')));
select is((select contact_told_at from public.emergency_cards where profile_id = pg_temp.id('c1')), null, 'STORY-050 nit: and after update');

select * from finish();
rollback;
