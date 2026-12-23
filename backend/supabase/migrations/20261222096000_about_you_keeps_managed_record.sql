-- STORY-100 AC4, STORY-088, security review CR1: save_about_you told a caregiver's record from the person's own profile by managed_by alone. That is empty when the caregiver
-- has left before the handover: a date of birth under 18 (a typo is enough) then deleted the managed profile and left its consent record without it, or, with a document on
-- the profile, failed and kept the account stuck behind the age step. save_about_you as in 20261220150000, with that one condition. Forward-only.
create or replace function public.save_about_you(p_account_id uuid, p_full_name text, p_date_of_birth date, p_now timestamptz default now())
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
  v_detach  boolean;
begin
  select a.* into v_account from public.accounts a
   where a.id = p_account_id and exists (select 1 from public.memberships m where m.account_id = a.id)
   for update of a;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select p.* into v_profile from public.profiles p where p.account_id = p_account_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;

  if v_name is null or v_name = '' or char_length(v_name) > 200 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if p_date_of_birth is null or p_date_of_birth > v_today then raise exception 'invalid_date' using errcode = 'P0001'; end if;

  if v_account.age_confirmed_at is not null then
    if v_profile.full_name = v_name and v_profile.date_of_birth = p_date_of_birth then return 'saved'; end if;
    raise exception 'already_saved' using errcode = 'P0001';
  end if;

  if not app.is_adult(p_date_of_birth, v_today) then
    select i.id into v_invite from public.invites i where i.used_by = p_account_id order by i.used_at desc limit 1;
    -- detach only a profile that existed before the account AND has a manager (a caregiver's record); otherwise it is the person's own and goes
    v_detach := v_invite is not null
            and exists (select 1 from public.invites i where i.id = v_invite and i.claim_profile_id = v_profile.id)
            -- or one with a record a caregiver made about it: managed_by is empty once that caregiver has left (CR1)
            and (v_profile.managed_by is not null
                 or exists (select 1 from public.consent_records c where c.subject_profile_id = v_profile.id and c.kind in ('managed_adult', 'parental')));

    delete from public.activity_log
     where actor_account_id = p_account_id or target_account_id = p_account_id
        or (v_invite is not null and invite_id = v_invite and action in ('join', 'handover'));
    if v_invite is not null then
      update public.invites set used_by = null, refused_reason = 'under_18' where id = v_invite;
    end if;
    delete from public.invite_claims where email = (select lower(u.email) from auth.users u where u.id = p_account_id);
    if v_detach then
      update public.profiles set account_id = null where id = v_profile.id;
    else
      delete from public.profiles where id = v_profile.id;
    end if;
    delete from public.accounts where id = p_account_id;       -- memberships and consent records cascade
    -- H1: Auth's own log of this person's sign-up and sign-ins (email, name, IP address); no foreign key, so nothing else removes it
    delete from auth.audit_log_entries
     where payload->>'actor_id' = p_account_id::text or payload->'traits'->>'user_id' = p_account_id::text;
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

-- records left behind that way since 20261222095000 ran: prints the count only
do $$
declare
  v_n integer := app.delete_orphaned_consent_rows();
begin
  raise notice 'STORY-088: orphaned consent records removed: %', v_n;
end
$$;
