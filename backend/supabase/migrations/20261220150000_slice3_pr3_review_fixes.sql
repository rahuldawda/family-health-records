-- Slice 3: fixes from the security review of PR 3 (docs/security/reviews/slice-3-pr3.md): H1, M2, L8, L9. Forward-only; replaces functions by
-- create or replace (same signatures, same grants). No slice 2 file is edited.

-- ---------- L8: the age gate is answered for the caller only. app.age_gate_open(uuid) answered for any account id and was executable by clients.
create function app.my_age_gate_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.age_gate_open((select auth.uid()))
$$;
revoke all on function app.my_age_gate_open() from public, anon;
grant execute on function app.my_age_gate_open() to authenticated;

drop policy memberships_select_own_or_group on public.memberships;
create policy memberships_select_own_or_group on public.memberships
  for select to authenticated
  using ((account_id = (select auth.uid()) and (select app.my_age_gate_open()))
         or (group_id = (select app.my_group_id()) and app.subject_has_consent(account_id)));
-- app.group_of and the policies run it as their owner; nobody else needs it
revoke all on function app.age_gate_open(uuid) from public, anon, authenticated;

-- ---------- H1: Supabase Auth writes auth.audit_log_entries rows (email, Google name, IP address) on sign-up, sign-in and refresh. The table has
-- no foreign key to auth.users, so nothing cascades. Checked on the local stack (GoTrue v2.199.0): payload is json; a sign-in row carries the user id as
-- payload->>'actor_id', a row made by the admin API carries it as payload->'traits'->>'user_id'. Both are deleted.

-- ---------- save_about_you: as in 20261220120000, plus H1 (audit rows) and M2 (only a profile a caregiver manages is detached; any other is deleted)
-- M2 (compliance, 20 Dec 2026): the bootstrap founder's pre-made profile has no manager (managed_by is null). If the founder is refused as under 18 it is
-- deleted with the rest, so the founder's name does not stay behind. A profile with a manager (a handover) is detached with its details and consent intact.
create or replace function public.save_about_you(p_account_id uuid, p_full_name text, p_date_of_birth date, p_now timestamptz default now())
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_account public.accounts%rowtype;
  v_profile public.profiles%rowtype;
  v_name    text := btrim(p_full_name, E' \t\r\n');
  v_today   date := (p_now at time zone 'Asia/Kolkata')::date;
  v_invite  uuid;
  v_detach  boolean;
begin
  select a.* into v_account from public.accounts a
   where a.id = p_account_id and exists (select 1 from public.memberships m where m.account_id = a.id)
   for update of a;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select p.* into v_profile from public.profiles p where p.account_id = p_account_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;

  if v_name is null or v_name = '' or char_length(v_name) > 200 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if p_date_of_birth is null or p_date_of_birth > v_today then raise exception 'invalid_date' using errcode = 'P0001'; end if;

  if v_account.age_confirmed_at is not null then
    if v_profile.full_name = v_name and v_profile.date_of_birth = p_date_of_birth then return 'saved'; end if;
    raise exception 'already_saved' using errcode = 'P0001';
  end if;

  if not app.is_adult(p_date_of_birth, v_today) then
    select i.id into v_invite from public.invites i where i.used_by = p_account_id order by i.used_at desc limit 1;
    -- detach only a profile that existed before the account AND has a manager (a caregiver's record); otherwise it is the person's own and goes
    v_detach := v_invite is not null
            and exists (select 1 from public.invites i where i.id = v_invite and i.claim_profile_id = v_profile.id)
            and v_profile.managed_by is not null;

    delete from public.activity_log
     where actor_account_id = p_account_id or target_account_id = p_account_id
        or (v_invite is not null and invite_id = v_invite and action in ('join', 'handover'));
    if v_invite is not null then
      update public.invites set used_by = null, refused_reason = 'under_18' where id = v_invite;
    end if;
    delete from public.invite_claims where email = (select lower(u.email) from auth.users u where u.id = p_account_id);
    if v_detach then
      update public.profiles set account_id = null where id = v_profile.id;
    else
      delete from public.profiles where id = v_profile.id;
    end if;
    delete from public.accounts where id = p_account_id;       -- memberships and consent records cascade
    -- H1: Auth's own log of this person's sign-up and sign-ins (email, name, IP address); no foreign key, so nothing else removes it
    delete from auth.audit_log_entries
     where payload->>'actor_id' = p_account_id::text or payload->'traits'->>'user_id' = p_account_id::text;
    delete from auth.users where id = p_account_id;            -- identities, sessions and refresh tokens cascade
    return 'under_18';
  end if;

  update public.profiles set full_name = v_name, date_of_birth = p_date_of_birth where id = v_profile.id;
  update public.accounts set age_confirmed_at = p_now where id = p_account_id;
  return 'saved';
end
$$;
revoke all on function public.save_about_you(uuid, text, date, timestamptz) from public, anon, authenticated;
grant execute on function public.save_about_you(uuid, text, date, timestamptz) to service_role;

-- ---------- slice 2's remove_orphan_auth_users, with the same H1 cleanup (replaces the function; the slice 2 migration is not edited)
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

-- ---------- L9: expired rate-limit rows are removed every night, not by chance. A window is an hour; a row older than a day can never be read again.
-- Same shape as purge_activity_log: returns the count, refuses a clock more than 5 minutes ahead.
create function public.purge_rate_limit_hits(p_now timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if p_now is null or p_now > now() + interval '5 minutes' then raise exception 'invalid_now' using errcode = 'P0001'; end if;
  delete from public.rate_limit_hits where window_start < p_now - interval '1 day';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end
$$;
revoke all on function public.purge_rate_limit_hits(timestamptz) from public, anon, authenticated;
grant execute on function public.purge_rate_limit_hits(timestamptz) to service_role;
