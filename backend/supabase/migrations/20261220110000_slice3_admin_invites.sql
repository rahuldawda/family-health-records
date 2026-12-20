-- Slice 3, PR 2: change role and transfer ownership (STORY-062), create and list invites (STORY-066).
-- Forward-only. Contract: docs/testing/SLICE3_ACCEPTANCE.md sections 3.3 and 3.4, ADR-003 addendum (docs/adr/ADR-003-addendum-slice3.md).
-- Every function is SECURITY DEFINER with an empty search_path and executable by service_role only: the Edge Function passes the account
-- id that Supabase Auth verified. Errors are P0001 with a fixed code as the message; no name, id or value is ever put in one.

-- ---------- invites: what the owner confirmed, and why a joined person was refused (STORY-066 AC7, STORY-100 AC8)
alter table public.invites
  add column adult_confirmed_at timestamptz,
  add column refused_reason text check (refused_reason = 'under_18');

-- ---------- one definition of "which group is this account in", used by RLS and by the admin functions alike
-- The group of p_account, but only while both consent records are live (the slice 2 rule). PR 3 adds the age gate here, once.
create function app.group_of(p_account uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.group_id
    from public.memberships m
   where m.account_id = p_account
     and exists (select 1 from public.consent_records c
                  where c.account_id = m.account_id and c.kind = 'privacy_notice' and c.withdrawn_at is null)
     and exists (select 1 from public.consent_records c
                  where c.account_id = m.account_id and c.kind = 'family_visibility' and c.withdrawn_at is null)
$$;
revoke all on function app.group_of(uuid) from public, anon, authenticated;

-- app.my_group_id() keeps its signature, grants and meaning; it now asks group_of about the caller.
create or replace function app.my_group_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select app.group_of((select auth.uid()))
$$;

-- ---------- change a member's role (STORY-062 cells 1-7)
-- Order of checks: the actor's group (not_found), the target in that group (not_found, whatever the actor's role: cross-group is 404 for
-- everyone), the actor is the owner (forbidden), the role is caregiver, member or viewer (invalid_role), the target is not the owner (invalid_target).
create function public.change_member_role(p_actor uuid, p_target uuid, p_new_role text, p_now timestamptz default now())
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group       uuid := app.group_of(p_actor);
  v_actor_role  text;
  v_target_role text;
begin
  if v_group is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- lock the actor's and the target's rows in ONE statement, ordered by account id: two calls that touch the same pair (a transfer and a
  -- role change) then take the locks in the same order and cannot deadlock (security review L1). The roles are read after the lock.
  perform 1 from public.memberships m where m.group_id = v_group and m.account_id in (p_actor, p_target) order by m.account_id for update;
  select m.role into v_actor_role from public.memberships m where m.account_id = p_actor and m.group_id = v_group;
  select m.role into v_target_role from public.memberships m where m.account_id = p_target and m.group_id = v_group;
  if v_target_role is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_actor_role is distinct from 'owner' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_new_role is null or p_new_role not in ('caregiver', 'member', 'viewer') then raise exception 'invalid_role' using errcode = 'P0001'; end if;
  -- the owner cannot be targeted, and neither can a member who cannot act yet (consent withdrawn, age not confirmed): security review M1
  if v_target_role = 'owner' or app.group_of(p_target) is distinct from v_group then raise exception 'invalid_target' using errcode = 'P0001'; end if;
  -- the role the person already has: accepted, changes nothing, and is not a change of role, so it is not logged
  if v_target_role = p_new_role then return; end if;

  update public.memberships set role = p_new_role where account_id = p_target and group_id = v_group;
  insert into public.activity_log (group_id, actor_account_id, action, target_account_id, old_role, new_role, at)
  values (v_group, p_actor, 'role_change', p_target, v_target_role, p_new_role, p_now);
end
$$;
revoke all on function public.change_member_role(uuid, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.change_member_role(uuid, uuid, text, timestamptz) to service_role;

-- ---------- transfer ownership (STORY-062 cells 8-12): the target becomes owner, the former owner becomes a caregiver, in one transaction
-- The unique owner index is per group and not deferrable, so the owner is demoted before the target is promoted.
create function public.transfer_ownership(p_actor uuid, p_target uuid, p_now timestamptz default now())
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group       uuid := app.group_of(p_actor);
  v_actor_role  text;
  v_target_role text;
begin
  if v_group is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform 1 from public.memberships m where m.group_id = v_group and m.account_id in (p_actor, p_target) order by m.account_id for update;
  select m.role into v_actor_role from public.memberships m where m.account_id = p_actor and m.group_id = v_group;
  select m.role into v_target_role from public.memberships m where m.account_id = p_target and m.group_id = v_group;
  if v_target_role is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if v_actor_role is distinct from 'owner' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_target = p_actor then raise exception 'invalid_target' using errcode = 'P0001'; end if;
  -- the new owner must be able to act: not a member who withdrew consent or has not confirmed their age (security review M1)
  if app.group_of(p_target) is distinct from v_group then raise exception 'invalid_target' using errcode = 'P0001'; end if;

  update public.memberships set role = 'caregiver' where account_id = p_actor and group_id = v_group;
  update public.memberships set role = 'owner' where account_id = p_target and group_id = v_group;
  -- one entry per account, both with the owner as actor
  insert into public.activity_log (group_id, actor_account_id, action, target_account_id, old_role, new_role, at) values
    (v_group, p_actor, 'role_change', p_target, v_target_role, 'owner', p_now),
    (v_group, p_actor, 'role_change', p_actor, 'owner', 'caregiver', p_now);
end
$$;
revoke all on function public.transfer_ownership(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.transfer_ownership(uuid, uuid, timestamptz) to service_role;

-- ---------- create an invite (STORY-066 AC1, AC4, AC7, cells 8-12 and 14)
-- Order: the group is the actor's (not_found), the actor is the owner (forbidden), the role is caregiver, member or viewer (invalid_role),
-- the owner confirmed the person is 18 or older (adult_not_confirmed). The raw token never reaches the database: p_token_hash is its SHA-256.
-- A handover (p_claim_profile_id, STORY-065) arrives in PR 5; until then it is refused with handover_invalid and nothing is written.
create function public.create_invite(
  p_actor            uuid,
  p_group_id         uuid,
  p_token_hash       bytea,
  p_role             text,
  p_adult_confirmed  boolean,
  p_claim_profile_id uuid default null,
  p_now              timestamptz default now()
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group uuid := app.group_of(p_actor);
  v_role  text;
  v_id    uuid;
begin
  if v_group is null or v_group is distinct from p_group_id then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- the owner's row is locked (security review L2): a transfer in flight finishes first, and two invites by one owner queue up, so the cap below holds
  select m.role into v_role from public.memberships m where m.account_id = p_actor and m.group_id = v_group for update;
  if v_role is distinct from 'owner' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_role is null or p_role not in ('caregiver', 'member', 'viewer') then raise exception 'invalid_role' using errcode = 'P0001'; end if;
  if p_adult_confirmed is distinct from true then raise exception 'adult_not_confirmed' using errcode = 'P0001'; end if;
  if p_claim_profile_id is not null then raise exception 'handover_invalid' using errcode = 'P0001'; end if;
  -- limits (security review L5, team-lead decision 20 Dec 2026): at most 20 open invites in the family, and 20 created per hour by one account.
  -- The hour counter is rate_limit_hits, keyed by a hash of the account id (no name or email is stored); a refused call rolls its own count back.
  if (select count(*) from public.invites i where i.group_id = v_group and i.used_at is null and i.expires_at > p_now) >= 20 then
    raise exception 'too_many_open_invites' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('create_invite:' || p_actor::text, 'UTF8')), 20, 3600, p_now) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.invites (group_id, token_hash, role, created_by, created_at, expires_at, adult_confirmed_at)
  values (v_group, p_token_hash, p_role, p_actor, p_now, p_now + interval '7 days', p_now)
  returning id into v_id;
  insert into public.activity_log (group_id, actor_account_id, action, invite_id, at)
  values (v_group, p_actor, 'invite', v_id, p_now);
  return v_id;
end
$$;
revoke all on function public.create_invite(uuid, uuid, bytea, text, boolean, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.create_invite(uuid, uuid, bytea, text, boolean, uuid, timestamptz) to service_role;

-- ---------- the owner's list of invites (STORY-066 AC5, cell 13). Clients have no privilege on invites; this is the only read path.
-- Open invites (unused, not expired) plus those refused for being under 18. Exactly the keys id, role, for_name, expires_at, status: never
-- a token, a hash, a link or a creator. An empty list is [].
create function public.list_open_invites(p_actor uuid, p_group_id uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group uuid := app.group_of(p_actor);
  v_role  text;
begin
  if v_group is null or v_group is distinct from p_group_id then raise exception 'not_found' using errcode = 'P0001'; end if;
  select m.role into v_role from public.memberships m where m.account_id = p_actor and m.group_id = v_group;
  if v_role is distinct from 'owner' then raise exception 'forbidden' using errcode = 'P0001'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', i.id,
             'role', i.role,
             'for_name', p.full_name,
             'expires_at', i.expires_at,
             'status', case when i.refused_reason = 'under_18' then 'refused_under_18' else 'open' end)
           order by i.expires_at, i.id)
      from public.invites i
      left join public.profiles p on p.id = i.claim_profile_id
     where i.group_id = v_group
       and ((i.used_at is null and i.expires_at > p_now) or i.refused_reason = 'under_18')
  ), '[]'::jsonb);
end
$$;
revoke all on function public.list_open_invites(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.list_open_invites(uuid, uuid, timestamptz) to service_role;
