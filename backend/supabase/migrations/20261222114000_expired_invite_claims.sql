-- STORY-091 AC8: the privacy text (policy.keep.p3) says that the name and email from Google are removed within 3 days when a person does not finish joining.
-- prepare-invite writes them to invite_claims BEFORE the sign-in exists. If the sign-in then breaks off, no auth user has that email, so the nightly job,
-- which found claims through the auth user only, left the row until someone opened another invite. The same held for a member who opened a second invite.
-- Longest stay: 10 minutes (the claim's life) + 24 hours + 24 hours to the next nightly run = 48 h 10 min, plus any delay of the run.
-- The function is the one from 20261220150000 with one statement more; signature, result (the number of sign-ins removed) and grants are unchanged.
create or replace function public.remove_orphan_auth_users(p_now timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_removed integer;
begin
  with orphans as (
    select u.id, lower(u.email) as email
      from auth.users u
     where u.created_at < p_now - interval '24 hours'
       and not exists (select 1 from public.accounts a where a.id = u.id)
  ), gone_claims as (
    delete from public.invite_claims c using orphans o
     where o.email is not null and c.email = o.email and c.expires_at - interval '10 minutes' < p_now - interval '24 hours' returning 1
  ), gone_audit as (
    delete from auth.audit_log_entries l using orphans o
     where l.payload->>'actor_id' = o.id::text or l.payload->'traits'->>'user_id' = o.id::text returning 1
  ), gone_users as (
    delete from auth.users u using orphans o where u.id = o.id returning 1
  )
  select count(*)::int into v_removed from gone_users;

  -- Every claim that expired more than 24 hours ago goes too, whoever it belongs to: no sign-in may exist for it. Nothing can use it (the hook and
  -- redeem_invite both want expires_at > now). If prepare-invite renews the row meanwhile, the condition is checked again on the new row, which stays.
  delete from public.invite_claims where expires_at < p_now - interval '24 hours';

  -- L12: Auth can write a row for a token refresh at the same moment as an under-18 refusal, after the refusal has deleted that person's rows. Any audit
  -- row older than an hour whose user id (the actor of a sign-in, or traits.user_id of a row made through the admin API) is no longer in auth.users is
  -- removed here. The all-zero id (service-role actions) and anything that is not a uuid are not user ids and are left alone; a live user is never touched.
  delete from auth.audit_log_entries l
   where l.created_at < p_now - interval '1 hour'
     and exists (
       select 1
         from (values (l.payload->>'actor_id'), (l.payload->'traits'->>'user_id')) as ids (id)
        where ids.id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          and ids.id <> '00000000-0000-0000-0000-000000000000'
          and not exists (select 1 from auth.users u where u.id::text = ids.id));
  return v_removed;
end
$$;
revoke all on function public.remove_orphan_auth_users(timestamptz) from public, anon, authenticated;
grant execute on function public.remove_orphan_auth_users(timestamptz) to service_role;
