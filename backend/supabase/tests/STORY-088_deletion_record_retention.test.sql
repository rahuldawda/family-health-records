-- STORY-088 / OD-031: the deletion-request record (dates and channel only, no name or email) is removed 12 months after it was completed or cancelled,
-- by the nightly purge_activity_log. An open request is never removed. Not a protected test.
begin;
select plan(6);

create function pg_temp.purge(p_now timestamptz) returns text language plpgsql as $$
declare r int; m text; begin set local role service_role; r := public.purge_activity_log(p_now); reset role; return r::text; exception when others then get stacked diagnostics m = message_text; reset role; return m; end
$$;

insert into public.deletion_requests (id, account_id, requested_at, due_by, completed_at, cancelled_at, channel) values
  ('00000000-0000-0000-0000-0000000000d1', null, now() - interval '17 months', now() - interval '16 months', now() - interval '16 months 5 days', null, 'app'),   -- completed 16 months ago
  ('00000000-0000-0000-0000-0000000000d2', null, now() - interval '4 months', now() - interval '3 months', now() - interval '3 months 5 days', null, 'web'),   -- completed 3 months ago
  ('00000000-0000-0000-0000-0000000000d3', null, now() - interval '18 months', now() - interval '17 months', null, now() - interval '17 months 25 days', 'app');   -- cancelled 17 months ago
insert into public.deletion_requests (id, account_id, requested_at, due_by, channel) values
  ('00000000-0000-0000-0000-0000000000d4', null, now() - interval '23 months', now() - interval '22 months', 'app');                                    -- still open, however old

select is(pg_temp.purge(now()), '2', 'STORY-088 OD-031 the job reports the two records older than 12 months (one completed, one cancelled)');
select is((select string_agg(right(id::text, 2), ',' order by id) from public.deletion_requests), 'd2,d4', 'STORY-088 OD-031 the recent completed record and the open request are kept');
select is(pg_temp.purge(now()), '0', 'STORY-088 OD-031 a second run deletes nothing');
select is(pg_temp.purge(now() + interval '1 day'), 'invalid_now', 'STORY-088 OD-031 the clock guard is unchanged: a date in the future is refused');
select is((select count(*)::int from public.deletion_requests), 2, 'STORY-088 OD-031 and a refused call deleted nothing');
select is(has_function_privilege('authenticated', 'public.purge_activity_log(timestamptz)', 'EXECUTE') or has_function_privilege('anon', 'public.purge_activity_log(timestamptz)', 'EXECUTE'), false, 'STORY-088 OD-031 clients still cannot run the purge');

select * from finish();
rollback;
