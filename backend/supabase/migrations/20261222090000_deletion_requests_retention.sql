-- Retention of the deletion-request record (owner decision OD-031, 22 Dec 2026; DATA_INVENTORY row 17). Forward-only.
-- After an account is deleted, the only trace is the deletion_requests row (dates and channel, no name, no email, no health data). The privacy text says
-- it is removed after 12 months. Until now nothing removed it. The nightly job purge-activity-log calls public.purge_activity_log, so the delete rides on it,
-- as the leave-request retention did (20261221125200): same clock guard, and the number returned is the sum of all three deletes. A request that is still
-- open (neither completed nor cancelled) is never deleted here. The first statements are the body of 20261221125200, unchanged.
-- 12 months is the one-year period of DPDP Rules 2025 rule 8(3) as read on a secondary mirror on 19 Dec 2026 (UNVERIFIED against the Gazette text).
create or replace function public.purge_activity_log(p_now timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_deleted  integer;
  v_leave    integer;
  v_deletion integer;
begin
  if p_now is null or p_now > now() + interval '5 minutes' then raise exception 'invalid_now' using errcode = 'P0001'; end if;
  delete from public.activity_log where at < p_now - interval '12 months';
  get diagnostics v_deleted = row_count;
  delete from public.leave_requests where status <> 'pending' and decided_at < p_now - interval '12 months';
  get diagnostics v_leave = row_count;
  delete from public.deletion_requests where coalesce(completed_at, cancelled_at) < p_now - interval '12 months';
  get diagnostics v_deletion = row_count;
  return v_deleted + v_leave + v_deletion;
end
$$;
revoke all on function public.purge_activity_log(timestamptz) from public, anon, authenticated;
grant execute on function public.purge_activity_log(timestamptz) to service_role;
