-- STORY-110 (PR-Q1 A), OD-032: a join or a handover is accepted only with the CURRENT privacy and family-visibility texts (the newest published_at of its
-- kind that is not after now). Before this any published version was accepted, so a person could join on an old text and be asked again at once.
-- redeem_invite as in 20261221080300, with that check changed. Forward-only.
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

  -- published is consent_missing when it is not; published but replaced by a newer text is consent_outdated: the app must be updated, asking again would not help
  if p_method is null or p_method not in ('button', 'oral', 'signed_form')
     or not exists (select 1 from public.consent_text_versions v where v.kind = 'privacy_notice' and v.text_version = p_privacy_text_version and v.published_at <= now())
     or not exists (select 1 from public.consent_text_versions v where v.kind = 'family_visibility' and v.text_version = p_family_text_version and v.published_at <= now()) then
    raise exception 'consent_missing' using errcode = 'P0001';
  end if;
  if p_privacy_text_version is distinct from (select t.text_version from public.consent_text_versions t where t.kind = 'privacy_notice' and t.published_at <= now() order by t.published_at desc, t.text_version desc limit 1)
     or p_family_text_version is distinct from (select t.text_version from public.consent_text_versions t where t.kind = 'family_visibility' and t.published_at <= now() order by t.published_at desc, t.text_version desc limit 1) then
    raise exception 'consent_outdated' using errcode = 'P0001';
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
