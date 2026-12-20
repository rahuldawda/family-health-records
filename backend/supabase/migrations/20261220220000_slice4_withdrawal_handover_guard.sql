-- Slice 4, PR S4-4, security review H2: a withdrawn managed profile cannot be handed over, so the withdrawal cannot be reversed through an invite
-- after the 7-day undo window, and S4-10 (which picks profiles to delete by their withdrawn consent, not by `account_id is null`: see the ADR addendum)
-- cannot be made to skip it. Forward-only.

-- False only for a profile whose managed consent has been withdrawn: it has a managed_adult or parental record and none of them is live. A profile with no
-- managed record at all (the bootstrap founder's pre-made profile, STORY-086 AC8) and a child still waiting for approval (its parental record is live; the
-- under_18 check answers it) are not blocked. Differs from the review's wording ("same expression as managed_profile_visible"), which would also block
-- those two and break STORY-086 AC8 and the STORY-065 order of errors. Nobody can execute it (the definer functions below run as the owner).
create function app.managed_consent_live(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.consent_records c where c.subject_profile_id = p_profile and c.kind in ('managed_adult', 'parental'))
      or exists (select 1 from public.consent_records c
                  where c.subject_profile_id = p_profile and c.kind in ('managed_adult', 'parental') and c.withdrawn_at is null)
$$;
revoke all on function app.managed_consent_live(uuid) from public, anon, authenticated;

-- create_invite and redeem_invite: exactly as in 20261220140000, plus the live-consent check in the claim branch of each
-- (create_invite: handover_invalid; redeem_invite: invite_unusable, after the profile lookup and before the under_18 check).
create or replace function public.create_invite(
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
  v_group   uuid := app.group_of(p_actor);
  v_role    text;
  v_claimed public.profiles%rowtype;
  v_id      uuid;
begin
  if v_group is null or v_group is distinct from p_group_id then raise exception 'not_found' using errcode = 'P0001'; end if;
  select m.role into v_role from public.memberships m where m.account_id = p_actor and m.group_id = v_group for update;
  if v_role is distinct from 'owner' then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_role is null or p_role not in ('caregiver', 'member', 'viewer') then raise exception 'invalid_role' using errcode = 'P0001'; end if;
  if p_adult_confirmed is distinct from true then raise exception 'adult_not_confirmed' using errcode = 'P0001'; end if;
  if p_claim_profile_id is not null then
    select * into v_claimed from public.profiles p where p.id = p_claim_profile_id and p.group_id = v_group and p.account_id is null;
    if not found or not app.managed_consent_live(v_claimed.id) then raise exception 'handover_invalid' using errcode = 'P0001'; end if;
    if v_claimed.date_of_birth is not null and not app.is_adult(v_claimed.date_of_birth, (p_now at time zone 'Asia/Kolkata')::date) then
      raise exception 'under_18' using errcode = 'P0001';
    end if;
  end if;
  if (select count(*) from public.invites i where i.group_id = v_group and i.used_at is null and i.expires_at > p_now) >= 20 then
    raise exception 'too_many_open_invites' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('create_invite:' || p_actor::text, 'UTF8')), 20, 3600, p_now) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.invites (group_id, token_hash, role, claim_profile_id, created_by, created_at, expires_at, adult_confirmed_at)
  values (v_group, p_token_hash, p_role, p_claim_profile_id, p_actor, p_now, p_now + interval '7 days', p_now)
  returning id into v_id;
  insert into public.activity_log (group_id, actor_account_id, action, invite_id, at)
  values (v_group, p_actor, 'invite', v_id, p_now);
  return v_id;
end
$$;
revoke all on function public.create_invite(uuid, uuid, bytea, text, boolean, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.create_invite(uuid, uuid, bytea, text, boolean, uuid, timestamptz) to service_role;

-- ---------- redeem_invite: as in 20261220100000, plus under_18 for a claimed profile (after handover_invalid, creating nothing) and the handover entry
create or replace function public.redeem_invite(
  p_token_hash           bytea,
  p_account_id           uuid,
  p_privacy_text_version text,
  p_family_text_version  text,
  p_method               text,
  p_now                  timestamptz default now()
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_invite  public.invites%rowtype;
  v_claim   public.invite_claims%rowtype;
  v_email   text;
  v_name    text;
  v_profile uuid;
  v_dob     date;
begin
  select * into v_invite from public.invites where token_hash = p_token_hash for update;
  if not found then raise exception 'invite_unusable' using errcode = 'P0001'; end if;
  if v_invite.used_at is not null then raise exception 'invite_used' using errcode = 'P0001'; end if;
  if v_invite.expires_at <= p_now then raise exception 'invite_expired' using errcode = 'P0001'; end if;

  if exists (select 1 from public.memberships m where m.account_id = p_account_id) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = p_account_id;
  select * into v_claim from public.invite_claims c
   where c.email = v_email and c.invite_id = v_invite.id and c.expires_at > p_now;
  if not found then raise exception 'claim_expired' using errcode = 'P0001'; end if;

  if v_claim.google_sub is null or not exists (
       select 1 from auth.identities i
        where i.user_id = p_account_id and i.provider = 'google' and i.provider_id = v_claim.google_sub) then
    raise exception 'claim_mismatch' using errcode = 'P0001';
  end if;

  if p_method is null or p_method not in ('button', 'oral', 'signed_form')
     or not exists (select 1 from public.consent_text_versions v where v.kind = 'privacy_notice' and v.text_version = p_privacy_text_version)
     or not exists (select 1 from public.consent_text_versions v where v.kind = 'family_visibility' and v.text_version = p_family_text_version) then
    raise exception 'consent_missing' using errcode = 'P0001';
  end if;

  if v_invite.role = 'owner' and exists (
       select 1 from public.memberships m where m.group_id = v_invite.group_id and m.role = 'owner') then
    raise exception 'owner_exists' using errcode = 'P0001';
  end if;

  v_name := coalesce(nullif(btrim(v_claim.display_name), ''), split_part(v_email, '@', 1));

  if v_invite.claim_profile_id is not null then
    select p.id, p.date_of_birth into v_profile, v_dob from public.profiles p
     where p.id = v_invite.claim_profile_id and p.group_id = v_invite.group_id and p.account_id is null
     for update;
    if not found then raise exception 'handover_invalid' using errcode = 'P0001'; end if;
    -- H2: a profile whose managed consent is withdrawn cannot be handed over, even by an invite made earlier; the answer is the one for an unknown token (STORY-101 AC8)
    if not app.managed_consent_live(v_profile) then raise exception 'invite_unusable' using errcode = 'P0001'; end if;
    -- the profile may have been edited since the invite was made: a child is never handed a login (STORY-065 AC9)
    if v_dob is not null and not app.is_adult(v_dob, (p_now at time zone 'Asia/Kolkata')::date) then
      raise exception 'under_18' using errcode = 'P0001';
    end if;
  end if;

  insert into public.accounts (id, display_name) values (p_account_id, v_name) on conflict (id) do nothing;
  if v_profile is null then
    insert into public.profiles (group_id, account_id, full_name) values (v_invite.group_id, p_account_id, v_name) returning id into v_profile;
  else
    update public.profiles set account_id = p_account_id where id = v_profile;
  end if;
  insert into public.memberships (account_id, group_id, role, own_profile_id)
  values (p_account_id, v_invite.group_id, v_invite.role, v_profile);
  insert into public.consent_records (account_id, kind, capacity, text_version, method, granted_at) values
    (p_account_id, 'privacy_notice', 'self', p_privacy_text_version, p_method, p_now),
    (p_account_id, 'family_visibility', 'self', p_family_text_version, p_method, p_now);
  update public.invites set used_at = p_now, used_by = p_account_id where id = v_invite.id;
  delete from public.invite_claims where email = v_claim.email;
  insert into public.activity_log (group_id, actor_account_id, action, invite_id, at)
  values (v_invite.group_id, p_account_id, 'join', v_invite.id, p_now);
  if v_invite.claim_profile_id is not null then
    insert into public.activity_log (group_id, actor_account_id, action, profile_id, invite_id, at)
    values (v_invite.group_id, p_account_id, 'handover', v_profile, v_invite.id, p_now);
  end if;
  return v_invite.group_id;
end
$$;
revoke all on function public.redeem_invite(bytea, uuid, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.redeem_invite(bytea, uuid, text, text, text, timestamptz) to service_role;
