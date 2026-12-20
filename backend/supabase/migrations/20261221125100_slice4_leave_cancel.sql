-- Slice 4, PR S4-5: the requester withdraws their own pending leave request (FS-9 "Cancel request"). Forward-only.
-- The pending row is DELETED, not marked: nothing changed for the family, so there is nothing to keep, and the person may ask again (the daily limit in
-- request_leave still counts the earlier ask). No activity entry is written, for the same reason. Only the requester can do this: the actor's own pending
-- row is the only thing the function looks at, so an owner (or anyone else) passing their id cancels their own request or gets `not_pending`.
-- Fixed error word only: not_pending (no pending request, whoever asks, in whatever family).
create function public.cancel_leave(p_actor uuid, p_now timestamptz default now())
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from public.leave_requests where account_id = p_actor and status = 'pending';
  if not found then raise exception 'not_pending' using errcode = 'P0001'; end if;
end
$$;
revoke all on function public.cancel_leave(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.cancel_leave(uuid, timestamptz) to service_role;
