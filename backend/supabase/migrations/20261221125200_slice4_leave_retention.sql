-- Slice 4, PR S4-5: retention of decided leave requests (security review L20; DATA_INVENTORY row 15: one year). Forward-only.
-- The nightly job purge-activity-log calls public.purge_activity_log, so the new delete rides on it: the same clock guard (no p_now in the future), and the
-- number returned (the job's `processed`) is the sum of both deletes. A pending request is never deleted here: it is open, not old. The first statement
-- is the body of 20261220100000, unchanged.
create or replace function public.purge_activity_log(p_now timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
  v_leave   integer;
begin
  if p_now is null or p_now > now() + interval '5 minutes' then raise exception 'invalid_now' using errcode = 'P0001'; end if;
  delete from public.activity_log where at < p_now - interval '12 months';
  get diagnostics v_deleted = row_count;
  delete from public.leave_requests where status <> 'pending' and decided_at < p_now - interval '12 months';
  get diagnostics v_leave = row_count;
  return v_deleted + v_leave;
end
$$;
revoke all on function public.purge_activity_log(timestamptz) from public, anon, authenticated;
grant execute on function public.purge_activity_log(timestamptz) to service_role;
