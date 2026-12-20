-- Slice 3, PR 3: the age gate and the "About you" screen (STORY-100), the under-18 refusal that keeps nothing (STORY-100 AC8, STORY-070 AC13).
-- Forward-only. Contract: docs/testing/SLICE3_ACCEPTANCE.md section 3.5, ADR-003 addendum (docs/adr/ADR-003-addendum-slice3.md).
-- "Today" is the calendar date in Asia/Kolkata (UTC+05:30, no daylight saving). Nothing here puts a name, a date or an id into an error message.

-- ---------- 18 or over on a given calendar date. age() counts a 29 February birth as 18 on 1 March in a year without a 29 February (checked in pgTAP).
create function app.is_adult(p_date_of_birth date, p_today date)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_date_of_birth is not null and p_today is not null
     and extract(year from age(p_today::timestamp, p_date_of_birth::timestamp)) >= 18
$$;
revoke all on function app.is_adult(date, date) from public, anon, authenticated;

-- ---------- the gate: FS-1 saved (age_confirmed_at set) and the saved date of birth on the account's own profile was 18 or more on the day of
-- the confirmation, reckoned in India (not on the clock of the query: save_about_you takes an injected p_now, and a person who was 18 when they
-- confirmed stays an adult; only a row that was never checked, or was changed by hand, fails).
-- A handed-over profile already has a date of birth, so the date alone cannot be the gate: the person must save FS-1 themselves.
create function app.age_gate_open(p_account uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.accounts a
      join public.profiles p on p.account_id = a.id
     where a.id = p_account
       and a.age_confirmed_at is not null
       and app.is_adult(p.date_of_birth, (a.age_confirmed_at at time zone 'Asia/Kolkata')::date))
$$;
revoke all on function app.age_gate_open(uuid) from public, anon;
grant execute on function app.age_gate_open(uuid) to authenticated;

-- app.group_of: the one place that says which group an account is in. Now it needs live consent AND an open gate; app.my_group_id(), my_role(),
-- in_my_group() and the admin functions (change_member_role, transfer_ownership, create_invite, list_open_invites) all follow.
create or replace function app.group_of(p_account uuid)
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
     and app.age_gate_open(m.account_id)
$$;

-- The caller's own memberships row is hidden while the gate is closed. The accounts row stays readable: the app learns from it that FS-1 is due.
drop policy memberships_select_own_or_group on public.memberships;
create policy memberships_select_own_or_group on public.memberships
  for select to authenticated
  using ((account_id = (select auth.uid()) and (select app.age_gate_open((select auth.uid()))))
         or (group_id = (select app.my_group_id()) and app.subject_has_consent(account_id)));

-- ---------- FS-1 reads the saved name and date of birth. No profile is readable through RLS while the gate is closed, so this is a function.
create function public.get_about_you(p_account_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  select jsonb_build_object('full_name', p.full_name, 'date_of_birth', p.date_of_birth, 'confirmed', a.age_confirmed_at is not null)
    into v_result
    from public.accounts a
    join public.memberships m on m.account_id = a.id
    join public.profiles p on p.account_id = a.id
   where a.id = p_account_id;
  if v_result is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  return v_result;
end
$$;
revoke all on function public.get_about_you(uuid) from public, anon, authenticated;
grant execute on function public.get_about_you(uuid) to service_role;

-- ---------- FS-1 save. Returns 'saved' or 'under_18' (a refusal RETURNS: a raise would roll the deletions back); raises not_found, invalid_name,
-- invalid_date, already_saved (P0001, fixed codes).
-- Under 18, in this call and nothing kept: the activity entries go BEFORE the account (actor_account_id is on delete set null, so deleting the account
-- first would leave an orphan `join` entry), the invite keeps used_at and gets refused_reason = 'under_18', and the person's own profile, membership,
-- consent records, claim, account and Supabase sign-in are deleted. If the person was handed an existing managed profile (a handover or the bootstrap
-- founder's profile), that profile is NOT deleted: it goes back to having no account, with the caregiver's saved details and consent unchanged
-- (compliance decision B, 20 Dec 2026). The typed date is never written anywhere.
create function public.save_about_you(p_account_id uuid, p_full_name text, p_date_of_birth date, p_now timestamptz default now())
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_account public.accounts%rowtype;
  v_profile public.profiles%rowtype;
  v_name    text := btrim(p_full_name, E' \t\r\n');
  v_today   date := (p_now at time zone 'Asia/Kolkata')::date;
  v_invite  uuid;
  v_claimed boolean;
begin
  select a.* into v_account from public.accounts a
   where a.id = p_account_id and exists (select 1 from public.memberships m where m.account_id = a.id)
   for update of a;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select p.* into v_profile from public.profiles p where p.account_id = p_account_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;

  if v_name is null or v_name = '' or char_length(v_name) > 200 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if p_date_of_birth is null or p_date_of_birth > v_today then raise exception 'invalid_date' using errcode = 'P0001'; end if;

  -- a confirmed account never changes through this function; the same values again are simply "saved" (a repeated Continue)
  if v_account.age_confirmed_at is not null then
    if v_profile.full_name = v_name and v_profile.date_of_birth = p_date_of_birth then return 'saved'; end if;
    raise exception 'already_saved' using errcode = 'P0001';
  end if;

  if not app.is_adult(p_date_of_birth, v_today) then
    select i.id into v_invite from public.invites i where i.used_by = p_account_id order by i.used_at desc limit 1;
    v_claimed := v_invite is not null and exists (select 1 from public.invites i where i.id = v_invite and i.claim_profile_id = v_profile.id);

    delete from public.activity_log
     where actor_account_id = p_account_id or target_account_id = p_account_id
        or (v_invite is not null and invite_id = v_invite and action in ('join', 'handover'));
    if v_invite is not null then
      update public.invites set used_by = null, refused_reason = 'under_18' where id = v_invite;
    end if;
    delete from public.invite_claims where email = (select lower(u.email) from auth.users u where u.id = p_account_id);
    if v_claimed then
      update public.profiles set account_id = null where id = v_profile.id;
    else
      delete from public.profiles where id = v_profile.id;
    end if;
    delete from public.accounts where id = p_account_id;       -- memberships and consent records cascade
    delete from auth.users where id = p_account_id;            -- identities, sessions and refresh tokens cascade
    return 'under_18';
  end if;

  update public.profiles set full_name = v_name, date_of_birth = p_date_of_birth where id = v_profile.id;
  update public.accounts set age_confirmed_at = p_now where id = p_account_id;
  return 'saved';
end
$$;
revoke all on function public.save_about_you(uuid, text, date, timestamptz) from public, anon, authenticated;
grant execute on function public.save_about_you(uuid, text, date, timestamptz) to service_role;
