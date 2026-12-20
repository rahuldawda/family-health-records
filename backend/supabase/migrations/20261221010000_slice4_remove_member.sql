-- Slice 4, PR S4-6: the owner removes a member (STORY-069). Also builds the one move that an approved leave reuses (STORY-068, PR S4-5).
-- Forward-only; no earlier migration is edited. Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-6.
--
-- app.move_member_to_new_group(p_target): the person's membership leaves their family; they become the owner of a NEW group (created_by = them) and their own
-- profile moves into it. Documents, pages and lab values are keyed by profile_id, so they follow the profile and nothing else is copied: storage object keys are
-- untouched. What the person uploaded for other profiles, and the managed profiles they created, stay where they are (with managed_by cleared); the open invites
-- they created expire and their claims are deleted. A handover profile is the person's own
-- profile, so it goes with them (S4-Q4). Not executable by any role: only the SECURITY DEFINER functions below (and later decide_leave) call it, as the owner of the schema.
-- It writes no activity entry: the entry belongs to the entry point (`remove` here, `leave` in S4-5).
--
-- Errors are fixed words. An integrity violation inside the move is caught and re-raised as `move_failed`, so a constraint's "Failing row contains ..." detail (which
-- would carry a name or a date of birth) never reaches the client or the log.

-- D2 (b), team-lead interim default pending the owner: a group created by a REMOVAL cannot create invites (groups.can_invite = false; the trigger below refuses
-- with invite_not_allowed), so a removed person cannot use their new group to fill the deployment's accounts. An approved voluntary leave keeps it true.
-- How such a group gets unlocked is the owner's later decision; for now it stays locked.
alter table public.groups add column can_invite boolean not null default true;

create function app.invites_guard_can_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce((select g.can_invite from public.groups g where g.id = new.group_id), true) then
    raise exception 'invite_not_allowed' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.invites_guard_can_invite() from public, anon, authenticated, service_role;
create trigger invites_can_invite before insert on public.invites for each row execute function app.invites_guard_can_invite();

create function app.move_member_to_new_group(p_target uuid, p_can_invite boolean default true)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old     uuid;
  v_role    text;
  v_profile uuid;
  v_new     uuid;
begin
  begin
    select m.group_id, m.role, m.own_profile_id into v_old, v_role, v_profile
      from public.memberships m where m.account_id = p_target for update;
    if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
    -- the owner of a family cannot move out of it: ownership is transferred first (STORY-062)
    if v_role = 'owner' then raise exception 'invalid_target' using errcode = 'P0001'; end if;

    -- a neutral name: the person renames it later; it holds nothing about the old family or the person
    insert into public.groups (name, created_by, can_invite) values ('My family', p_target, p_can_invite) returning id into v_new;
    -- the person's own profile: found by its id on the membership OR by its account (security review L23), so a membership with no own_profile_id cannot
    -- leave the profile behind. managed_by is cleared: the manager stays in the old family, and a profile with a login of its own is read by its own consent.
    update public.profiles set group_id = v_new, managed_by = null
     where group_id = v_old and (id = v_profile or account_id = p_target);
    -- fail closed: if the person's profile is still in the old family, nothing moves (L23)
    if exists (select 1 from public.profiles p where p.group_id = v_old and (p.id = v_profile or p.account_id = p_target)) then
      raise exception 'move_failed' using errcode = 'P0001';
    end if;
    -- profiles of the old family that name the person as their manager (the managed people they created) stay, but no longer anchor any right to someone
    -- who is outside the family (L24). Only profiles WITHOUT a login: one with an account is read by its own consent, and save_about_you tells detach from delete by
    -- managed_by (L25)
    update public.profiles set managed_by = null where group_id = v_old and managed_by = p_target and account_id is null;
    -- invites the person created in the old family stop working now, and the claims on them go (L22): a former owner could otherwise pass the links on
    update public.invites set expires_at = least(expires_at, now()) where group_id = v_old and created_by = p_target and used_at is null;
    delete from public.invite_claims where invite_id in (select i.id from public.invites i where i.group_id = v_old and i.created_by = p_target and i.used_at is null);
    update public.memberships set group_id = v_new, role = 'owner' where account_id = p_target;
    return v_new;
  exception
    when integrity_constraint_violation then raise exception 'move_failed' using errcode = 'P0001';
  end;
end
$$;
revoke all on function app.move_member_to_new_group(uuid, boolean) from public, anon, authenticated, service_role;

-- ---------- remove_member (STORY-069; matrix cells 7-12)
-- Order of checks: the actor's group (not_found), the target is a member of it (not_found, whatever the actor's role: another family's member is 404 for everyone),
-- the actor is the owner (forbidden), the target is not the actor (invalid_target). Then the move, and one `remove` entry in the OLD group in the same transaction:
-- the owner as actor, the removed person as target, no name and no other id (STORY-070 AC12). A failing log write fails the removal.
create function public.remove_member(p_actor uuid, p_target uuid, p_now timestamptz default now())
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group      uuid := app.group_of(p_actor);
  v_actor_role text;
begin
  if v_group is null or p_target is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- both rows are locked in ONE statement, ordered by account id, as change_member_role does, so two calls on the same pair cannot deadlock
  perform 1 from public.memberships m where m.group_id = v_group and m.account_id in (p_actor, p_target) order by m.account_id for update;
  if not exists (select 1 from public.memberships m where m.account_id = p_target and m.group_id = v_group) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select m.role into v_actor_role from public.memberships m where m.account_id = p_actor and m.group_id = v_group;
  if v_actor_role is distinct from 'owner' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_actor = p_target then raise exception 'invalid_target' using errcode = 'P0001'; end if;

  -- at most 10 removals an hour per owner, after every check (security review M7): one owner cannot churn groups; over the limit nothing is written
  if not public.rate_limit_hit(sha256(convert_to('remove_member:' || p_actor::text, 'UTF8')), 10, 3600, coalesce(p_now, now())) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  perform app.move_member_to_new_group(p_target, false);
  insert into public.activity_log (group_id, actor_account_id, action, target_account_id, at)
  values (v_group, p_actor, 'remove', p_target, coalesce(p_now, now()));
end
$$;
revoke all on function public.remove_member(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.remove_member(uuid, uuid, timestamptz) to service_role;
