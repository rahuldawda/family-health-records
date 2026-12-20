-- STORY-066 AC1, AC4, AC5, AC7 and cells 8-14 at the database level: creating and listing invites. The raw token never reaches the database
-- (the Edge Function hashes it); the two functions are service_role only and take the verified account id. Contract: docs/testing/SLICE3_ACCEPTANCE.md
-- section 3.4. Uses the shared fixture.
--   public.create_invite(p_actor uuid, p_group_id uuid, p_token_hash bytea, p_role text, p_adult_confirmed boolean,
--                        p_claim_profile_id uuid default null, p_now timestamptz default now()) returns uuid   -- the invite id
--   public.list_open_invites(p_actor uuid, p_group_id uuid, p_now timestamptz default now()) returns jsonb       -- array of {id, role, for_name, expires_at, status}
-- Errors are P0001 with a fixed code: not_found (404), forbidden (403), invalid_role (400), adult_not_confirmed (400).
-- Order of checks: the group must be the actor's (not_found), the actor must be the owner (forbidden), the role must be caregiver, member or viewer
-- (invalid_role), the owner must have confirmed the person is 18 or older (adult_not_confirmed). The handover argument is STORY-065 (PR 5).
begin;
select plan(75);
\ir fixtures/rls_fixture.psql

create function pg_temp.msg(q text) returns text language plpgsql as $$ declare m text; begin execute q; return 'no error'; exception when others then get stacked diagnostics m = message_text; return m; end $$;
create function pg_temp.h(t text) returns bytea language sql as $$ select sha256(convert_to(t, 'UTF8')) $$;
create function pg_temp.n_invites() returns int language sql as $$ select count(*)::int from public.invites $$;
create function pg_temp.listing(p_actor uuid, p_group uuid, p_now timestamptz default '2026-12-20 10:00:00+00') returns jsonb language plpgsql as $$ declare r jsonb; begin set local role service_role; r := public.list_open_invites(p_actor, p_group, p_now); reset role; return r; end $$;

select has_function('public', 'create_invite', array['uuid', 'uuid', 'bytea', 'text', 'boolean', 'uuid', 'timestamp with time zone'], 'STORY-066 public.create_invite exists');
select has_function('public', 'list_open_invites', array['uuid', 'uuid', 'timestamp with time zone'], 'STORY-066 public.list_open_invites exists');
select is(has_function_privilege('anon', 'public.create_invite(uuid,uuid,bytea,text,boolean,uuid,timestamptz)', 'EXECUTE'), false, 'STORY-066 anon cannot execute create_invite');
select is(has_function_privilege('authenticated', 'public.create_invite(uuid,uuid,bytea,text,boolean,uuid,timestamptz)', 'EXECUTE'), false, 'STORY-066 authenticated cannot execute create_invite (only the Edge Function can)');
select is(has_function_privilege('service_role', 'public.create_invite(uuid,uuid,bytea,text,boolean,uuid,timestamptz)', 'EXECUTE'), true, 'STORY-066 service_role can');
select is(has_function_privilege('anon', 'public.list_open_invites(uuid,uuid,timestamptz)', 'EXECUTE') or has_function_privilege('authenticated', 'public.list_open_invites(uuid,uuid,timestamptz)', 'EXECUTE'), false, 'STORY-066 no client can execute list_open_invites');
select is(has_function_privilege('service_role', 'public.list_open_invites(uuid,uuid,timestamptz)', 'EXECUTE'), true, 'STORY-066 service_role can');
select is((select bool_and(prosecdef and proconfig = array['search_path=""']) from pg_proc where proname in ('create_invite', 'list_open_invites') and pronamespace = 'public'::regnamespace), true, 'STORY-066 both functions are SECURITY DEFINER with an empty search_path');
select has_column('public', 'invites', 'adult_confirmed_at', 'STORY-066 AC7 invites.adult_confirmed_at records that the owner confirmed 18 or older');
select has_column('public', 'invites', 'refused_reason', 'STORY-066 AC5 / STORY-100 AC8 invites.refused_reason');
select is(pg_temp.state($$insert into public.invites (group_id, token_hash, role, refused_reason) values ('00000000-0000-0000-0000-0000000000b1', pg_temp.h('x1'), 'member', 'too_young')$$), '23514', 'STORY-066 refused_reason only allows under_18');

-- ---------- cell 13 (privileges): no client can touch invites directly
select is(has_table_privilege('authenticated', 'public.invites', 'SELECT'), false, 'STORY-066 cell 13 authenticated cannot SELECT invites');
select is(has_table_privilege('authenticated', 'public.invites', 'INSERT'), false, 'STORY-066 cell 13 authenticated cannot INSERT invites');
select is(has_table_privilege('authenticated', 'public.invites', 'UPDATE'), false, 'STORY-066 cell 13 authenticated cannot UPDATE invites');
select is(has_table_privilege('authenticated', 'public.invites', 'DELETE'), false, 'STORY-066 cell 13 authenticated cannot DELETE invites');
select is(has_any_column_privilege('authenticated', 'public.invites', 'SELECT, INSERT, UPDATE'), false, 'STORY-066 cell 13 nor on any column (the token hash is never readable by a client)');
select is(has_table_privilege('anon', 'public.invites', 'SELECT, INSERT, UPDATE, DELETE'), false, 'STORY-066 cell 13 anon has no privilege');
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$select * from public.invites$$, '42501', null, 'STORY-066 cell 13 even the owner cannot read invites with a query');
select throws_ok($$insert into public.invites (group_id, token_hash, role) values ('00000000-0000-0000-0000-0000000000b1', sha256('\x78'::bytea), 'member')$$, '42501', null, 'STORY-066 cell 13 even the owner cannot insert an invite with a query');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000a3');
select throws_ok($$select token_hash from public.invites$$, '42501', null, 'STORY-066 cell 13 a member cannot read token hashes');
reset role;
select is(pg_temp.n_invites(), 0, 'STORY-066 cell 13 no invite exists after the direct attempts');

-- ---------- cell 8 / AC1: the owner creates an invite for each allowed role
set local role service_role;
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('tok-member'), 'member', true, null, '2026-12-20 10:00:00+00')$$), 'no error', 'STORY-066 cell 8 the owner creates a member invite');
select lives_ok($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('tok-caregiver'), 'caregiver', true, null, '2026-12-20 10:00:00+00')$$, 'STORY-066 cell 8 a caregiver invite');
select lives_ok($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('tok-viewer'), 'viewer', true, null, '2026-12-20 10:00:00+00')$$, 'STORY-066 cell 8 a viewer invite');
create temp table _ret as select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('tok-returns'), 'member', true, null, '2026-12-20 10:00:00+00') as id;
reset role;
select is((select id from _ret), (select id from public.invites where token_hash = pg_temp.h('tok-returns')), 'STORY-066 AC1 the function returns the id of the new invite');
select is((select count(*)::int from public.invites where token_hash = pg_temp.h('tok-member') and role = 'member' and group_id = '00000000-0000-0000-0000-0000000000b1' and created_by = '00000000-0000-0000-0000-0000000000a1'), 1, 'STORY-066 AC1 the row holds the hash, the role, the group and the creator');
select is((select expires_at from public.invites where token_hash = pg_temp.h('tok-member')), '2026-12-27 10:00:00+00'::timestamptz, 'STORY-066 AC1 it expires exactly 7 days after creation (injected clock)');
select is((select count(*)::int from public.invites where token_hash = pg_temp.h('tok-member') and used_at is null and used_by is null and claim_profile_id is null and refused_reason is null), 1, 'STORY-066 AC1 unused, no handover profile, no refusal');
select is((select adult_confirmed_at from public.invites where token_hash = pg_temp.h('tok-member')), '2026-12-20 10:00:00+00'::timestamptz, 'STORY-066 AC7 the time the owner confirmed "18 or older" is recorded');
select is((select count(*)::int from public.invites where octet_length(token_hash) = 32), 4, 'STORY-066 AC1 every stored token is a 32-byte SHA-256 hash');
select is((select count(*)::int from public.invites where role = 'owner'), 0, 'STORY-066 AC4 no invite holds the owner role');

-- ---------- cell 14: the audit entry, ids only
select is((select count(*)::int from public.activity_log where action = 'invite'), 4, 'STORY-066 cell 14 one invite entry per created invite');
select is((select count(*)::int from public.activity_log l join public.invites i on i.id = l.invite_id where l.action = 'invite' and i.token_hash = pg_temp.h('tok-member') and l.actor_account_id = '00000000-0000-0000-0000-0000000000a1' and l.group_id = '00000000-0000-0000-0000-0000000000b1' and l.at = '2026-12-20 10:00:00+00'), 1, 'STORY-066 cell 14 the entry holds the actor, the group, the invite id and the time');
select is((select count(*)::int from public.activity_log where action = 'invite' and target_account_id is null and profile_id is null and document_id is null and old_role is null and new_role is null), 4, 'STORY-066 cell 14 and no other id, no role');
select is((select count(*)::int from public.activity_log a, json_each_text(row_to_json(a)) kv where kv.value is not null and kv.value !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and kv.value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(\+[0-9]{2}:[0-9]{2}|Z)$' and kv.value <> 'invite'), 0, 'STORY-070 AC12 invite entries hold ids, the action word and the time only (no role, no name, no email)');

-- ---------- cells 9-11: caregiver, member, viewer are denied, and no row is written
delete from public.invites;
delete from public.activity_log;
set local role service_role;
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('c1'), 'member', true)$$), 'forbidden', 'STORY-066 cell 9 a caregiver gets forbidden');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('m1'), 'viewer', true)$$), 'forbidden', 'STORY-066 cell 10 a member gets forbidden');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('v1'), 'viewer', true)$$), 'forbidden', 'STORY-066 cell 11 a viewer gets forbidden');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('c2'), 'owner', true)$$), 'forbidden', 'STORY-066 cells 9-11 a caregiver asking for an owner invite is told forbidden first (role checks before value checks)');
reset role;
select is(pg_temp.n_invites(), 0, 'STORY-066 cells 9-11 no invite row was written');
select is((select count(*)::int from public.activity_log), 0, 'STORY-066 cells 9-11 nothing was logged');

-- ---------- cell 12: cross-group is not_found, whatever the role
set local role service_role;
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2', pg_temp.h('x1'), 'member', true)$$), 'not_found', 'STORY-066 cell 12 O inviting into G2 gets not_found');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', pg_temp.h('x2'), 'member', true)$$), 'not_found', 'STORY-066 cell 12 C inviting into G2 gets not_found, not forbidden');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b2', pg_temp.h('x3'), 'member', true)$$), 'not_found', 'STORY-066 cell 12 M inviting into G2 gets not_found');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000b2', pg_temp.h('x4'), 'member', true)$$), 'not_found', 'STORY-066 cell 12 V inviting into G2 gets not_found');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('x5'), 'member', true)$$), 'not_found', 'STORY-066 cell 12 O2 inviting into G1 gets not_found');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('x6'), 'member', true)$$), 'not_found', 'STORY-066 cell 12 an actor who is nobody gets not_found');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f8', pg_temp.h('x7'), 'member', true)$$), 'not_found', 'STORY-066 cell 12 a group that does not exist gets the same not_found');
reset role;
select is(pg_temp.n_invites(), 0, 'STORY-066 cell 12 no invite row was written');
update public.consent_records set withdrawn_at = '2026-12-10 10:00:00+00' where account_id = '00000000-0000-0000-0000-0000000000a1' and kind = 'privacy_notice';
set local role service_role;
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('x8'), 'member', true)$$), 'not_found', 'STORY-066 an owner who withdrew consent sees no family, so cannot invite (same rule as RLS)');
reset role;
update public.consent_records set withdrawn_at = null where account_id = '00000000-0000-0000-0000-0000000000a1' and kind = 'privacy_notice';

-- ---------- AC4: never an owner, never an unknown role
set local role service_role;
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('o1'), 'owner', true)$$), 'invalid_role', 'STORY-066 AC4 an owner invite is refused, even from the owner');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('o2'), 'admin', true)$$), 'invalid_role', 'STORY-066 AC4 an unknown role is invalid_role');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('o3'), null, true)$$), 'invalid_role', 'STORY-066 AC4 a missing role is invalid_role');
-- ---------- AC7: the owner must confirm the person is 18 or older
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('a1'), 'member', false)$$), 'adult_not_confirmed', 'STORY-066 AC7 without the age confirmation the invite is refused');
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('a2'), 'member', null)$$), 'adult_not_confirmed', 'STORY-066 AC7 a missing confirmation counts as not confirmed');
reset role;
select is(pg_temp.n_invites(), 0, 'STORY-066 AC4 AC7 no invite row was written by any refusal');
select is((select count(*)::int from public.activity_log), 0, 'STORY-066 AC4 AC7 and nothing was logged');

-- ---------- same transaction: if the log write fails, no invite exists
create function pg_temp.zz_boom() returns trigger language plpgsql as $$ begin raise exception 'log_write_failed'; end $$;
create trigger zz_boom before insert on public.activity_log for each row execute function pg_temp.zz_boom();
set local role service_role;
select is(pg_temp.msg($$select public.create_invite('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('b1'), 'member', true)$$), 'log_write_failed', 'STORY-070 AC6 if the log write fails, the invite is not created');
reset role;
drop trigger zz_boom on public.activity_log;
select is(pg_temp.n_invites(), 0, 'STORY-070 AC6 and no invite row is left behind');

-- ---------- cell 13 / AC5: listing (O only), contents
insert into public.invites (id, group_id, token_hash, role, claim_profile_id, created_by, created_at, expires_at, used_at, used_by, adult_confirmed_at, refused_reason) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('l-open'), 'member', null, '00000000-0000-0000-0000-0000000000a1', '2026-12-18 10:00:00+00', '2026-12-25 10:00:00+00', null, null, '2026-12-18 10:00:00+00', null),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('l-for-x'), 'viewer', '00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000000a1', '2026-12-18 10:00:00+00', '2026-12-25 11:00:00+00', null, null, '2026-12-18 10:00:00+00', null),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('l-expired'), 'member', null, '00000000-0000-0000-0000-0000000000a1', '2026-12-01 10:00:00+00', '2026-12-08 10:00:00+00', null, null, '2026-12-01 10:00:00+00', null),
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('l-used'), 'member', null, '00000000-0000-0000-0000-0000000000a1', '2026-12-10 10:00:00+00', '2026-12-17 10:00:00+00', '2026-12-11 10:00:00+00', '00000000-0000-0000-0000-0000000000a3', '2026-12-10 10:00:00+00', null),
  ('00000000-0000-0000-0000-0000000000d5', '00000000-0000-0000-0000-0000000000b1', pg_temp.h('l-under18'), 'member', null, '00000000-0000-0000-0000-0000000000a1', '2026-12-17 10:00:00+00', '2026-12-24 10:00:00+00', '2026-12-19 08:00:00+00', null, '2026-12-17 10:00:00+00', 'under_18'),
  ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000b2', pg_temp.h('l-other-family'), 'member', null, '00000000-0000-0000-0000-0000000000a5', '2026-12-18 10:00:00+00', '2026-12-25 10:00:00+00', null, null, '2026-12-18 10:00:00+00', null);
create temp table _l as select pg_temp.listing('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1') as j;
select is((select jsonb_array_length(j) from _l), 3, 'STORY-066 AC5 the owner sees three: the open one, the one for P_X and the refused under-18 one');
select is((select array_agg(e->>'id' order by e->>'id') from _l, jsonb_array_elements(j) e), array['00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d5'], 'STORY-066 AC5 not the expired, not the used, not the other family''s');
select is((select array_agg(distinct k order by k) from _l, jsonb_array_elements(j) e, jsonb_object_keys(e) k), array['expires_at', 'for_name', 'id', 'role', 'status'], 'STORY-066 cell 13 each entry has exactly the keys id, role, for_name, expires_at, status: never a token, a hash, a creator or a link');
select is((select e->>'status' from _l, jsonb_array_elements(j) e where e->>'id' = '00000000-0000-0000-0000-0000000000d1'), 'open', 'STORY-066 AC5 an open invite has the status open');
select is((select e->>'status' from _l, jsonb_array_elements(j) e where e->>'id' = '00000000-0000-0000-0000-0000000000d5'), 'refused_under_18', 'STORY-066 AC5 an invite refused for being under 18 has the status refused_under_18');
select is((select e->>'for_name' from _l, jsonb_array_elements(j) e where e->>'id' = '00000000-0000-0000-0000-0000000000d2'), 'Xavier Xtra', 'STORY-066 AC5 "who they are for" is the name of the person the invite hands over');
select is((select e->'for_name' from _l, jsonb_array_elements(j) e where e->>'id' = '00000000-0000-0000-0000-0000000000d1'), 'null'::jsonb, 'STORY-066 AC5 for_name is null for a new person (the screen says "New person")');
select is((select e->>'role' from _l, jsonb_array_elements(j) e where e->>'id' = '00000000-0000-0000-0000-0000000000d2'), 'viewer', 'STORY-066 AC5 the role is listed');
select is((select (e->>'expires_at')::timestamptz from _l, jsonb_array_elements(j) e where e->>'id' = '00000000-0000-0000-0000-0000000000d1'), '2026-12-25 10:00:00+00'::timestamptz, 'STORY-066 AC5 and the expiry');
select is((select jsonb_array_length(pg_temp.listing('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '2026-12-25 10:30:00+00'))), 2, 'STORY-066 AC5 at the expiry of the first invite it drops out of the list (the one for P_X and the refused one remain)');
set local role service_role;
select is(pg_temp.msg($$select public.list_open_invites('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1')$$), 'forbidden', 'STORY-066 cell 13 a caregiver cannot list invites');
select is(pg_temp.msg($$select public.list_open_invites('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1')$$), 'forbidden', 'STORY-066 cell 13 a member cannot');
select is(pg_temp.msg($$select public.list_open_invites('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000b1')$$), 'forbidden', 'STORY-066 cell 13 a viewer cannot');
select is(pg_temp.msg($$select public.list_open_invites('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2')$$), 'not_found', 'STORY-066 cell 13 the owner of G1 cannot list G2''s invites (not_found)');
select is(pg_temp.msg($$select public.list_open_invites('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b1')$$), 'not_found', 'STORY-066 cell 13 and the owner of G2 cannot list G1''s');
reset role;
delete from public.invites where group_id = '00000000-0000-0000-0000-0000000000b1';
select is(pg_temp.listing('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1'), '[]'::jsonb, 'STORY-066 edge no open invites: an empty array (the screen says "No open invites")');

select * from finish();
rollback;
