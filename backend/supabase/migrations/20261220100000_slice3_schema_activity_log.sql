-- Slice 3, PR 1: profile data minimisation (STORY-056), the activity log (STORY-070) and the `join` entry (STORY-067 AC12).
-- Forward-only; the slice 2 migrations are not edited. Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.1 and 3.2, ADR-003 addendum
-- (docs/adr/ADR-003-addendum-slice3.md).
-- Trigger functions live in schema `app` (not exposed to anon: STORY-086 fails if anything in `public` but ping() is executable by anon) and
-- have EXECUTE revoked from everyone: Postgres checks EXECUTE on a trigger function when the trigger is created, not when it fires.
-- No health value, name or date of birth is ever written to an error message or to the activity log.

-- ---------- profiles: drop `sex`, add relationship and the child-approval columns (no defaults: the bootstrap profile holds name and family only)
alter table public.profiles drop column sex;
alter table public.profiles
  add column relationship text,
  add column approved_at  timestamptz,
  add column approved_by  uuid references public.accounts (id) on delete set null;
alter table public.profiles
  add constraint profiles_relationship_check
  check (relationship in ('parent', 'spouse_or_partner', 'child', 'sibling', 'grandparent', 'other'));
-- approved_by is a foreign key with on delete set null: it needs an index or deleting an account scans profiles
create index profiles_approved_by_idx on public.profiles (approved_by) where approved_by is not null;

-- Two rules a CHECK cannot express: "today" in India moves, and "an insert that carries an account" is about the statement, not the row
-- (a handover later gives an existing managed profile an account, and it keeps its relationship).
create function app.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and new.account_id is not null and new.relationship is not null then
    raise exception 'relationship_not_allowed' using errcode = '23514';
  end if;
  -- today in India (UTC+05:30, no daylight saving): a date of birth later than that is in the future (S3-Q2)
  if new.date_of_birth is not null and new.date_of_birth > (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'date_of_birth_in_future' using errcode = '23514';
  end if;
  return new;
end
$$;
revoke all on function app.profiles_guard() from public, anon, authenticated;
create trigger profiles_guard before insert or update on public.profiles
  for each row execute function app.profiles_guard();

-- ---------- memberships: an account is the own profile of at most one membership (replaces the plain index)
drop index public.memberships_own_profile_id_idx;
create unique index memberships_own_profile_id_key on public.memberships (own_profile_id) where own_profile_id is not null;

-- ---------- accounts: the age gate marker (STORY-100). Set only by save_about_you (PR 3); no client privilege, no default.
-- Until PR 3 nothing reads it, so it changes no behaviour here. Clients can read their own row (accounts_select_own), which is how the app learns FS-1 is due.
alter table public.accounts add column age_confirmed_at timestamptz;

-- ---------- activity_log: who did what, as ids and an action word only (STORY-070 AC8). No free-text column exists on purpose.
create table public.activity_log (
  id                uuid primary key default gen_random_uuid(),
  group_id          uuid not null references public.groups (id) on delete cascade,
  actor_account_id  uuid references public.accounts (id) on delete set null,
  action            text not null check (action in ('upload', 'view', 'edit', 'confirm', 'delete', 'restore', 'purge', 'invite', 'join', 'leave', 'remove', 'role_change', 'handover')),
  at                timestamptz not null default now(),
  target_account_id uuid,
  profile_id        uuid,
  invite_id         uuid,
  document_id       uuid,
  old_role          text check (old_role in ('owner', 'caregiver', 'member', 'viewer')),
  new_role          text check (new_role in ('owner', 'caregiver', 'member', 'viewer'))
);
-- the family's log, newest first (the activity screen) and the retention job's range scan; the actor index serves the on-delete-set-null check
create index activity_log_group_at_idx on public.activity_log (group_id, at desc);
create index activity_log_at_idx on public.activity_log (at);
create index activity_log_actor_idx on public.activity_log (actor_account_id) where actor_account_id is not null;

alter table public.activity_log enable row level security;
alter table public.activity_log force row level security;
-- Supabase's default privileges hand a new table to service_role in full (update, delete, truncate, references, trigger): take them all back, then
-- give only what is needed (security review L3). Entries are written by service-role functions and never changed; the retention function is
-- SECURITY DEFINER (it runs as the table owner), so it needs no DELETE grant.
revoke all on table public.activity_log from public, anon, authenticated, service_role;
grant select, insert on table public.activity_log to service_role;
grant select on table public.activity_log to authenticated;

-- every role reads the whole log of its own family and nobody else's; app.my_group_id() is null without live consent
create policy activity_log_select_my_group on public.activity_log
  for select to authenticated
  using (group_id = (select app.my_group_id()));

-- ---------- retention: entries older than 12 months go (OD-021). Run daily by the Edge Function purge-activity-log.
create function public.purge_activity_log(p_now timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  -- a clock in the future would delete the whole log (security review L4); the daily job passes no p_now, so this only guards direct callers.
  -- Five minutes of slack cover clock skew between the function host and the database.
  if p_now is null or p_now > now() + interval '5 minutes' then raise exception 'invalid_now' using errcode = 'P0001'; end if;
  delete from public.activity_log where at < p_now - interval '12 months';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end
$$;
revoke all on function public.purge_activity_log(timestamptz) from public, anon, authenticated;
grant execute on function public.purge_activity_log(timestamptz) to service_role;

-- ---------- redeem_invite: the slice 2 function plus one `join` entry in the same transaction (STORY-067 AC12).
-- Only the last insert before the return is new; every check and its order are as in 20261219130100.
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
  -- STORY-067 AC12 / STORY-070 AC6: ids and the action word only; a failing insert fails the whole redeem
  insert into public.activity_log (group_id, actor_account_id, action, invite_id, at)
  values (v_invite.group_id, p_account_id, 'join', v_invite.id, p_now);
  return v_invite.group_id;
end
$$;
revoke all on function public.redeem_invite(bytea, uuid, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.redeem_invite(bytea, uuid, text, text, text, timestamptz) to service_role;
