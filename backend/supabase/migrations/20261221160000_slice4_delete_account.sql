-- Slice 4, PR S4-10: "delete my account" (STORY-088 AC1-12), the purge of a withdrawn managed profile (STORY-101 AC12-13) and the source-deleted rule of STORY-083 AC7.
-- Forward-only. Contract: docs/testing/s4/S4-10.md. Every function is SECURITY DEFINER with an empty search_path. Errors are P0001 with a fixed word; the only DETAIL is a count.
-- Nothing here puts a name, an email or an id into an error or a log. The files in storage are deleted by the Edge Function BEFORE it calls the purge functions.

-- ---------- decision Q1: consent a caregiver recorded for someone else stays when the caregiver is deleted, without the caregiver's id.
-- account_id becomes nullable. purge_account deletes the account's OWN records (no subject person) by hand and nulls the rest BEFORE it deletes the account, so the cascade of the key
-- (which the under-18 refusal and the orphan clean-up still rely on) finds nothing left to take.
alter table public.consent_records alter column account_id drop not null;

-- ---------- the request. No privilege for any client; the functions below are the only way in. The row outlives the account (AC9): purge_account sets account_id to null when it completes the request,
-- and the key (on delete set null) does the same for a cancelled one when its account is deleted. The key also lets the test harness's `truncate ... accounts cascade` clear the table between tests.
-- The row keeps requested_at, due_by, completed_at, cancelled_at and channel, and nothing that could name the person (decision Q4).
create table public.deletion_requests (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid references public.accounts (id) on delete set null,
  requested_at timestamptz not null default now(),
  due_by       timestamptz not null,
  completed_at timestamptz,
  cancelled_at timestamptz,
  channel      text not null check (channel in ('app', 'web'))
);
create unique index deletion_requests_one_open_key on public.deletion_requests (account_id) where completed_at is null and cancelled_at is null and account_id is not null;
create index deletion_requests_due_idx on public.deletion_requests (requested_at) where completed_at is null and cancelled_at is null;
alter table public.deletion_requests enable row level security;
alter table public.deletion_requests force row level security;
revoke all on table public.deletion_requests from public, anon, authenticated, service_role;

-- ---------- who is a withdrawn managed profile: no account, at least one managed consent record (managed_adult or parental), none of them live. withdrawn_at is the latest withdrawal.
create function app.profile_withdrawn_at(p_profile uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case when p.account_id is null
              and exists (select 1 from public.consent_records c where c.subject_profile_id = p.id and c.kind in ('managed_adult', 'parental'))
              and not exists (select 1 from public.consent_records c where c.subject_profile_id = p.id and c.kind in ('managed_adult', 'parental') and c.withdrawn_at is null)
         then (select max(c.withdrawn_at) from public.consent_records c where c.subject_profile_id = p.id and c.kind in ('managed_adult', 'parental')) end
    from public.profiles p where p.id = p_profile
$$;
revoke all on function app.profile_withdrawn_at(uuid) from public, anon, authenticated;

-- a family with no account and no person left goes, with its invites
create function app.drop_family_if_empty(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_group is not null
     and not exists (select 1 from public.memberships m where m.group_id = p_group)
     and not exists (select 1 from public.profiles p where p.group_id = p_group) then
    delete from public.invites where group_id = p_group;
    delete from public.groups where id = p_group;
  end if;
end
$$;
revoke all on function app.drop_family_if_empty(uuid) from public, anon, authenticated;

-- ---------- the request (authenticated, no account parameter: only the caller's own account can be asked for).
-- One call withdraws both live consents and opens one request. Idempotent: an open request is answered again, with the same dates. A bad channel is bad_request.
-- An owner who is not alone in the family is refused: owner_must_transfer. A sole owner who still looks after people with a live consent is refused: managed_profiles_remain, DETAIL = how many people
-- (decision Q3). Both checks run before anything changes.
create function public.request_account_deletion(p_channel text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_req   public.deletion_requests%rowtype;
  v_group uuid;
  v_n     integer;
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_channel is null or p_channel not in ('app', 'web') then raise exception 'bad_request' using errcode = 'P0001'; end if;
  select * into v_req from public.deletion_requests r where r.account_id = v_uid and r.completed_at is null and r.cancelled_at is null;
  if not found then
    select m.group_id into v_group from public.memberships m where m.account_id = v_uid and m.role = 'owner';
    if v_group is not null then
      if exists (select 1 from public.memberships m where m.group_id = v_group and m.account_id <> v_uid) then raise exception 'owner_must_transfer' using errcode = 'P0001'; end if;
      select count(*)::int into v_n from public.profiles p
       where p.group_id = v_group and p.account_id is null
         and exists (select 1 from public.consent_records c where c.subject_profile_id = p.id and c.kind in ('managed_adult', 'parental') and c.withdrawn_at is null);
      if v_n > 0 then raise exception 'managed_profiles_remain' using errcode = 'P0001', detail = v_n::text; end if;
    end if;
    update public.consent_records set withdrawn_at = now()
     where account_id = v_uid and kind in ('privacy_notice', 'family_visibility') and withdrawn_at is null;
    insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (v_uid, now(), now() + interval '30 days', p_channel) returning * into v_req;
  end if;
  -- signed out on every device: the sessions and their refresh tokens go (writing auth.* from this function is the assumption of the under-18 refusal too; UNVERIFIED on hosted, fallback: the Auth Admin API)
  delete from auth.refresh_tokens where user_id::text = v_uid::text;
  delete from auth.sessions where user_id = v_uid;                   -- the access token in hand stops working with its session (security review L-62-3)
  return jsonb_build_object('requested_at', v_req.requested_at, 'cancel_until', v_req.requested_at + interval '7 days',
                            'delete_by', v_req.requested_at + interval '23 days', 'backups_gone_by', v_req.requested_at + interval '30 days');
end
$$;
revoke all on function public.request_account_deletion(text) from public, anon;
grant execute on function public.request_account_deletion(text) to authenticated;

-- 'none', 'cancellable' (before day 7) or 'locked' (from day 7), with the dates the sign-in screen shows (from the server).
create function public.my_deletion_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_req public.deletion_requests%rowtype;
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v_req from public.deletion_requests r where r.account_id = v_uid and r.completed_at is null and r.cancelled_at is null;
  if not found then return jsonb_build_object('state', 'none'); end if;
  return jsonb_build_object('state', case when now() < v_req.requested_at + interval '7 days' then 'cancellable' else 'locked' end,
                            'requested_at', v_req.requested_at, 'cancel_until', v_req.requested_at + interval '7 days',
                            'delete_by', v_req.requested_at + interval '23 days', 'backups_gone_by', v_req.requested_at + interval '30 days');
end
$$;
revoke all on function public.my_deletion_status() from public, anon;
grant execute on function public.my_deletion_status() to authenticated;

-- "Keep my account": true when an open request younger than 7 days was cancelled; false when there is none; P0001 cancel_window_closed from day 7.
-- The consent that the request withdrew is NOT restored: consent_records stays append-only, and the person goes through the consent screens again.
create function public.cancel_my_deletion()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_req public.deletion_requests%rowtype;
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v_req from public.deletion_requests r where r.account_id = v_uid and r.completed_at is null and r.cancelled_at is null for update;
  if not found then return false; end if;
  if now() >= v_req.requested_at + interval '7 days' then raise exception 'cancel_window_closed' using errcode = 'P0001'; end if;
  update public.deletion_requests set cancelled_at = now() where id = v_req.id;
  return true;
end
$$;
revoke all on function public.cancel_my_deletion() from public, anon;
grant execute on function public.cancel_my_deletion() to authenticated;

-- ---------- the job (service_role only)
create function public.list_account_deletions_due(p_now timestamptz default now())
returns table (account_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select r.account_id from public.deletion_requests r
   where r.account_id is not null and r.completed_at is null and r.cancelled_at is null and r.requested_at + interval '7 days' <= p_now
   order by r.requested_at, r.id limit 200
$$;
revoke all on function public.list_account_deletions_due(timestamptz) from public, anon, authenticated;
grant execute on function public.list_account_deletions_due(timestamptz) to service_role;

-- every file the account's OWN profile holds, Trash included (what the account uploaded for other people stays)
create function public.list_objects_for_account(p_account uuid)
returns table (storage_provider text, object_key uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select d.storage_provider, d.object_key from public.documents d join public.profiles p on p.id = d.profile_id where p.account_id = p_account order by d.object_key
$$;
revoke all on function public.list_objects_for_account(uuid) from public, anon, authenticated;
grant execute on function public.list_objects_for_account(uuid) to service_role;

-- One transaction: the own profile's values, documents (pages with them) and the profile; the account's own consent records (those recorded for other people stay, with no account); the Auth audit
-- rows; the auth user, which takes the account and the membership with it; the request is closed (completed_at, account_id null). What the account uploaded or confirmed for others stays with a null
-- uploader or verifier; the activity log keeps every column but the actor (its key sets it to null). False, and nothing changed, when there is no open request that is 7 days old.
create function public.purge_account(p_account uuid, p_now timestamptz default now())
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_req     public.deletion_requests%rowtype;
  v_profile uuid;
  v_group   uuid;
  v_email   text;
begin
  select * into v_req from public.deletion_requests r
   where r.account_id = p_account and r.completed_at is null and r.cancelled_at is null and r.requested_at + interval '7 days' <= p_now for update;
  if not found then return false; end if;
  select p.id, p.group_id into v_profile, v_group from public.profiles p where p.account_id = p_account;
  if v_group is null then select m.group_id into v_group from public.memberships m where m.account_id = p_account; end if;
  if v_profile is not null then
    delete from public.lab_values where profile_id = v_profile;
    delete from public.documents where profile_id = v_profile;       -- pages go with them
  end if;
  delete from public.consent_records where account_id = p_account and subject_profile_id is null;
  update public.consent_records set account_id = null where account_id = p_account;
  select lower(u.email) into v_email from auth.users u where u.id = p_account;
  if v_email is not null then delete from public.invite_claims where email = v_email; end if;
  if v_profile is not null then delete from public.profiles where id = v_profile; end if;
  update public.activity_log set target_account_id = null where target_account_id = p_account;   -- the log keeps the entry, not the person (security review M-62-1)
  delete from auth.audit_log_entries where payload->>'actor_id' = p_account::text or payload->'traits'->>'user_id' = p_account::text;
  delete from auth.users where id = p_account;                       -- sessions, identities, the account and the membership cascade
  update public.deletion_requests set completed_at = p_now, account_id = null where id = v_req.id;
  perform app.drop_family_if_empty(v_group);
  return true;
end
$$;
revoke all on function public.purge_account(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.purge_account(uuid, timestamptz) to service_role;

-- ---------- STORY-101 AC12-13: a managed adult's or a child's profile whose consent was withdrawn and not undone, from day 7 of the withdrawal
create function public.list_profile_deletions_due(p_now timestamptz default now())
returns table (profile_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p where app.profile_withdrawn_at(p.id) + interval '7 days' <= p_now order by app.profile_withdrawn_at(p.id), p.id limit 200
$$;
revoke all on function public.list_profile_deletions_due(timestamptz) from public, anon, authenticated;
grant execute on function public.list_profile_deletions_due(timestamptz) to service_role;

create function public.list_objects_for_profile(p_profile uuid)
returns table (storage_provider text, object_key uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select d.storage_provider, d.object_key from public.documents d where d.profile_id = p_profile order by d.object_key
$$;
revoke all on function public.list_objects_for_profile(uuid) from public, anon, authenticated;
grant execute on function public.list_objects_for_profile(uuid) to service_role;

-- Deletes the profile, its documents (pages with them), every value, the open invites bound to it, every consent record about it, and every activity entry whose subject it is (the withdrawal and undo
-- entries included, AC13). False and nothing changed for a profile that is not withdrawn, not yet 7 days, has an account, or does not exist.
create function public.purge_profile(p_profile uuid, p_now timestamptz default now())
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_at    timestamptz;
  v_group uuid;
begin
  -- the profile row is locked FIRST, then the withdrawal is read: an undo (which locks the same row) either finishes before this look or waits for it (security review L-62-2)
  select p.group_id into v_group from public.profiles p where p.id = p_profile for update;
  if not found then return false; end if;
  v_at := app.profile_withdrawn_at(p_profile);
  if v_at is null or v_at + interval '7 days' > p_now then return false; end if;
  delete from public.lab_values where profile_id = p_profile;
  delete from public.documents where profile_id = p_profile;
  delete from public.invites where claim_profile_id = p_profile and used_at is null;
  delete from public.activity_log where profile_id = p_profile;
  delete from public.consent_records where subject_profile_id = p_profile;
  delete from public.profiles where id = p_profile;
  perform app.drop_family_if_empty(v_group);
  return true;
end
$$;
revoke all on function public.purge_profile(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.purge_profile(uuid, timestamptz) to service_role;

-- the job's health check (AC5): subjects, accounts and profiles, that should have been deleted by day 23 and were not
create function public.deletions_overdue(p_now timestamptz default now())
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select ((select count(*) from public.deletion_requests r where r.account_id is not null and r.completed_at is null and r.cancelled_at is null and r.requested_at + interval '23 days' < p_now)
        + (select count(*) from public.profiles p where app.profile_withdrawn_at(p.id) + interval '23 days' < p_now))::int
$$;
revoke all on function public.deletions_overdue(timestamptz) from public, anon, authenticated;
grant execute on function public.deletions_overdue(timestamptz) to service_role;

-- ---------- a person who has asked to delete the account sees no family data, their own membership row included (AC12). Cancelling brings the row back (the consent is not restored).
create function app.my_deletion_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.deletion_requests r where r.account_id = (select auth.uid()) and r.completed_at is null and r.cancelled_at is null)
$$;
revoke all on function app.my_deletion_open() from public, anon;
grant execute on function app.my_deletion_open() to authenticated;

drop policy memberships_select_own_or_group on public.memberships;
create policy memberships_select_own_or_group on public.memberships
  for select to authenticated
  using ((account_id = (select auth.uid()) and (select app.my_age_gate_open()) and not (select app.my_deletion_open()))
         or (group_id = (select app.my_group_id()) and app.subject_has_consent(account_id)));

-- ---------- the consent screens again (STORY-088 AC12). "Keep my account" cancels the request but does not give consent back (consent_records is append-only), and the family stays hidden until the
-- person agrees again. This writes the NEW records the screens produce, for the caller only (no account parameter), the way redeem_invite writes them (capacity self, method button).
-- True when it wrote at least one record; false, and nothing written, when both consents are already live. Refused, with nothing written: not a member of a family (42501 not_allowed); an open
-- deletion request (P0001 deletion_open); a text version that is not the current one of its kind, unknown, swapped, null or empty (P0001 consent_missing). Current = the newest published_at of its kind that is already published (not in the future).
create function public.record_my_consent_again(p_privacy_text_version text, p_family_text_version text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_wrote   boolean := false;
  v_kind    text;
  v_version text;
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  -- the caller's membership row is locked first: two calls at once queue here, so the second sees the first's records and writes nothing (security review: no duplicate live records)
  perform 1 from public.memberships m where m.account_id = v_uid for update;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.deletion_requests r where r.account_id = v_uid and r.completed_at is null and r.cancelled_at is null) then raise exception 'deletion_open' using errcode = 'P0001'; end if;
  for v_kind, v_version in select * from (values ('privacy_notice', p_privacy_text_version), ('family_visibility', p_family_text_version)) k (kind, version) loop
    if v_version is null or v_version is distinct from (select t.text_version from public.consent_text_versions t where t.kind = v_kind and t.published_at <= now() order by t.published_at desc, t.text_version desc limit 1) then
      raise exception 'consent_missing' using errcode = 'P0001';
    end if;
  end loop;
  for v_kind, v_version in select * from (values ('privacy_notice', p_privacy_text_version), ('family_visibility', p_family_text_version)) k (kind, version) loop
    if not exists (select 1 from public.consent_records c where c.account_id = v_uid and c.kind = v_kind and c.subject_profile_id is null and c.withdrawn_at is null) then
      insert into public.consent_records (account_id, kind, capacity, text_version, method) values (v_uid, v_kind, 'self', v_version, 'button');
      v_wrote := true;
    end if;
  end loop;
  return v_wrote;
end
$$;
revoke all on function public.record_my_consent_again(text, text) from public, anon;
grant execute on function public.record_my_consent_again(text, text) to authenticated;
