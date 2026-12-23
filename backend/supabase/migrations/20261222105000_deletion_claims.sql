-- STORY-098 AC8, STORY-101 AC12, STORY-100 AC8: a restore must not bring back a withdrawn person's records or a refused under-18 profile (security design, 23 Dec 2026).
-- A CLAIM says "this deletion is decided". It is written and committed first, then the marker goes to the backups bucket, then the files go, then the rows. A claim is final:
-- the withdrawal cannot be undone and the age step cannot be answered again. Clients can neither set nor see one. It holds an id and a time, never a name or a date of birth.
-- Forward-only. Errors are P0001 with a fixed word.

create table app.deletion_claims (
  kind       text not null check (kind in ('profile', 'refused')),   -- 'profile': subject_id is a withdrawn managed profile; 'refused': an account refused as under 18
  subject_id uuid not null,
  claimed_at timestamptz not null default now(),
  primary key (kind, subject_id)
);
alter table app.deletion_claims enable row level security;
alter table app.deletion_claims force row level security;
revoke all on table app.deletion_claims from public, anon, authenticated, service_role;

-- the claim goes with its subject
create function app.drop_deletion_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from app.deletion_claims c where c.kind = tg_argv[0] and c.subject_id = old.id;
  return old;
end
$$;
revoke all on function app.drop_deletion_claim() from public, anon, authenticated, service_role;
create trigger profiles_drop_claim after delete on public.profiles for each row execute function app.drop_deletion_claim('profile');
create trigger accounts_drop_claim after delete on public.accounts for each row execute function app.drop_deletion_claim('refused');

-- no consent can be recorded for a claimed profile: this is what makes an undo (which writes a new record) impossible
create function app.consent_not_for_claimed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from app.deletion_claims c where c.kind = 'profile' and c.subject_id = new.subject_profile_id) then
    raise exception 'undo_expired' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.consent_not_for_claimed() from public, anon, authenticated, service_role;
create trigger consent_records_not_for_claimed before insert on public.consent_records for each row execute function app.consent_not_for_claimed();

-- and a refused account can never pass the age step
create function app.refused_stays_refused()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.age_confirmed_at is not null and exists (select 1 from app.deletion_claims c where c.kind = 'refused' and c.subject_id = new.id) then
    raise exception 'under_18' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function app.refused_stays_refused() from public, anon, authenticated, service_role;
create trigger accounts_refused_stays_refused before update of age_confirmed_at on public.accounts for each row execute function app.refused_stays_refused();

-- ---------- the age step, in two halves. save_about_you (unchanged) still holds the rules and the deletion; here an under-18 answer is rolled back and only claimed,
-- so that the marker can be written before anything is removed. The age gate stays shut for the account, so nothing can be read or uploaded in between.
create function public.about_you_step(p_account_id uuid, p_full_name text, p_date_of_birth date, p_now timestamptz default now())
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_result text;
begin
  perform 1 from public.accounts a where a.id = p_account_id for update;   -- two answers at once queue here
  if exists (select 1 from app.deletion_claims c where c.kind = 'refused' and c.subject_id = p_account_id) then return 'under_18'; end if;
  begin
    v_result := public.save_about_you(p_account_id, p_full_name, p_date_of_birth, p_now);
    if v_result = 'under_18' then raise exception 'refused' using errcode = 'FH018'; end if;
    return v_result;
  exception when sqlstate 'FH018' then
    null;   -- the deletion is rolled back; complete_refusal does it once the marker is stored
  end;
  insert into app.deletion_claims (kind, subject_id, claimed_at) values ('refused', p_account_id, p_now);
  delete from auth.refresh_tokens where user_id::text = p_account_id::text;
  delete from auth.sessions where user_id = p_account_id;
  return 'under_18';
end
$$;
revoke all on function public.about_you_step(uuid, text, date, timestamptz) from public, anon, authenticated;
grant execute on function public.about_you_step(uuid, text, date, timestamptz) to service_role;

-- the deletion of a claimed refusal: save_about_you with a date that is under age by construction (the typed one was never stored). False when there is no claim.
create function public.complete_refusal(p_account_id uuid, p_now timestamptz default now())
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform 1 from public.accounts a where a.id = p_account_id for update;
  if not exists (select 1 from app.deletion_claims c where c.kind = 'refused' and c.subject_id = p_account_id) then return false; end if;
  if public.save_about_you(p_account_id, 'x', (p_now at time zone 'Asia/Kolkata')::date - 1, p_now) <> 'under_18' then
    raise exception 'refusal_incomplete' using errcode = 'P0001';
  end if;
  return true;
end
$$;
revoke all on function public.complete_refusal(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.complete_refusal(uuid, timestamptz) to service_role;

create function public.list_refusals_due()
returns table (account_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select c.subject_id from app.deletion_claims c where c.kind = 'refused' order by c.claimed_at, c.subject_id limit 200
$$;
revoke all on function public.list_refusals_due() from public, anon, authenticated;
grant execute on function public.list_refusals_due() to service_role;

-- ---------- withdrawn managed profiles. The row is locked first, then the withdrawal is read, as in purge_profile: an undo either finishes before or finds the claim.
create function public.claim_profile_purge(p_profile uuid, p_now timestamptz default now())
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_at timestamptz;
begin
  perform 1 from public.profiles p where p.id = p_profile for update;
  if not found then return false; end if;
  if exists (select 1 from app.deletion_claims c where c.kind = 'profile' and c.subject_id = p_profile) then return true; end if;
  v_at := app.profile_withdrawn_at(p_profile);
  if v_at is null or v_at + interval '7 days' > p_now then return false; end if;
  insert into app.deletion_claims (kind, subject_id, claimed_at) values ('profile', p_profile, p_now);
  return true;
end
$$;
revoke all on function public.claim_profile_purge(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_profile_purge(uuid, timestamptz) to service_role;

-- as in 20261221160000, and a claimed profile too (a replay after a restore claims a row whose withdrawal the dump may not hold)
create or replace function public.list_profile_deletions_due(p_now timestamptz default now())
returns table (profile_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p
    left join app.deletion_claims c on c.kind = 'profile' and c.subject_id = p.id
   where c.subject_id is not null or app.profile_withdrawn_at(p.id) + interval '7 days' <= p_now
   order by app.profile_withdrawn_at(p.id), p.id limit 200
$$;

create or replace function public.purge_profile(p_profile uuid, p_now timestamptz default now())
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_at      timestamptz;
  v_group   uuid;
  v_account uuid;
begin
  -- the profile row is locked FIRST, then the withdrawal is read: an undo (which locks the same row) either finishes before this look or waits for it (security review L-62-2)
  select p.group_id, p.account_id into v_group, v_account from public.profiles p where p.id = p_profile for update;
  if not found or v_account is not null then return false; end if;
  if not exists (select 1 from app.deletion_claims c where c.kind = 'profile' and c.subject_id = p_profile) then
    v_at := app.profile_withdrawn_at(p_profile);
    if v_at is null or v_at + interval '7 days' > p_now then return false; end if;
  end if;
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

-- as in 20261221160000, and every claim that has waited more than a day: the job says so (a red run)
create or replace function public.deletions_overdue(p_now timestamptz default now())
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select ((select count(*) from public.deletion_requests r where r.account_id is not null and r.completed_at is null and r.cancelled_at is null and r.requested_at + interval '23 days' < p_now)
        + (select count(*) from public.profiles p where app.profile_withdrawn_at(p.id) + interval '23 days' < p_now)
        + (select count(*) from app.deletion_claims c where c.claimed_at + interval '1 day' < p_now))::int
$$;

-- ---------- "Keep my account" closes 30 seconds before day 7. now() is the start of the transaction: a cancel that started just before day 7 and committed after the
-- job had listed the request succeeded, the account lived, and the marker the job had written for it stayed: a restore would then have deleted a living account
-- (security review, 23 Dec 2026). One request is capped by the statement timeout (8 s for a signed-in caller), well inside the margin. Otherwise as in 20261221160000.
create or replace function public.cancel_my_deletion()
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
  if now() >= v_req.requested_at + interval '7 days' - interval '30 seconds' then raise exception 'cancel_window_closed' using errcode = 'P0001'; end if;
  update public.deletion_requests set cancelled_at = now() where id = v_req.id;
  return true;
end
$$;
revoke all on function public.cancel_my_deletion() from public, anon;
grant execute on function public.cancel_my_deletion() to authenticated;
