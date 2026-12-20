-- Slice 2: accounts, groups, profiles, memberships, invites, invite claims, consent records, rate limits.
-- Forward-only. Contract: docs/testing/SLICE2_ACCEPTANCE.md section 4, ADR-003, docs/security/THREAT_MODEL.md.
-- Every table has RLS enabled AND forced. Clients (anon, authenticated) get SELECT on five tables, filtered by policy,
-- and nothing else: every write is made by a service-role-only function (migration 20261219130100) or by an admin script.
-- Supabase's default privileges hand every new public table to anon and authenticated; each table below takes them back.

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated;

-- accounts: one row per login (id = auth.users.id). Email stays in auth.users. Created only by redeem_invite.
create table public.accounts (
  id                    uuid primary key references auth.users (id) on delete cascade,
  display_name          text not null check (char_length(display_name) between 1 and 200),
  created_at            timestamptz not null default now(),
  deletion_requested_at timestamptz,
  ui_mode               text not null default 'standard' check (ui_mode in ('standard', 'calm'))
);

-- groups: the family. created_by is null for a family made by the bootstrap script (no creator yet).
create table public.groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 200),
  created_by uuid references public.accounts (id) on delete set null,
  created_at timestamptz not null default now()
);
create index groups_created_by_idx on public.groups (created_by) where created_by is not null;

-- profiles: a person's health profile; it can exist without a login (REQ-022, REQ-024). Holds no created_at default on
-- purpose: the bootstrap profile must carry only the name and the family (compliance, STORY-086 AC8).
-- is_minor (generated from the date of birth) and the rest of the profile columns arrive with slice 3 (STORY-056).
create table public.profiles (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.groups (id) on delete cascade,
  account_id    uuid references public.accounts (id) on delete set null,
  full_name     text not null check (char_length(full_name) between 1 and 200),
  date_of_birth date,
  sex           text,
  managed_by    uuid references public.accounts (id) on delete set null
);
create index profiles_group_id_idx on public.profiles (group_id);
create unique index profiles_account_id_key on public.profiles (account_id) where account_id is not null;
create index profiles_managed_by_idx on public.profiles (managed_by) where managed_by is not null;

-- memberships: one group per person in the MVP (unique account_id; dropping it is the only change REQ-207 needs).
create table public.memberships (
  id             uuid primary key default gen_random_uuid(),
  account_id     uuid not null references public.accounts (id) on delete cascade,
  group_id       uuid not null references public.groups (id) on delete cascade,
  role           text not null check (role in ('owner', 'caregiver', 'member', 'viewer')),
  own_profile_id uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint memberships_account_id_key unique (account_id)
);
create index memberships_group_id_idx on public.memberships (group_id);
create index memberships_own_profile_id_idx on public.memberships (own_profile_id) where own_profile_id is not null;
create unique index memberships_one_owner_per_group on public.memberships (group_id) where role = 'owner';

-- invites: the raw token is never stored, only its SHA-256. Single use, 7 days (set by whoever creates the invite).
create table public.invites (
  id               uuid primary key default gen_random_uuid(),
  group_id         uuid not null references public.groups (id) on delete cascade,
  token_hash       bytea not null check (octet_length(token_hash) = 32),
  role             text not null check (role in ('owner', 'caregiver', 'member', 'viewer')),
  claim_profile_id uuid references public.profiles (id) on delete set null,
  created_by       uuid references public.accounts (id) on delete set null,
  created_at       timestamptz not null default now(),
  expires_at       timestamptz not null default (now() + interval '7 days'),
  used_at          timestamptz,
  used_by          uuid references public.accounts (id) on delete set null,
  constraint invites_token_hash_key unique (token_hash)
);
create index invites_group_id_idx on public.invites (group_id);
create index invites_claim_profile_id_idx on public.invites (claim_profile_id) where claim_profile_id is not null;
create index invites_created_by_idx on public.invites (created_by) where created_by is not null;
create index invites_used_by_idx on public.invites (used_by) where used_by is not null;

-- invite_claims: the 10-minute bridge between "this verified Google identity holds this invite" and the sign-in the
-- Before User Created hook is asked to allow. Bound to the Google subject (google_sub). One claim per email: a second
-- claim for the same email replaces the first. Emails are stored lower-case.
create table public.invite_claims (
  email        text primary key check (email = lower(email) and email <> ''),
  invite_id    uuid not null references public.invites (id) on delete cascade,
  expires_at   timestamptz not null,
  display_name text,
  google_sub   text,
  created_at   timestamptz not null default now()
);
create index invite_claims_invite_id_idx on public.invite_claims (invite_id);

-- consent_text_versions: the consent texts that have been published. text_version is <label>-<8 hex> (the SHA-256
-- prefix of docs/compliance/consent-texts/<version>.md). Filled by the release process, never by a client.
create table public.consent_text_versions (
  kind         text not null check (kind in ('privacy_notice', 'family_visibility', 'parental', 'managed_adult', 'disclaimer')),
  text_version text not null check (text_version ~ '^[a-z][a-z0-9_]*-[0-9a-f]{8}$'),
  published_at timestamptz not null default now(),
  primary key (kind, text_version)
);

-- consent_records: DPDP consent evidence (docs/compliance/CONSENT.md). Clients can read; nothing writes except
-- redeem_invite (insert) and withdraw_my_consent (sets withdrawn_at).
create table public.consent_records (
  id                   uuid primary key default gen_random_uuid(),
  account_id           uuid not null references public.accounts (id) on delete cascade,
  subject_profile_id   uuid references public.profiles (id) on delete set null,
  kind                 text not null check (kind in ('privacy_notice', 'family_visibility', 'parental', 'managed_adult', 'disclaimer')),
  capacity             text not null check (capacity in ('self', 'parent', 'caregiver_on_behalf')),
  text_version         text not null check (text_version ~ '^[a-z][a-z0-9_]*-[0-9a-f]{8}$'),
  method               text not null check (method in ('button', 'oral', 'signed_form')),
  evidence_document_id uuid,
  granted_at           timestamptz not null default now(),
  withdrawn_at         timestamptz,
  constraint consent_records_withdrawn_after_granted check (withdrawn_at is null or withdrawn_at >= granted_at)
);
create index consent_records_account_kind_idx on public.consent_records (account_id, kind);
create index consent_records_subject_profile_idx on public.consent_records (subject_profile_id) where subject_profile_id is not null;

-- rate_limit_hits: fixed-window counters for the pre-auth functions. The key is an HMAC of the caller, token or
-- Google subject, never the value itself, so nothing here identifies a person or matches an invite.
create table public.rate_limit_hits (
  key_hash     bytea not null,
  window_start timestamptz not null,
  hits         integer not null default 0,
  primary key (key_hash, window_start)
);
create index rate_limit_hits_window_idx on public.rate_limit_hits (window_start);

-- ---------- RLS: enabled and forced on every table; privileges taken back, then the few reads given
do $$
declare t text;
begin
  foreach t in array array['accounts', 'groups', 'profiles', 'memberships', 'invites', 'invite_claims',
                           'consent_text_versions', 'consent_records', 'rate_limit_hits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;

-- Clients may only read these five, and only the rows the policies below allow.
grant select on public.accounts, public.groups, public.profiles, public.memberships, public.consent_records to authenticated;
