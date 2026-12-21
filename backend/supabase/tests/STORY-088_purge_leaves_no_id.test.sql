-- STORY-088 AC5, AC7, AC8 (security review of #62, M-62-1 and L-62-3): after the purge nothing in the database still names the deleted account, wherever it was written, and the request signs the
-- account out of every device at once.
--   M-62-1: after purge_account, no column of any base table in `public` or `app` that can hold an id (uuid, uuid[], text, varchar, jsonb, json) holds the deleted account's id. The scan reads
--           information_schema, so a column added later is covered without a change here. There is no allowed exception: activity_log.target_account_id (no foreign key) is the known case.
--           The entries themselves stay (AC8: the log keeps every column but the actor), only the identifier goes.
--   L-62-3: request_account_deletion deletes the caller's auth.sessions rows as well as the refresh tokens (a refresh token belongs to a session; the access token still in hand then fails every
--           session-bound call).
-- Contract: docs/testing/s4/S4-10.md. Runs on the local stack; Supabase's auth.sessions and auth.refresh_tokens are real there. Synthetic data only.
begin;
select plan(16);
\ir fixtures/rls_fixture.psql
update public.consent_records set withdrawn_at = null where subject_profile_id is not null;

create function pg_temp.id(p text) returns uuid language sql immutable as $f$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $f$;
create function pg_temp.as_call(p_who text, q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin perform pg_temp.act(pg_temp.id(p_who)); execute q into r; reset role; perform set_config('request.jwt.claims', '', true); return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; perform set_config('request.jwt.claims', '', true); return 'err:' || s || ':' || m; end $f$;
create function pg_temp.svc(q text) returns text language plpgsql as $f$
declare r text; s text; m text;
begin set local role service_role; execute q into r; reset role; return coalesce(r, 'null');
exception when others then get stacked diagnostics s = returned_sqlstate, m = message_text; reset role; return 'err:' || s || ':' || m; end $f$;

-- Every place in public and app (base tables only) whose value, read as text, contains the id: 'table.column' for each. Runs as the table owner, so row security does not hide anything.
create function pg_temp.holders(p_id uuid) returns text[] language plpgsql as $f$
declare c record; n bigint; out text[] := '{}';
begin
  for c in
    select col.table_schema, col.table_name, col.column_name
      from information_schema.columns col
      join information_schema.tables t on t.table_schema = col.table_schema and t.table_name = col.table_name and t.table_type = 'BASE TABLE'
     where col.table_schema in ('public', 'app')
       and (col.data_type in ('uuid', 'text', 'character varying', 'jsonb', 'json') or (col.data_type = 'ARRAY' and col.udt_name in ('_uuid', '_text', '_varchar')))
     order by 1, 2, 3
  loop
    execute format('select count(*) from %I.%I where %I::text like %L', c.table_schema, c.table_name, c.column_name, '%' || p_id::text || '%') into n;
    if n > 0 then out := out || (c.table_name || '.' || c.column_name); end if;
  end loop;
  return out;
end $f$;

-- ---------- a member (a3) with a trail: entries about them and by them, an invite they made and one they used, a managed-people record of their own is not needed
insert into public.activity_log (group_id, actor_account_id, action, target_account_id, at) values
  (pg_temp.id('b1'), pg_temp.id('a1'), 'join', pg_temp.id('a3'), now() - interval '40 days'),
  (pg_temp.id('b1'), pg_temp.id('a1'), 'role_change', pg_temp.id('a3'), now() - interval '30 days'),
  (pg_temp.id('b1'), pg_temp.id('a3'), 'leave', pg_temp.id('a3'), now() - interval '2 days'),
  (pg_temp.id('b1'), pg_temp.id('a3'), 'invite', pg_temp.id('a2'), now() - interval '1 day');
insert into public.invites (group_id, token_hash, role, created_by, used_at, used_by) values
  (pg_temp.id('b1'), decode(md5('s410-m1') || md5('s410-m2'), 'hex'), 'viewer', pg_temp.id('a3'), now() - interval '3 days', pg_temp.id('a4'));
insert into public.invites (group_id, token_hash, role, created_by, used_at, used_by) values
  (pg_temp.id('b1'), decode(md5('s410-m3') || md5('s410-m4'), 'hex'), 'viewer', pg_temp.id('a1'), now() - interval '3 days', pg_temp.id('a3'));
-- two sessions and two refresh tokens of a3, one session of a4 (a control)
insert into auth.sessions (id, user_id) values (gen_random_uuid(), pg_temp.id('a3')), (gen_random_uuid(), pg_temp.id('a3')), (gen_random_uuid(), pg_temp.id('a4'));
insert into auth.refresh_tokens (token, user_id) values ('s410-t1', pg_temp.id('a3')::text), ('s410-t2', pg_temp.id('a3')::text), ('s410-t3', pg_temp.id('a4')::text);

select cmp_ok(coalesce(array_length(pg_temp.holders(pg_temp.id('a3')), 1), 0), '>=', 6, 'STORY-088 M-62-1 the scan works: before the deletion many places hold the account id (the table lists them: accounts, memberships, profiles, consent_records, activity_log, invites ...)');
select ok(pg_temp.holders(pg_temp.id('a3')) @> array['activity_log.target_account_id', 'activity_log.actor_account_id', 'invites.used_by', 'consent_records.account_id'], 'STORY-088 M-62-1 and it finds the known ones, the column without a foreign key included');

-- ---------- L-62-3: the request signs the account out everywhere
select is((select count(*)::int from auth.sessions where user_id = pg_temp.id('a3')), 2, 'STORY-088 L-62-3 (control) two sessions before the request');
select is(pg_temp.as_call('a3', $$select public.request_account_deletion('app') is not null$$), 'true', 'STORY-088 AC3 the request is accepted');
select is((select count(*)::int from auth.sessions where user_id = pg_temp.id('a3')), 0, 'STORY-088 L-62-3 no auth.sessions row of the account is left: an access token in hand fails every session-bound call');
select is((select count(*)::int from auth.refresh_tokens where user_id = pg_temp.id('a3')::text), 0, 'STORY-088 AC3 and no refresh token');
select is((select count(*)::int from auth.sessions where user_id = pg_temp.id('a4')) + (select count(*)::int from auth.refresh_tokens where user_id = pg_temp.id('a4')::text), 2, 'STORY-088 L-62-3 another account keeps its session and its refresh token');
select is(pg_temp.as_call('a3', $$select public.request_account_deletion('app') is not null$$), 'true', 'STORY-088 AC3 asking again is accepted and changes nothing more (idempotent)');

-- ---------- M-62-1: the purge
update public.deletion_requests set requested_at = now() - interval '8 days', due_by = now() + interval '22 days' where account_id = pg_temp.id('a3');
select is(pg_temp.svc($$select public.purge_account(pg_temp.id('a3'), now())$$), 'true', 'STORY-088 AC5 the account is purged on day 8');
select is(pg_temp.holders(pg_temp.id('a3')), '{}'::text[], 'STORY-088 M-62-1 no column in public or app holds the deleted account id any more (generic scan of information_schema; no exception)');
select is((select count(*)::int from public.activity_log where group_id = pg_temp.id('b1')), 4, 'STORY-088 AC8 the entries are all still there: only the identifier went');
select is((select count(*)::int from public.activity_log where action = 'join' and target_account_id is null and actor_account_id = pg_temp.id('a1')), 1, 'STORY-088 AC8 an entry about the deleted person keeps what it says (who did it, what, when) and has no target');
select is((select count(*)::int from public.activity_log where actor_account_id is null and action in ('leave', 'invite')), 2, 'STORY-088 AC8 the entries the person made keep every column but the actor (control, as before)');
select is((select target_account_id from public.activity_log where action = 'invite'), pg_temp.id('a2'), 'STORY-088 M-62-1 an entry that names ANOTHER account keeps that target (nothing is over-deleted)');
select is((select count(*)::int from public.invites where used_by is null and used_at is not null) >= 1, true, 'STORY-088 AC7 the invite the person used is still a used invite, without their id');
select cmp_ok(coalesce(array_length(pg_temp.holders(pg_temp.id('a4')), 1), 0), '>=', 3, 'STORY-088 M-62-1 (control) another account is still found in its places: the purge removed one account only');
select * from finish();
rollback;
