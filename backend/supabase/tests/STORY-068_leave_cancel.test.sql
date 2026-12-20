-- STORY-068 (FS-9 "Cancel request"): public.cancel_leave(p_actor, p_now), service_role only. The requester's own pending request is deleted; nothing else changes; no log entry.
begin;
select plan(11);
\ir fixtures/rls_fixture.psql

create function pg_temp.req(p_actor uuid) returns text language plpgsql as $$
declare m text; r uuid; begin set local role service_role; r := public.request_leave(p_actor); reset role; return r::text; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.cancel(p_actor uuid) returns text language plpgsql as $$
declare m text; begin set local role service_role; perform public.cancel_leave(p_actor); reset role; return 'ok'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;

select is(has_function_privilege('authenticated', 'public.cancel_leave(uuid,timestamptz)', 'EXECUTE') or has_function_privilege('anon', 'public.cancel_leave(uuid,timestamptz)', 'EXECUTE'), false, 'STORY-068 cancel no client can call it directly');
select is(has_function_privilege('service_role', 'public.cancel_leave(uuid,timestamptz)', 'EXECUTE'), true, 'STORY-068 cancel service_role can');
create temp table _r as select pg_temp.req('00000000-0000-0000-0000-0000000000a3')::uuid as m, pg_temp.req('00000000-0000-0000-0000-0000000000a6')::uuid as m2;
select is(pg_temp.cancel('00000000-0000-0000-0000-0000000000a1'), 'not_pending', 'STORY-068 cancel the owner cannot cancel M''s request (they have none of their own)');
select is(pg_temp.cancel('00000000-0000-0000-0000-0000000000a2'), 'not_pending', 'STORY-068 cancel nor can a caregiver');
select is(pg_temp.cancel('00000000-0000-0000-0000-0000000000a5'), 'not_pending', 'STORY-068 cancel another family''s owner gets nothing, and learns nothing about M''s request');
select is((select count(*)::int from public.leave_requests where status = 'pending'), 2, 'STORY-068 cancel those three calls changed nothing');
select is(pg_temp.cancel('00000000-0000-0000-0000-0000000000a3'), 'ok', 'STORY-068 cancel the requester cancels their own pending request');
select is((select count(*)::int from public.leave_requests where account_id = '00000000-0000-0000-0000-0000000000a3'), 0, 'STORY-068 cancel and the row is gone');
select is((select count(*)::int from public.leave_requests where id = (select m2 from _r) and status = 'pending'), 1, 'STORY-068 cancel the other family''s request is untouched');
select is(pg_temp.cancel('00000000-0000-0000-0000-0000000000a3'), 'not_pending', 'STORY-068 cancel a second cancel is not_pending');
select is((select count(*)::int from public.activity_log), 0, 'STORY-068 cancel no activity entry was written');

select * from finish();
rollback;
