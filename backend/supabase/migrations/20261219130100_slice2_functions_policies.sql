-- Slice 2: RLS helper functions and policies, the Before User Created hook, and the service-role-only functions the
-- invite Edge Functions call. Forward-only. Contract: docs/testing/SLICE2_ACCEPTANCE.md section 4 and 5.
-- Every SECURITY DEFINER function sets search_path to the empty string and names every object with its schema.
-- Error messages are fixed codes (P0001); nothing here ever puts a row's content into an error.

-- ---------- RLS helpers (ADR-003). They run as their owner, which bypasses RLS, so they can read memberships and
-- consent_records without recursion; callers only get the answer to one narrow question.

-- The caller's group, but only while both privacy_notice and family_visibility records are live (not withdrawn).
-- With no live consent this is null, and every policy that compares with it then matches nothing: consent is enforced by RLS.
create function app.my_group_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.group_id
    from public.memberships m
   where m.account_id = (select auth.uid())
     and exists (select 1 from public.consent_records c
                  where c.account_id = m.account_id and c.kind = 'privacy_notice' and c.withdrawn_at is null)
     and exists (select 1 from public.consent_records c
                  where c.account_id = m.account_id and c.kind = 'family_visibility' and c.withdrawn_at is null)
$$;

-- The caller's role in the group returned by app.my_group_id(); null when that is null.
create function app.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
    from public.memberships m
   where m.account_id = (select auth.uid())
     and m.group_id = (select app.my_group_id())
$$;

-- True when p_account_id is in the caller's group (and the caller has consented).
create function app.in_my_group(p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.memberships m
                  where m.account_id = p_account_id and m.group_id = (select app.my_group_id()))
$$;

-- True when the person a row is about has live consent, or has no login at all (a managed profile).
-- A person who withdrew consent disappears for the other members (STORY-091 AC5).
create function app.subject_has_consent(p_account_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_account_id is null
      or (exists (select 1 from public.consent_records c
                   where c.account_id = p_account_id and c.kind = 'privacy_notice' and c.withdrawn_at is null)
          and exists (select 1 from public.consent_records c
                       where c.account_id = p_account_id and c.kind = 'family_visibility' and c.withdrawn_at is null))
$$;

revoke all on function app.my_group_id(), app.my_role(), app.in_my_group(uuid), app.subject_has_consent(uuid) from public, anon;
grant execute on function app.my_group_id(), app.my_role(), app.in_my_group(uuid), app.subject_has_consent(uuid) to authenticated;

-- ---------- policies: reads only. No INSERT, UPDATE or DELETE policy exists, and no client has the privilege either.
create policy accounts_select_own on public.accounts
  for select to authenticated
  using (id = (select auth.uid()));

create policy groups_select_my_group on public.groups
  for select to authenticated
  using (id = (select app.my_group_id()));

create policy profiles_select_my_group on public.profiles
  for select to authenticated
  using (group_id = (select app.my_group_id()) and app.subject_has_consent(account_id));

create policy memberships_select_own_or_group on public.memberships
  for select to authenticated
  using (account_id = (select auth.uid())
         or (group_id = (select app.my_group_id()) and app.subject_has_consent(account_id)));

-- Own records always; the whole family's only for the owner (and only while the owner's own consent is live).
create policy consent_records_select_own on public.consent_records
  for select to authenticated
  using (account_id = (select auth.uid()));
create policy consent_records_select_owner on public.consent_records
  for select to authenticated
  using ((select app.my_role()) = 'owner' and app.in_my_group(account_id));

-- ---------- the invite-only gate (ADR-003, THREAT_MODEL S5)

-- The decision the hook makes: a claim for this email that has not expired, whose invite is unused and unexpired.
create function app.has_live_claim(p_email text, p_now timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.invite_claims c
      join public.invites i on i.id = c.invite_id
     where c.email = lower(p_email)
       and c.expires_at > p_now
       and i.used_at is null
       and i.expires_at > p_now)
$$;
revoke all on function app.has_live_claim(text, timestamptz) from public, anon, authenticated;

-- Before User Created hook. Allows a new user only when (1) the provider is google, (2) a live claim exists for the email, and
-- (3) the claim was made for this very Google subject (user_metadata.provider_id of the event; the subject Auth itself took from
-- the verified ID token). Anything else, including a null event, is refused with 403 invite_only; a missing http_code would make
-- Auth answer 500. The function never raises and never logs the event.
create function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email    text := lower(event #>> '{user,email}');
  v_provider text := event #>> '{user,app_metadata,provider}';
  v_sub      text := event #>> '{user,user_metadata,provider_id}';
begin
  if v_email is not null and v_email <> ''
     and v_provider = 'google'
     and v_sub is not null and v_sub <> ''
     and app.has_live_claim(v_email, now())
     and exists (select 1 from public.invite_claims c where c.email = v_email and c.google_sub = v_sub)
  then
    return '{}'::jsonb;
  end if;
  return '{"error":{"http_code":403,"message":"invite_only"}}'::jsonb;
exception when others then
  return '{"error":{"http_code":403,"message":"invite_only"}}'::jsonb;
end
$$;
revoke all on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;

-- ---------- redeem_invite: one transaction from a live claim to account, own profile, membership and consent records.
-- Service role only (the redeem-invite Edge Function). Checks run in the order the contract fixes, each raising P0001 with a code.
create function public.redeem_invite(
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
begin
  -- the row lock makes two simultaneous redeems of one invite queue up: the second sees used_at and gets invite_used
  select * into v_invite from public.invites where token_hash = p_token_hash for update;
  if not found then raise exception 'invite_unusable' using errcode = 'P0001'; end if;
  if v_invite.used_at is not null then raise exception 'invite_used' using errcode = 'P0001'; end if;
  if v_invite.expires_at <= p_now then raise exception 'invite_expired' using errcode = 'P0001'; end if;

  -- already in a family (one group per person): answered before the claim, so a member who opens a second invite is told so
  -- (the integration test STORY-067 AC9 makes no claim for the second invite; pgTAP still sees claim_expired for a non-member)
  if exists (select 1 from public.memberships m where m.account_id = p_account_id) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  -- the email is read from auth.users for the verified session's account; it is never passed in by a caller
  select lower(u.email) into v_email from auth.users u where u.id = p_account_id;
  select * into v_claim from public.invite_claims c
   where c.email = v_email and c.invite_id = v_invite.id and c.expires_at > p_now;
  if not found then raise exception 'claim_expired' using errcode = 'P0001'; end if;

  -- bound to the Google subject: auth.identities (written by Auth from the verified token), never user_metadata (users can edit that)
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
    -- handover: the invite claims a profile that already exists in this family and has no account yet
    select p.id into v_profile from public.profiles p
     where p.id = v_invite.claim_profile_id and p.group_id = v_invite.group_id and p.account_id is null
     for update;
    if not found then raise exception 'handover_invalid' using errcode = 'P0001'; end if;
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
  return v_invite.group_id;
end
$$;
revoke all on function public.redeem_invite(bytea, uuid, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.redeem_invite(bytea, uuid, text, text, text, timestamptz) to service_role;

-- ---------- withdraw_my_consent: the only client path that changes a consent record (sets withdrawn_at, nothing else)
create function public.withdraw_my_consent()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '42501'; end if;
  -- an owner with other members must hand the family over first (OD-010)
  if exists (select 1 from public.memberships m
              where m.account_id = v_uid and m.role = 'owner'
                and exists (select 1 from public.memberships o where o.group_id = m.group_id and o.account_id <> v_uid)) then
    raise exception 'owner_must_transfer' using errcode = 'P0001';
  end if;
  update public.consent_records
     set withdrawn_at = greatest(now(), granted_at)
   where account_id = v_uid and kind in ('privacy_notice', 'family_visibility') and withdrawn_at is null;
end
$$;
revoke all on function public.withdraw_my_consent() from public, anon;
grant execute on function public.withdraw_my_consent() to authenticated;

-- ---------- service-role-only helpers for the Edge Functions

-- invite-preview: the three public facts about a usable invite, or null. Unknown, used and expired are indistinguishable.
create function public.invite_preview(p_token_hash bytea, p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'family_name', g.name,
           'inviter_first_name', coalesce(split_part(btrim(a.display_name), ' ', 1), ''),
           'member_count', (select count(*)::int from public.memberships m where m.group_id = g.id))
    from public.invites i
    join public.groups g on g.id = i.group_id
    left join public.accounts a on a.id = i.created_by
   where i.token_hash = p_token_hash and i.used_at is null and i.expires_at > p_now
$$;
revoke all on function public.invite_preview(bytea, timestamptz) from public, anon, authenticated;
grant execute on function public.invite_preview(bytea, timestamptz) to service_role;

-- prepare-invite: checks the invite and writes (or replaces) the one claim for this verified identity, in one statement
-- sequence, so an invite used a moment ago cannot get a claim. Raises invite_unusable, invite_used or invite_expired.
create function public.prepare_invite_claim(
  p_token_hash   bytea,
  p_email        text,
  p_display_name text,
  p_google_sub   text,
  p_now          timestamptz default now()
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_invite public.invites%rowtype;
begin
  select * into v_invite from public.invites where token_hash = p_token_hash for share;
  if not found then raise exception 'invite_unusable' using errcode = 'P0001'; end if;
  if v_invite.used_at is not null then raise exception 'invite_used' using errcode = 'P0001'; end if;
  if v_invite.expires_at <= p_now then raise exception 'invite_expired' using errcode = 'P0001'; end if;
  if p_email is null or p_email = '' or p_google_sub is null or p_google_sub = '' then
    raise exception 'invite_unusable' using errcode = 'P0001';
  end if;
  delete from public.invite_claims where expires_at < p_now - interval '1 hour';
  insert into public.invite_claims (email, invite_id, expires_at, display_name, google_sub)
  values (lower(p_email), v_invite.id, p_now + interval '10 minutes', nullif(btrim(p_display_name), ''), p_google_sub)
  on conflict (email) do update
    set invite_id = excluded.invite_id, expires_at = excluded.expires_at,
        display_name = excluded.display_name, google_sub = excluded.google_sub, created_at = p_now;
end
$$;
revoke all on function public.prepare_invite_claim(bytea, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.prepare_invite_claim(bytea, text, text, text, timestamptz) to service_role;

-- rate limit: true when the caller is still within p_limit hits in the current fixed window. The key is an HMAC computed by
-- the caller; this table never sees a token, an address or a subject.
create function public.rate_limit_hit(p_key_hash bytea, p_limit integer, p_window_seconds integer default 3600, p_now timestamptz default now())
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from p_now) / p_window_seconds) * p_window_seconds);
  v_hits   integer;
begin
  insert into public.rate_limit_hits as r (key_hash, window_start, hits) values (p_key_hash, v_window, 1)
  on conflict (key_hash, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;
  if random() < 0.02 then
    delete from public.rate_limit_hits where window_start < p_now - interval '1 day';
  end if;
  return v_hits <= p_limit;
end
$$;
revoke all on function public.rate_limit_hit(bytea, integer, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(bytea, integer, integer, timestamptz) to service_role;

-- remove-orphan-auth-users: an orphan is an auth user with no accounts row, created more than 24 hours ago (ADR-003,
-- THREAT_MODEL S5). Removes the user (Auth's own tables cascade) and their claim, but only a claim made more than 24 hours ago (its age is expires_at minus the 10-minute life; created_at is not used because seeds do not set it), so a fresh join
-- by the same email is never cut off (security review L10). Returns how many users went.
create function public.remove_orphan_auth_users(p_now timestamptz default now())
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
  ), gone_users as (
    delete from auth.users u using orphans o where u.id = o.id returning 1
  )
  select count(*)::int into v_removed from gone_users;
  return v_removed;
end
$$;
revoke all on function public.remove_orphan_auth_users(timestamptz) from public, anon, authenticated;
grant execute on function public.remove_orphan_auth_users(timestamptz) to service_role;
