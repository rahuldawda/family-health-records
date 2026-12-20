-- Slice 4, PR S4-4: two read-only helpers for the withdrawal screens (STORY-101 AC9, and the person-page banner, Undo and "Being deleted" chip).
-- RLS cannot show the owner another person's consent rows, hence definer functions, service_role only, answering ids and dates and nothing personal.

-- The confirm screen: the dates a withdrawal made now would have, and whether an open handover invite would stop working. Same authorisation as
-- withdraw_managed_consent (the shared checks run, in the same order), and it changes nothing. (The checks lock the profile row for the call; nothing is written.)
create function public.withdraw_managed_consent_preview(p_actor uuid, p_profile_id uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_kind text := app.managed_consent_target(p_actor, p_profile_id);
begin
  return jsonb_build_object(
    'undo_until', p_now + interval '7 days',
    'delete_by', p_now + interval '23 days',
    'backups_gone_by', p_now + interval '30 days',
    'has_open_invite', exists (select 1 from public.invites i where i.claim_profile_id = p_profile_id and i.used_at is null and i.expires_at > p_now));
end
$$;
revoke all on function public.withdraw_managed_consent_preview(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.withdraw_managed_consent_preview(uuid, uuid, timestamptz) to service_role;

-- The withdrawn profiles in the actor's family that the actor can still see (the owner: all; anyone else: the ones they created, managed_by), with the dates from
-- the withdrawal time and whether Undo is still open. A profile with a login, a child still waiting for approval and a profile whose consent is live are not listed.
-- Dates, no names: the app already holds the profile names.
create function public.list_withdrawn_managed_profiles(p_actor uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group uuid := app.group_of(p_actor);
  v_owner boolean;
begin
  if v_group is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  v_owner := exists (select 1 from public.memberships m where m.account_id = p_actor and m.group_id = v_group and m.role = 'owner');
  return jsonb_build_object('profiles', coalesce((
    select jsonb_agg(jsonb_build_object(
             'profile_id', w.id,
             'undo_until', w.t + interval '7 days',
             'delete_by', w.t + interval '23 days',
             'backups_gone_by', w.t + interval '30 days',
             'can_undo', p_now < w.t + interval '7 days') order by w.t, w.id)
      from (select p.id, max(c.withdrawn_at) as t
              from public.profiles p
              join public.consent_records c on c.subject_profile_id = p.id and c.kind in ('managed_adult', 'parental')
             where p.group_id = v_group and p.account_id is null
               and (v_owner or p.managed_by = p_actor)
               and (p.approved_at is not null or not exists (select 1 from public.consent_records k where k.subject_profile_id = p.id and k.kind = 'parental'))
             group by p.id
            having bool_and(c.withdrawn_at is not null)) w), '[]'::jsonb));
end
$$;
revoke all on function public.list_withdrawn_managed_profiles(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.list_withdrawn_managed_profiles(uuid, timestamptz) to service_role;
