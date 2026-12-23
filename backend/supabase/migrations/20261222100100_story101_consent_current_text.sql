-- STORY-101 AC10 (decided 23 Dec 2026) and STORY-064: a new record of consent for a person without a login names the text the screen showed, and the server takes it only if that is the CURRENT published version
-- of its kind (the newest published_at that is not after now; the database's clock, not p_now). Otherwise: consent_missing, nothing written. Forward-only.
--  * undo_managed_consent_withdrawal gets p_text_version and records it, instead of copying the withdrawn record's version. The form without it is dropped: an app that sends no version is refused.
--    Everything else is the body of 20261221130000.
--  * create_managed_profile accepted any version ever published. Body of 20261220130000 with that one condition changed.
-- Not changed: redeem-invite and the handover still accept any published privacy and family-visibility version.

drop function public.undo_managed_consent_withdrawal(uuid, uuid, text, boolean, timestamptz);

create function public.undo_managed_consent_withdrawal(
  p_actor      uuid,
  p_profile_id uuid,
  p_method     text,
  p_attested   boolean,
  p_text_version text,
  p_now        timestamptz default now()
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_kind  text := app.managed_consent_target(p_actor, p_profile_id);
  v_last  public.consent_records%rowtype;
  v_new   uuid;
  v_group uuid;
  v_by    uuid;
begin
  if not exists (select 1 from public.memberships m
                  where m.account_id = p_actor and m.group_id = app.group_of(p_actor)
                    and (m.role = 'owner'
                         or (m.role = 'caregiver' and exists (select 1 from public.profiles p where p.id = p_profile_id and p.managed_by = p_actor)))) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  select e.actor_account_id into v_by from public.activity_log e
   where e.profile_id = p_profile_id and e.action = 'consent_withdraw' order by e.at desc, e.id desc limit 1;
  if v_by is not null and not exists (select 1 from public.memberships m
                                       join public.profiles p on p.group_id = m.group_id
                                      where m.account_id = v_by and p.id = p_profile_id) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.consent_records c where c.subject_profile_id = p_profile_id and c.kind = v_kind and c.withdrawn_at is null) then
    raise exception 'not_withdrawn' using errcode = 'P0001';
  end if;
  select * into v_last from public.consent_records c
   where c.subject_profile_id = p_profile_id and c.kind = v_kind order by c.withdrawn_at desc nulls last, c.id desc limit 1;
  if p_now >= v_last.withdrawn_at + interval '7 days' then raise exception 'undo_expired' using errcode = 'P0001'; end if;
  if p_attested is distinct from true
     or p_method is null
     or p_method <> all (case when v_kind = 'managed_adult' then array['oral', 'signed_form'] else array['button'] end)
     or p_text_version is null
     or p_text_version is distinct from (select t.text_version from public.consent_text_versions t where t.kind = v_kind and t.published_at <= now() order by t.published_at desc, t.text_version desc limit 1) then
    raise exception 'consent_missing' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('consent_undo:' || p_actor::text, 'UTF8')), 20, 3600, p_now) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  values (p_actor, p_profile_id, v_kind, v_last.capacity, p_text_version, p_method, greatest(p_now, v_last.withdrawn_at))
  returning id into v_new;
  select p.group_id into v_group from public.profiles p where p.id = p_profile_id;
  insert into public.activity_log (group_id, actor_account_id, action, profile_id, consent_record_id, at)
  values (v_group, p_actor, 'consent_undo', p_profile_id, v_new, p_now);
end
$$;
revoke all on function public.undo_managed_consent_withdrawal(uuid, uuid, text, boolean, text, timestamptz) from public, anon, authenticated;
grant execute on function public.undo_managed_consent_withdrawal(uuid, uuid, text, boolean, text, timestamptz) to service_role;

create or replace function public.create_managed_profile(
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
     or p_text_version is distinct from (select t.text_version from public.consent_text_versions t where t.kind = v_kind and t.published_at <= now() order by t.published_at desc, t.text_version desc limit 1) then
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
