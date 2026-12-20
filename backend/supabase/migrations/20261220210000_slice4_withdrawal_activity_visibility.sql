-- Slice 4, PR S4-4, compliance finding H1: who reads the `consent_withdraw` and `consent_undo` entries of the activity log (STORY-101 AC6, AC14).
-- Until now activity_log_select_my_group let every role read the whole family log, so every member and viewer could see who withdrew consent for a
-- hidden profile, and when. Team-lead decision, 20 Dec 2026: these two entry kinds are visible only to the family owner and to the profile's creator
-- (profiles.managed_by), the same people who may see and undo a withdrawal (STORY-058 cell 14). Everyone else gets no row, not a redacted one.
-- Every other action keeps the old rule, plus L17: an entry whose profile the reader cannot see (a withdrawn one) is hidden too. The log is read by this policy alone: no list_* function reads activity_log (list_withdrawn_managed_profiles
-- reads consent_records and profiles, and answers only the owner and the creator), so no other read path needs the rule.

-- Definer helper, empty search_path. Answers only inside the caller's own family (app.my_role() is null outside it). The owner sees every such entry;
-- anyone else only when the entry's profile is one they created. An entry with no profile (its profile was deleted) is therefore owner-only.
create function app.can_read_consent_entry(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select app.my_role()) = 'owner', false)
      or exists (select 1 from public.profiles p
                  where p.id = p_profile and p.managed_by = (select auth.uid()) and p.group_id = (select app.my_group_id()))
$$;
revoke all on function app.can_read_consent_entry(uuid) from public, anon;
grant execute on function app.can_read_consent_entry(uuid) to authenticated;

drop policy activity_log_select_my_group on public.activity_log;
create policy activity_log_select_my_group on public.activity_log
  for select to authenticated
  using (group_id = (select app.my_group_id())
         -- security review L17: an entry about a profile the reader cannot see is hidden, whatever the action; the profiles policy decides
         -- (an indexed lookup by primary key, and only for entries that name a profile)
         and (profile_id is null or exists (select 1 from public.profiles p where p.id = profile_id))
         and (action not in ('consent_withdraw', 'consent_undo') or app.can_read_consent_entry(profile_id)));
