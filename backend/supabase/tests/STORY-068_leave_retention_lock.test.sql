-- STORY-068, security review of PR #27: L20 (decided leave requests older than 12 months are purged with the activity log, DATA_INVENTORY row 15) and
-- L19 (a person removed while their request is pending: the request is gone and deciding it is not_found, not a deadlock or an approval). Not a protected test.
begin;
select plan(11);
\ir fixtures/rls_fixture.psql

create function pg_temp.purge(p_now timestamptz) returns text language plpgsql as $$
declare r int; m text; begin set local role service_role; r := public.purge_activity_log(p_now); reset role; return r::text; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.decide(p_actor uuid, p_req uuid, p_approve boolean) returns text language plpgsql as $$
declare m text; r jsonb; begin set local role service_role; r := public.decide_leave(p_actor, p_req, p_approve, '2026-12-21 10:00:00+00'); reset role; return r->>'status'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;
create function pg_temp.rm(p_actor uuid, p_target uuid) returns text language plpgsql as $$
declare m text; begin set local role service_role; perform public.remove_member(p_actor, p_target, '2026-12-21 10:00:00+00'); reset role; return 'ok'; exception when others then get stacked diagnostics m = message_text; reset role; return m; end $$;

-- L20: four rows for different ages and states, and one old activity entry
insert into public.leave_requests (id, account_id, group_id, status, requested_at, decided_by, decided_at) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', 'approved', now() - interval '14 months', '00000000-0000-0000-0000-0000000000a1', now() - interval '14 months'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', 'declined', now() - interval '1 month', '00000000-0000-0000-0000-0000000000a1', now() - interval '1 month'),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1', 'declined', now() - interval '13 months', '00000000-0000-0000-0000-0000000000a1', now() - interval '13 months');
insert into public.leave_requests (id, account_id, group_id, requested_at) values
  ('00000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000b1', now() - interval '20 months');
insert into public.activity_log (group_id, action, at) values ('00000000-0000-0000-0000-0000000000b1', 'join', now() - interval '20 months');

select is(pg_temp.purge('2027-06-01 00:00:00+00'), 'invalid_now', 'STORY-068 L20 a clock in the future is refused, as before (the function keeps its guard)');
select is((select count(*)::int from public.leave_requests), 4, 'STORY-068 L20 and nothing was deleted');
select is(pg_temp.purge(now()), '3', 'STORY-068 L20 the job reports the sum: one old activity entry and the two decided requests older than 12 months');
select is((select string_agg(right(id::text, 2), ',' order by id) from public.leave_requests), 'e2,e4', 'STORY-068 L20 the recent decided request and the open one are kept');
select is((select count(*)::int from public.activity_log), 0, 'STORY-068 L20 the old activity entry went too');
select is(has_function_privilege('authenticated', 'public.purge_activity_log(timestamptz)', 'EXECUTE') or has_function_privilege('anon', 'public.purge_activity_log(timestamptz)', 'EXECUTE'), false, 'STORY-068 L20 still nobody but the service role can run it');

-- L19: V (a4) has an open request (e4); the owner removes V; deciding it afterwards
select is(pg_temp.rm('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a4'), 'ok', 'STORY-068 L19 the owner removes V while V''s request is pending');
select is((select count(*)::int from public.leave_requests where id = '00000000-0000-0000-0000-0000000000e4'), 0, 'STORY-068 L19 the pending request went with the move');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e4', true), 'not_found', 'STORY-068 L19 approving it afterwards is not_found, and moves nobody a second time');
select is(pg_temp.decide('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e2', true), 'not_pending', 'STORY-068 L19 (control) a decided request is still not_pending');
select is((select count(*)::int from public.activity_log where action = 'leave'), 0, 'STORY-068 L19 no leave entry was written');

select * from finish();
rollback;
