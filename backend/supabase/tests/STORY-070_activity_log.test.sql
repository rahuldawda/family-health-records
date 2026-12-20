-- STORY-070 AC6-AC12 (slice 3 PR 1): the activity_log table, its restrictions, ids-only content, the actor foreign key, family isolation
-- and the 12-month retention function. AC6's events are tested where each action lives: join in STORY-067_join_activity.test.sql,
-- invite in STORY-066_invites.test.sql, role_change in STORY-062_rls_admin.test.sql, handover in STORY-065_handover.test.sql.
-- AC13 (under-18 refusal leaves no entry) is in STORY-100_age_gate.test.sql. AC1-5 are slice 4, AC3 is slice 7.
-- Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.2.
begin;
select plan(47);
\ir fixtures/rls_fixture.psql

select has_table('public', 'activity_log', 'STORY-070 activity_log exists');

-- ---------- AC8 ids, an action word and a timestamp only (column whitelist)
select is((select array_agg(column_name::text order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'activity_log'),
  array['action', 'actor_account_id', 'at', 'consent_record_id', 'document_id', 'group_id', 'id', 'invite_id', 'new_role', 'old_role', 'profile_id', 'target_account_id'],
  'STORY-070 AC8 activity_log has exactly these columns: id, group_id, actor_account_id, action, at, target_account_id, profile_id, invite_id, document_id, consent_record_id (STORY-101 AC14), old_role, new_role');
select is((select array_agg(column_name::text order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'activity_log' and data_type not in ('uuid', 'timestamp with time zone')),
  array['action', 'new_role', 'old_role'], 'STORY-070 AC8 the only text columns are action, old_role and new_role: there is no free-text column that could hold a name, a value or a file name');
select col_not_null('public', 'activity_log', 'group_id', 'STORY-070 group_id is required');
select col_not_null('public', 'activity_log', 'action', 'STORY-070 action is required');
select col_not_null('public', 'activity_log', 'at', 'STORY-070 at is required');
select col_has_default('public', 'activity_log', 'at', 'STORY-070 at defaults to now()');
select col_is_null('public', 'activity_log', 'actor_account_id', 'STORY-070 actor_account_id may be null (system, or a deleted account)');

-- action words (ADR-003): all thirteen accepted, anything else rejected
select lives_ok($$insert into public.activity_log (group_id, action) select '00000000-0000-0000-0000-0000000000b1', a from unnest(array['upload','view','edit','confirm','delete','restore','purge','invite','join','leave','remove','role_change','handover']) a$$, 'STORY-070 the thirteen action words of ADR-003 are accepted');
select is(pg_temp.state($$insert into public.activity_log (group_id, action) values ('00000000-0000-0000-0000-0000000000b1', 'sneeze')$$), '23514', 'STORY-070 an unknown action is rejected');
select is(pg_temp.state($$insert into public.activity_log (group_id, action, old_role) values ('00000000-0000-0000-0000-0000000000b1', 'role_change', 'Mina Member')$$), '23514', 'STORY-070 AC8 old_role can only hold a role name, never a person''s name');
select is(pg_temp.state($$insert into public.activity_log (group_id, action, new_role) values ('00000000-0000-0000-0000-0000000000b1', 'role_change', 'Mina Member')$$), '23514', 'STORY-070 AC8 new_role can only hold a role name');
select is(pg_temp.state($$insert into public.activity_log (group_id, action) values (null, 'join')$$), '23502', 'STORY-070 every entry belongs to a group');
delete from public.activity_log;

-- ---------- RLS on, forced; no client owns it
select is((select relrowsecurity and relforcerowsecurity from pg_class where oid = 'public.activity_log'::regclass), true, 'STORY-070 RLS is enabled and forced on activity_log');

-- ---------- AC7 no client can insert, update or delete
select is(has_table_privilege('authenticated', 'public.activity_log', 'SELECT'), true, 'STORY-070 AC7 authenticated can read (through the policy)');
select is(has_table_privilege('authenticated', 'public.activity_log', 'INSERT'), false, 'STORY-070 AC7 authenticated cannot INSERT');
select is(has_table_privilege('authenticated', 'public.activity_log', 'UPDATE'), false, 'STORY-070 AC7 authenticated cannot UPDATE');
select is(has_table_privilege('authenticated', 'public.activity_log', 'DELETE'), false, 'STORY-070 AC7 authenticated cannot DELETE');
select is(has_any_column_privilege('authenticated', 'public.activity_log', 'INSERT, UPDATE'), false, 'STORY-070 AC7 nor on any column');
select is(has_table_privilege('anon', 'public.activity_log', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-070 AC7 anon has no privilege at all');
select is(has_table_privilege('service_role', 'public.activity_log', 'INSERT'), true, 'STORY-070 AC7 server functions (service_role) write entries');
select is(has_table_privilege('authenticated', 'public.activity_log', 'TRUNCATE'), false, 'STORY-070 AC7 and nobody can TRUNCATE it');

insert into public.activity_log (id, group_id, actor_account_id, action, target_account_id, old_role, new_role, at) values
  ('00000000-0000-0000-0000-0000000001e1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 'role_change', '00000000-0000-0000-0000-0000000000a3', 'member', 'caregiver', '2026-12-10 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000001e2', '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a5', 'invite', null, null, null, '2026-12-10 11:00:00+00');
insert into public.activity_log (id, group_id, actor_account_id, action, at) values ('00000000-0000-0000-0000-0000000001e3', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', 'join', '2026-12-10 12:00:00+00');

select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$insert into public.activity_log (group_id, action) values ('00000000-0000-0000-0000-0000000000b1', 'join')$$, '42501', null, 'STORY-070 AC7 the owner cannot insert an entry');
select throws_ok($$update public.activity_log set action = 'view'$$, '42501', null, 'STORY-070 AC7 the owner cannot rewrite an entry');
select throws_ok($$delete from public.activity_log$$, '42501', null, 'STORY-070 AC7 the owner cannot delete an entry');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$delete from public.activity_log where actor_account_id = '00000000-0000-0000-0000-0000000000a2'$$, '42501', null, 'STORY-070 AC7 nobody can delete their own entry (a caregiver cannot hide what they did)');
select throws_ok($$update public.activity_log set actor_account_id = null where actor_account_id = '00000000-0000-0000-0000-0000000000a2'$$, '42501', null, 'STORY-070 AC7 nor blank the actor');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
select throws_ok($$insert into public.activity_log (group_id, action) values ('00000000-0000-0000-0000-0000000000b1', 'remove')$$, '42501', null, 'STORY-070 AC7 a member cannot insert');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a4');
select throws_ok($$update public.activity_log set at = now()$$, '42501', null, 'STORY-070 AC7 a viewer cannot update');
reset role;
select is((select count(*)::int from public.activity_log), 3, 'STORY-070 AC7 all three entries are still there, unchanged');
select is((select action from public.activity_log where id = '00000000-0000-0000-0000-0000000001e1'), 'role_change', 'STORY-070 AC7 and unchanged');

-- ---------- AC11 / STORY-058 cells 5-10: a family sees its own entries and nobody else's
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
select is((select count(*)::int from public.activity_log), 2, 'STORY-070 AC11 a member of G1 sees the two G1 entries (positive control)');
select is((select count(*)::int from public.activity_log where group_id = '00000000-0000-0000-0000-0000000000b2'), 0, 'STORY-070 AC11 and none of G2''s');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a4');
select is((select count(*)::int from public.activity_log), 2, 'STORY-070 AC11 a viewer sees the same two entries (every role reads the group log, except consent_withdraw and consent_undo: STORY-101 AC6)');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a5');
select is((select array_agg(id) from public.activity_log), array['00000000-0000-0000-0000-0000000001e2']::uuid[], 'STORY-070 AC11 the owner of G2 sees only the G2 entry');
reset role;
select is((select count(*)::int from public.activity_log where id in ('00000000-0000-0000-0000-0000000001e1', '00000000-0000-0000-0000-0000000001e3')), 2, 'STORY-070 AC11 setup check: the G1 entries exist for the superuser');

-- ---------- AC9 deleting the actor's account nulls actor_account_id and rewrites nothing else
create temp table _before as select * from public.activity_log where id = '00000000-0000-0000-0000-0000000001e1';
delete from public.accounts where id = '00000000-0000-0000-0000-0000000000a1';
select is((select actor_account_id from public.activity_log where id = '00000000-0000-0000-0000-0000000001e1'), null, 'STORY-070 AC9 the actor becomes null when the actor''s account row is deleted');
select is((select count(*)::int from public.activity_log a join _before b using (id) where a.group_id = b.group_id and a.action = b.action and a.at = b.at and a.target_account_id is not distinct from b.target_account_id and a.old_role is not distinct from b.old_role and a.new_role is not distinct from b.new_role and a.profile_id is not distinct from b.profile_id and a.invite_id is not distinct from b.invite_id), 1, 'STORY-070 AC9 no other column was rewritten');
select is((select count(*)::int from public.activity_log), 3, 'STORY-070 AC9 the entry itself is kept');
select is((select confdeltype from pg_constraint where conrelid = 'public.activity_log'::regclass and contype = 'f' and confrelid = 'public.accounts'::regclass and conkey = array[(select attnum from pg_attribute where attrelid = 'public.activity_log'::regclass and attname = 'actor_account_id')]), 'n', 'STORY-070 AC9 actor_account_id is a foreign key to accounts with on delete set null');

-- ---------- AC10 retention: the purge function (the Edge Function purge-activity-log is in STORY-070.retention.int.test.ts)
select has_function('public', 'purge_activity_log', array['timestamp with time zone'], 'STORY-070 AC10 public.purge_activity_log(p_now) exists');
select is(has_function_privilege('anon', 'public.purge_activity_log(timestamptz)', 'EXECUTE'), false, 'STORY-070 AC10 anon cannot run the purge');
select is(has_function_privilege('authenticated', 'public.purge_activity_log(timestamptz)', 'EXECUTE'), false, 'STORY-070 AC10 authenticated cannot run the purge');
select is(has_function_privilege('service_role', 'public.purge_activity_log(timestamptz)', 'EXECUTE'), true, 'STORY-070 AC10 service_role can');
delete from public.activity_log;
insert into public.activity_log (id, group_id, action, at) values
  ('00000000-0000-0000-0000-0000000001f1', '00000000-0000-0000-0000-0000000000b1', 'join', '2025-12-19 10:00:00+00'::timestamptz - interval '1 second'),
  ('00000000-0000-0000-0000-0000000001f2', '00000000-0000-0000-0000-0000000000b1', 'join', '2025-12-19 10:00:00+00'::timestamptz + interval '1 day'),
  ('00000000-0000-0000-0000-0000000001f3', '00000000-0000-0000-0000-0000000000b2', 'invite', '2024-01-01 10:00:00+00'),
  ('00000000-0000-0000-0000-0000000001f4', '00000000-0000-0000-0000-0000000000b1', 'join', '2026-12-18 10:00:00+00');
set local role service_role;
select is(public.purge_activity_log('2026-12-19 10:00:00+00'), 2, 'STORY-070 AC10 the purge reports how many entries it deleted: the one 12 months and 1 second old and the one from 2024');
reset role;
select is((select array_agg(id order by id) from public.activity_log), array['00000000-0000-0000-0000-0000000001f2', '00000000-0000-0000-0000-0000000001f4']::uuid[], 'STORY-070 AC10 an entry 12 months minus 1 day old is kept, and so is a recent one; the older ones are gone, in every group');
set local role service_role;
select is(public.purge_activity_log('2026-12-19 10:00:00+00'), 0, 'STORY-070 AC10 a second run deletes nothing more');
reset role;

select * from finish();
rollback;
