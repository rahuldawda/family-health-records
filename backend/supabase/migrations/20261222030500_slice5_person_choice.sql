-- Slice 5, S5-B4 (backend half): "Whose reports?" the person chooses whose records the app shows (STORY-058; docs/security/S5-B4-plan.md section 3, option A).
-- Forward-only. Two stored choices on the caller's own accounts row, and the only write path for them (clients cannot write accounts):
--   person_choice_profile_id        the person for Home, Trends, Show Doctor and the emergency card
--   reports_choice_profile_id       the Reports choice when it is one person
--   reports_choice_everyone         the Reports choice "Everyone" (its own state; never a magic uuid)
-- No foreign key on purpose: a stale or dangling id is harmless (the app checks the stored id against the list RLS returns), and a profile deletion
-- (STORY-065, STORY-088) must never be blocked by someone's choice. Reads use the existing own-row policy accounts_select_own.
alter table public.accounts
  add column person_choice_profile_id uuid,
  add column reports_choice_profile_id uuid,
  add column reports_choice_everyone boolean not null default false,
  add constraint accounts_reports_choice_one_of check (not (reports_choice_everyone and reports_choice_profile_id is not null));

-- True when the caller may pick p_profile: it is in the caller's family, the caller can see it (app.managed_profile_visible), and the person has live
-- consent (the consent branch of app.can_write_profile without its role part, so a viewer may choose any listed person). A child waiting for approval
-- and a managed adult whose consent is withdrawn are listed for the owner and the creator but are not choosable. Answers false, never an error, for a
-- missing, hidden or other-family profile: one answer for all three, no existence oracle.
create function app.can_choose_profile(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select app.managed_profile_visible(p.id)
           and case
                 when p.account_id is not null then app.subject_has_consent(p.account_id)
                 else exists (select 1 from public.consent_records c
                               where c.subject_profile_id = p.id and c.kind = 'managed_adult' and c.withdrawn_at is null)
                   or (p.approved_at is not null and exists (select 1 from public.consent_records c
                               where c.subject_profile_id = p.id and c.kind = 'parental' and c.withdrawn_at is null))
               end
      from public.profiles p
     where p.id = p_profile and p.group_id = (select app.my_group_id())
  ), false)
$$;
revoke all on function app.can_choose_profile(uuid) from public, anon, authenticated;

-- One single-person pick, from any tab, sets both stored choices to that person and turns "Everyone" off. null clears both.
-- Errors are fixed codes and carry no id or name: 42501 `unauthorized` (no signed-in account or no account row), P0001 `not_found`.
create function public.set_my_person_choice(p_profile uuid)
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
  if p_profile is not null and not app.can_choose_profile(p_profile) then raise exception 'not_found' using errcode = 'P0001'; end if;
  update public.accounts
     set person_choice_profile_id = p_profile,
         reports_choice_profile_id = p_profile,
         reports_choice_everyone = false
   where id = v_uid;
  if not found then raise exception 'unauthorized' using errcode = '42501'; end if;
end
$$;
revoke all on function public.set_my_person_choice(uuid) from public, anon;
grant execute on function public.set_my_person_choice(uuid) to authenticated;

-- Picking "Everyone" on Reports: sets the Reports choice only and leaves person_choice_profile_id as it was. p_everyone false clears the Reports choice
-- (the app then follows person_choice_profile_id). A caller with no group has no family to be "everyone" of (P0001 not_found).
create function public.set_my_reports_everyone(p_everyone boolean)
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
  if p_everyone is null then raise exception 'invalid_choice' using errcode = 'P0001'; end if;
  if p_everyone and (select app.my_group_id()) is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  update public.accounts
     set reports_choice_everyone = p_everyone,
         reports_choice_profile_id = null
   where id = v_uid;
  if not found then raise exception 'unauthorized' using errcode = '42501'; end if;
end
$$;
revoke all on function public.set_my_reports_everyone(boolean) from public, anon;
grant execute on function public.set_my_reports_everyone(boolean) to authenticated;

-- After the app has shown "the person you chose is not available any more" it calls this once, so the stale id does not come back on every launch
-- (design-manager finding M1). Each stored person id the caller can no longer choose is set to null (null means "your own person" to the client).
-- Never touches reports_choice_everyone, and a valid id is kept. Own row only (auth.uid()), no parameter, returns nothing: the caller cannot tell which
-- choice was cleared except by reading its own row.
create function public.clear_my_unavailable_choices()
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
  update public.accounts a
     set person_choice_profile_id = case when a.person_choice_profile_id is not null and not app.can_choose_profile(a.person_choice_profile_id)
                                         then null else a.person_choice_profile_id end,
         reports_choice_profile_id = case when a.reports_choice_profile_id is not null and not app.can_choose_profile(a.reports_choice_profile_id)
                                          then null else a.reports_choice_profile_id end
   where a.id = v_uid;
  if not found then raise exception 'unauthorized' using errcode = '42501'; end if;
end
$$;
revoke all on function public.clear_my_unavailable_choices() from public, anon;
grant execute on function public.clear_my_unavailable_choices() to authenticated;
