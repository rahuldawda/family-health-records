-- Slice 3, PR 4: people without a login (STORY-064 managed adults, STORY-092 children): create, approve, decline, and who may read them.
-- Forward-only. Contract: the slice 3 acceptance page in docs/testing/, section 3.6; ADR-003 addendum (docs/adr/ADR-003-addendum-slice3.md).
-- Every function is SECURITY DEFINER with an empty search_path and executable by service_role only; errors are P0001 with a fixed code and never
-- carry a name, a date or an id. No activity_log entry is written for any of this (the action list of STORY-070 has none for it).

-- ---------- who reads a profile (replaces the slice 2 policy; the group rule is unchanged)
-- A profile with an account: the slice 2 consent rule. A profile without one (a managed person): its creator (while it has no account) and the owner
-- always; everyone else only while a live managed_adult consent exists for it, or, for a child, while the owner has approved it AND a live parental
-- consent exists. A member cannot read the creator's consent rows, hence the definer helper.
-- The helper reads the profile row itself and answers only for a profile in the caller's own family (security review L11): handed an arbitrary
-- profile id it says false, so it cannot be used to probe other families' profiles or their consent records.
create function app.managed_profile_visible(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p.account_id is not null then app.subject_has_consent(p.account_id)
    else p.managed_by = (select auth.uid())
      or (select app.my_role()) = 'owner'
      or exists (select 1 from public.consent_records c
                  where c.subject_profile_id = p.id and c.kind = 'managed_adult' and c.withdrawn_at is null)
      or (p.approved_at is not null and exists (select 1 from public.consent_records c
                  where c.subject_profile_id = p.id and c.kind = 'parental' and c.withdrawn_at is null))
  end
    from public.profiles p
   where p.id = p_profile and p.group_id = (select app.my_group_id())
$$;
revoke all on function app.managed_profile_visible(uuid) from public, anon;
grant execute on function app.managed_profile_visible(uuid) to authenticated;

drop policy profiles_select_my_group on public.profiles;
create policy profiles_select_my_group on public.profiles
  for select to authenticated
  using (group_id = (select app.my_group_id()) and coalesce(app.managed_profile_visible(id), false));

-- ---------- create a managed person and their consent record in one transaction (STORY-064 AC1-AC5, AC9, AC10; STORY-092 AC1, AC2, AC4-AC7)
-- The kind comes from the date of birth, in India at p_now: 18 or over is a managed adult (consent managed_adult, capacity caregiver_on_behalf, method
-- oral or signed_form); under 18 is a child (consent parental, capacity parent, method button). p_attested is the confirmation that the person can
-- decide for themselves and agreed (adult) or that the caller is the parent or guardian and agrees (child). A child created by the owner is approved at
-- once; one created by a caregiver waits for the owner (both approval columns stay null).
-- Order of checks: the group is the actor's (not_found), owner or caregiver (forbidden), invalid_name, invalid_date, invalid_relationship, consent_missing.
create function public.create_managed_profile(
  p_actor         uuid,
  p_group_id      uuid,
  p_full_name     text,
  p_date_of_birth date,
  p_relationship  text,
  p_text_version  text,
  p_method        text,
  p_attested      boolean,
  p_now           timestamptz default now()
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group   uuid := app.group_of(p_actor);
  v_role    text;
  v_name    text := btrim(p_full_name, E' \t\r\n');
  v_today   date := (p_now at time zone 'Asia/Kolkata')::date;
  v_adult   boolean;
  v_kind    text;
  v_id      uuid;
begin
  if v_group is null or v_group is distinct from p_group_id then raise exception 'not_found' using errcode = 'P0001'; end if;
  select m.role into v_role from public.memberships m where m.account_id = p_actor and m.group_id = v_group;
  if v_role is null or v_role not in ('owner', 'caregiver') then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if v_name is null or v_name = '' or char_length(v_name) > 200 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if p_date_of_birth is null or p_date_of_birth > v_today then raise exception 'invalid_date' using errcode = 'P0001'; end if;
  if p_relationship is null or p_relationship not in ('parent', 'spouse_or_partner', 'child', 'sibling', 'grandparent', 'other') then
    raise exception 'invalid_relationship' using errcode = 'P0001';
  end if;

  v_adult := app.is_adult(p_date_of_birth, v_today);
  v_kind := case when v_adult then 'managed_adult' else 'parental' end;
  if p_attested is distinct from true
     or p_method is null
     or p_method <> all (case when v_adult then array['oral', 'signed_form'] else array['button'] end)
     or p_text_version is null
     or not exists (select 1 from public.consent_text_versions v where v.kind = v_kind and v.text_version = p_text_version) then
    raise exception 'consent_missing' using errcode = 'P0001';
  end if;
  -- limits (security review L10, team-lead decision 20 Dec 2026): at most 50 people without a login per family, and 20 added per hour by one
  -- account; the cap first, then the counter, after every other check, so a refused call uses nothing. The group row is locked so the cap holds.
  perform 1 from public.groups g where g.id = v_group for update;
  if (select count(*) from public.profiles p where p.group_id = v_group and p.account_id is null) >= 50 then
    raise exception 'too_many_profiles' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('create_profile:' || p_actor::text, 'UTF8')), 20, 3600, p_now) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.profiles (group_id, account_id, managed_by, full_name, date_of_birth, relationship, approved_at, approved_by)
  values (v_group, null, p_actor, v_name, p_date_of_birth, p_relationship,
          case when not v_adult and v_role = 'owner' then p_now end,
          case when not v_adult and v_role = 'owner' then p_actor end)
  returning id into v_id;
  insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  values (p_actor, v_id, v_kind, case when v_adult then 'caregiver_on_behalf' else 'parent' end, p_text_version, p_method, p_now);
  return v_id;
end
$$;
revoke all on function public.create_managed_profile(uuid, uuid, text, date, text, text, text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.create_managed_profile(uuid, uuid, text, date, text, text, text, boolean, timestamptz) to service_role;

-- 'active' or 'waiting_for_approval': what the create-profile answer says about a profile the caller just made. Read only.
create function public.managed_profile_status(p_profile uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when p.approved_at is null and exists (select 1 from public.consent_records c where c.subject_profile_id = p.id and c.kind = 'parental')
              then 'waiting_for_approval' else 'active' end
    from public.profiles p where p.id = p_profile
$$;
revoke all on function public.managed_profile_status(uuid) from public, anon, authenticated;
grant execute on function public.managed_profile_status(uuid) to service_role;

-- The checks approve and decline share: the profile is in the actor's group (not_found), the actor is the owner (forbidden), the profile is a child
-- (invalid_target: a profile without an account that has a parental consent record). Returns the profile's approval time.
create function app.child_for_owner(p_actor uuid, p_profile uuid)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group uuid := app.group_of(p_actor);
  v_p     public.profiles%rowtype;
begin
  if v_group is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into v_p from public.profiles p where p.id = p_profile and p.group_id = v_group;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.memberships m where m.account_id = p_actor and m.group_id = v_group and m.role = 'owner') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if v_p.account_id is not null or not exists (select 1 from public.consent_records c where c.subject_profile_id = v_p.id and c.kind = 'parental') then
    raise exception 'invalid_target' using errcode = 'P0001';
  end if;
  return v_p.approved_at;
end
$$;
revoke all on function app.child_for_owner(uuid, uuid) from public, anon, authenticated;

-- The owner approves a child (STORY-092 AC7, AC8). Approving an approved child again changes nothing.
create function public.approve_child_profile(p_actor uuid, p_profile_id uuid, p_now timestamptz default now())
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if app.child_for_owner(p_actor, p_profile_id) is null then
    update public.profiles set approved_at = p_now, approved_by = p_actor where id = p_profile_id;
  end if;
end
$$;
revoke all on function public.approve_child_profile(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.approve_child_profile(uuid, uuid, timestamptz) to service_role;

-- The owner declines a waiting child (STORY-092 AC9, S3-Q1): the profile and its consent record are deleted and nothing else is written, nothing kept.
-- The consent record goes first: its subject key is `on delete set null` and would leave a parental record with a blank subject.
create function public.decline_child_profile(p_actor uuid, p_profile_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if app.child_for_owner(p_actor, p_profile_id) is not null then raise exception 'invalid_target' using errcode = 'P0001'; end if;
  delete from public.consent_records where subject_profile_id = p_profile_id;
  delete from public.profiles where id = p_profile_id;
end
$$;
revoke all on function public.decline_child_profile(uuid, uuid) from public, anon, authenticated;
grant execute on function public.decline_child_profile(uuid, uuid) to service_role;
