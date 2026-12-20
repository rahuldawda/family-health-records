-- Slice 4, PR S4-4 (backend half): withdraw a managed adult's or a child's consent in the app, and undo it within 7 days (STORY-101 AC1-11, AC14).
-- Forward-only. Rules: docs/compliance/CONSENT.md 4.1 ("Withdrawal"), ADR-003 addendum slice 4 (docs/adr/ADR-003-addendum-slice4-consent-withdrawal.md).
-- Both functions are SECURITY DEFINER, empty search_path, executable by service_role only; the Edge Function passes the account id Auth verified.
-- Errors are P0001 with a fixed code; nothing here puts a name, a date of birth or a relationship into an error or the activity log.
-- The deletion job (AC12, AC13) is S4-10. Until then a withdrawn profile is only hidden.

-- ---------- activity_log: two action words and one id column. The entry holds ids only: actor, group, profile, and the consent record (STORY-101 AC14).
-- No foreign key on consent_record_id, like the other ids: the entry must outlive the record. Needs the delete-path order of ADR-003 addendum slice 3.
alter table public.activity_log drop constraint activity_log_action_check;
alter table public.activity_log add constraint activity_log_action_check
  check (action in ('upload', 'view', 'edit', 'confirm', 'delete', 'restore', 'purge', 'invite', 'join', 'leave', 'remove', 'role_change', 'handover',
                    'consent_withdraw', 'consent_undo'));
alter table public.activity_log add column consent_record_id uuid;

-- ---------- the checks both functions share. Returns the profile row's kind of consent ('managed_adult' or 'parental') and checks, in this order:
-- the profile is in the actor's family (not_found, also for an unknown id and another family's), the actor is the owner, a caregiver, or recorded a consent
-- for this profile (forbidden), the profile has no login (invalid_target: after a handover the person's own consent governs, STORY-088), it has a managed
-- consent record (invalid_target), and a child has been approved (invalid_target: a waiting child is declined, not withdrawn, STORY-092 AC9).
create function app.managed_consent_target(p_actor uuid, p_profile uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group uuid := app.group_of(p_actor);
  v_p     public.profiles%rowtype;
  v_role  text;
  v_kind  text;
begin
  if v_group is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- the lock serialises two people withdrawing or undoing at once
  select * into v_p from public.profiles p where p.id = p_profile and p.group_id = v_group for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select m.role into v_role from public.memberships m where m.account_id = p_actor and m.group_id = v_group;
  if v_role is null
     or (v_role not in ('owner', 'caregiver')
         and not exists (select 1 from public.consent_records c
                          where c.subject_profile_id = v_p.id and c.kind in ('managed_adult', 'parental') and c.account_id = p_actor)) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if v_p.account_id is not null then raise exception 'invalid_target' using errcode = 'P0001'; end if;
  select c.kind into v_kind from public.consent_records c
   where c.subject_profile_id = v_p.id and c.kind in ('managed_adult', 'parental')
   order by c.granted_at desc, c.id desc limit 1;
  if v_kind is null or (v_kind = 'parental' and v_p.approved_at is null) then raise exception 'invalid_target' using errcode = 'P0001'; end if;
  return v_kind;
end
$$;
revoke all on function app.managed_consent_target(uuid, uuid) from public, anon, authenticated;

-- ---------- withdraw (AC1-AC8, AC14). Sets withdrawn_at on the live record(s), closes every open handover invite for the profile (an unknown token answers
-- invite_unusable, and its claims go with it), and writes one `consent_withdraw` entry, all in one transaction. Idempotent: with nothing live it changes
-- nothing and answers the dates of the earlier withdrawal. Dates (OD-012), all from the withdrawal time t: undo until t + 7 days, deleted by t + 23 days,
-- backups gone by t + 30 days. The server computes them; the app does not.
create function public.withdraw_managed_consent(p_actor uuid, p_profile_id uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_kind   text := app.managed_consent_target(p_actor, p_profile_id);
  v_record uuid;
  v_t      timestamptz;
  v_group  uuid;
begin
  select c.id into v_record from public.consent_records c
   where c.subject_profile_id = p_profile_id and c.kind = v_kind and c.withdrawn_at is null
   order by c.granted_at desc, c.id desc limit 1;
  -- 20 withdrawals an hour per account, after every other check (security review L16); over the limit nothing is written
  if not public.rate_limit_hit(sha256(convert_to('consent_withdraw:' || p_actor::text, 'UTF8')), 20, 3600, p_now) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if v_record is not null then
    -- greatest(): a clock earlier than granted_at (an undo and a withdrawal racing) must never trip the check constraint with a whole row in the error (L15)
    with u as (
      update public.consent_records set withdrawn_at = greatest(p_now, granted_at)
       where subject_profile_id = p_profile_id and kind = v_kind and withdrawn_at is null
      returning withdrawn_at)
    select max(u.withdrawn_at) into v_t from u;
    delete from public.invites where claim_profile_id = p_profile_id and used_at is null;
    select p.group_id into v_group from public.profiles p where p.id = p_profile_id;
    insert into public.activity_log (group_id, actor_account_id, action, profile_id, consent_record_id, at)
    values (v_group, p_actor, 'consent_withdraw', p_profile_id, v_record, v_t);
  else
    select max(c.withdrawn_at) into v_t from public.consent_records c where c.subject_profile_id = p_profile_id and c.kind = v_kind;
  end if;
  return jsonb_build_object('undo_until', v_t + interval '7 days', 'delete_by', v_t + interval '23 days', 'backups_gone_by', v_t + interval '30 days');
end
$$;
revoke all on function public.withdraw_managed_consent(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.withdraw_managed_consent(uuid, uuid, timestamptz) to service_role;

-- ---------- undo (AC10, AC11, AC14). Within 7 days of the withdrawal, writes a fresh consent record: same kind, capacity and text version, recorded again by
-- the person who undoes it, under the creation rules (an adult: method oral or signed_form and the attestation; a child: method button and the attestation;
-- the text version still published). The withdrawn record keeps its withdrawn_at. The profile row is not touched, so a child keeps the owner's approval.
-- Only the owner, and the profile's creator (managed_by) while they are owner or caregiver now (the roles that may record consent; L18), may undo. Order after the shared checks: forbidden, not_withdrawn (a live record exists, nothing to undo), undo_expired (at or after t + 7 days), consent_missing.
-- One `consent_undo` entry with the new record's id.
create function public.undo_managed_consent_withdrawal(
  p_actor     uuid,
  p_profile_id uuid,
  p_method    text,
  p_attested  boolean,
  p_now       timestamptz default now()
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
begin
  -- team-lead decision, 20 Dec 2026: a withdrawn profile is visible only to the owner and its creator (STORY-058 cell 14), so only they may undo
  -- security review L18 (team lead, 20 Dec 2026): a creator demoted to member or viewer can still see the profile but may not undo
  if not exists (select 1 from public.memberships m
                  where m.account_id = p_actor and m.group_id = app.group_of(p_actor)
                    and (m.role = 'owner'
                         or (m.role = 'caregiver' and exists (select 1 from public.profiles p where p.id = p_profile_id and p.managed_by = p_actor)))) then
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
  -- the rate limit comes after every other check (L16)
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
