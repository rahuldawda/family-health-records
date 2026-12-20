-- Slice 4, S4-5 range: a person who recorded a managed adult's or a child's consent may withdraw it AFTER they have left or been removed from the family
-- (security review M5, team-lead instruction 20 Dec 2026). Forward-only; builds on S4-4 (20261220190000 and later), whose withdraw function it redefines.
-- Why: a parent who is removed, or leaves, would otherwise be unable to withdraw consent for their own child's health data, which stays visible to the old
-- family on the strength of that consent (DPDP s.6(4), docs/compliance/CONSENT.md 4.1: withdrawal as easy as giving).
-- Rules:
--  * WITHDRAW only. The recorder of a LIVE managed_adult or parental record for the profile may withdraw it from any family. Undo, the preview and the list stay
--    inside the family (app.managed_consent_target is unchanged), so a person outside cannot undo a withdrawal or read the profile.
--  * Everything else is as in S4-4: the same checks in the same order (a login: invalid_target; no managed consent: invalid_target; a child still waiting for the
--    owner: invalid_target), the same rate limit, the same entry. The entry (consent_withdraw, ids only) goes into the PROFILE's family.
--  * A person in no relation to the profile, in another family or in none, gets not_found, as before: nothing tells them the profile exists.
--  * The recorder's own old consent records about profiles outside their family are no longer readable to them (consent_records_select_own).

create function app.managed_consent_withdraw_target(p_actor uuid, p_profile uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_p    public.profiles%rowtype;
  v_kind text;
begin
  select * into v_p from public.profiles p where p.id = p_profile for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- inside the profile's own family, with live consent there: exactly the S4-4 rule. Anyone else, including a member of that family whose own consent is
  -- withdrawn (security review L29), takes the recorder path below.
  if app.group_of(p_actor) is not distinct from v_p.group_id and v_p.group_id is not null then
    return app.managed_consent_target(p_actor, p_profile);
  end if;
  -- otherwise: only the recorder of a live record
  if not exists (select 1 from public.consent_records c
                  where c.subject_profile_id = v_p.id and c.kind in ('managed_adult', 'parental') and c.account_id = p_actor and c.withdrawn_at is null) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_p.account_id is not null then raise exception 'invalid_target' using errcode = 'P0001'; end if;
  select c.kind into v_kind from public.consent_records c
   where c.subject_profile_id = v_p.id and c.kind in ('managed_adult', 'parental')
   order by c.granted_at desc, c.id desc limit 1;
  -- a child still waiting for the owner is allowed here (security review L28): withdraw_managed_consent then declines it, as the family's own decline does
  if v_kind is null then raise exception 'invalid_target' using errcode = 'P0001'; end if;
  return v_kind;
end
$$;
revoke all on function app.managed_consent_withdraw_target(uuid, uuid) from public, anon, authenticated, service_role;

-- Does a profile have documents or values (which `on delete restrict` the profile)? The tables arrive with S4-3, which this migration must not require (S4-4's line was
-- cut before it), so they are asked for only if they exist.
create function app.profile_has_records(p_profile uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v boolean := false;
begin
  if to_regclass('public.documents') is not null then
    execute 'select exists (select 1 from public.documents where profile_id = $1)' into v using p_profile;
  end if;
  if not v and to_regclass('public.lab_values') is not null then
    execute 'select exists (select 1 from public.lab_values where profile_id = $1)' into v using p_profile;
  end if;
  return v;
end
$$;
revoke all on function app.profile_has_records(uuid) from public, anon, authenticated, service_role;

-- withdraw_managed_consent: the S4-4 body (20261220190000, with its L15 and L16 fixes), with the target check above
create or replace function public.withdraw_managed_consent(p_actor uuid, p_profile_id uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_kind   text := app.managed_consent_withdraw_target(p_actor, p_profile_id);
  v_record uuid;
  v_t      timestamptz;
  v_group  uuid;
  v_waiting boolean := false;
begin
  -- only the recorder path can return 'parental' for a child that is still waiting for the owner (L28)
  select (v_kind = 'parental' and p.approved_at is null) into v_waiting from public.profiles p where p.id = p_profile_id;
  select c.id into v_record from public.consent_records c
   where c.subject_profile_id = p_profile_id and c.kind = v_kind and c.withdrawn_at is null
   order by c.granted_at desc, c.id desc limit 1;
  if not public.rate_limit_hit(sha256(convert_to('consent_withdraw:' || p_actor::text, 'UTF8')), 20, 3600, p_now) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if v_record is not null then
    with u as (
      update public.consent_records set withdrawn_at = greatest(p_now, granted_at)
       where subject_profile_id = p_profile_id and kind = v_kind and withdrawn_at is null
      returning withdrawn_at)
    select max(u.withdrawn_at) into v_t from u;
    delete from public.invites where claim_profile_id = p_profile_id and used_at is null;
    select p.group_id into v_group from public.profiles p where p.id = p_profile_id;
    insert into public.activity_log (group_id, actor_account_id, action, profile_id, consent_record_id, at)
    values (v_group, p_actor, 'consent_withdraw', p_profile_id, v_record, v_t);
    -- L28: a waiting child is declined like decline_child_profile does (records and profile deleted). If documents or values already hang on the profile
    -- (on delete restrict) the record stays withdrawn and the deletion job (S4-10) removes the profile.
    if v_waiting and not app.profile_has_records(p_profile_id) then
      delete from public.consent_records where subject_profile_id = p_profile_id;
      delete from public.profiles where id = p_profile_id;
    end if;
  else
    select max(c.withdrawn_at) into v_t from public.consent_records c where c.subject_profile_id = p_profile_id and c.kind = v_kind;
  end if;
  return jsonb_build_object('undo_until', v_t + interval '7 days', 'delete_by', v_t + interval '23 days', 'backups_gone_by', v_t + interval '30 days');
end
$$;
revoke all on function public.withdraw_managed_consent(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.withdraw_managed_consent(uuid, uuid, timestamptz) to service_role;

-- ---------- consent_records: a person reads their own records, but records ABOUT a profile only while that profile is in their family
-- (records with no subject, their own privacy_notice and family_visibility, are always theirs). The helper answers one narrow question about the caller's family.
create function app.profile_in_my_group(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = p_profile and p.group_id = (select app.my_group_id()))
$$;
revoke all on function app.profile_in_my_group(uuid) from public, anon;
grant execute on function app.profile_in_my_group(uuid) to authenticated;

drop policy consent_records_select_own on public.consent_records;
create policy consent_records_select_own on public.consent_records
  for select to authenticated
  using (account_id = (select auth.uid()) and (subject_profile_id is null or app.profile_in_my_group(subject_profile_id)));
-- the owner's policy (the whole family's records) gets the same rule: a person who now owns a NEW family would otherwise read their own old records through it
drop policy consent_records_select_owner on public.consent_records;
create policy consent_records_select_owner on public.consent_records
  for select to authenticated
  using ((select app.my_role()) = 'owner' and app.in_my_group(account_id) and (subject_profile_id is null or app.profile_in_my_group(subject_profile_id)));

-- ---------- L27 (security review; D4): what can the person withdraw from outside the family?
-- The live managed_adult and parental records the actor made about profiles that are NOT in the actor's current family: profile id, kind, grant date, and the
-- first name for `parental` records only (D4: a parent must tell their children apart; an adult's name is not shown). No family id, no other column.
-- A profile that has a login by now (handover) is not listed: its person's own consent governs.
create function public.list_my_consents_elsewhere(p_actor uuid)
returns table (profile_id uuid, kind text, granted_at timestamptz, first_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct on (c.subject_profile_id)
         c.subject_profile_id, c.kind, c.granted_at,
         case when c.kind = 'parental' then split_part(p.full_name, ' ', 1) end
    from public.consent_records c
    join public.profiles p on p.id = c.subject_profile_id
   where c.account_id = p_actor and c.kind in ('managed_adult', 'parental') and c.withdrawn_at is null
     and p.account_id is null
     and p.group_id is distinct from app.group_of(p_actor)
   order by c.subject_profile_id, c.granted_at desc, c.id desc
$$;
revoke all on function public.list_my_consents_elsewhere(uuid) from public, anon, authenticated;
grant execute on function public.list_my_consents_elsewhere(uuid) to service_role;

-- ---------- D4: the family cannot undo a withdrawal that someone OUTSIDE the family made (against the wish of the person who gave the consent).
-- The S4-4 body of undo_managed_consent_withdrawal (20261220190000), plus one check after the owner/creator check: the latest `consent_withdraw` entry of the
-- profile names an actor who is no longer a member of the profile's family -> forbidden. The family can still record a fresh consent the normal way.
create or replace function public.undo_managed_consent_withdrawal(
  p_actor      uuid,
  p_profile_id uuid,
  p_method     text,
  p_attested   boolean,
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
     or not exists (select 1 from public.consent_text_versions v where v.kind = v_kind and v.text_version = v_last.text_version) then
    raise exception 'consent_missing' using errcode = 'P0001';
  end if;
  if not public.rate_limit_hit(sha256(convert_to('consent_undo:' || p_actor::text, 'UTF8')), 20, 3600, p_now) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method, granted_at)
  values (p_actor, p_profile_id, v_kind, v_last.capacity, v_last.text_version, p_method, greatest(p_now, v_last.withdrawn_at))
  returning id into v_new;
  select p.group_id into v_group from public.profiles p where p.id = p_profile_id;
  insert into public.activity_log (group_id, actor_account_id, action, profile_id, consent_record_id, at)
  values (v_group, p_actor, 'consent_undo', p_profile_id, v_new, p_now);
end
$$;
revoke all on function public.undo_managed_consent_withdrawal(uuid, uuid, text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.undo_managed_consent_withdrawal(uuid, uuid, text, boolean, timestamptz) to service_role;
