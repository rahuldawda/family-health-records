-- STORY-088, OD-031, docs/compliance/CONSENT.md section 5.1: what was agreed about a person is deleted with the person, whoever recorded it.
-- Before this, a record a caregiver made before a handover stayed after the person deleted their account, with an empty profile link.

-- The rows left behind so far. A managed_adult or parental record is always written with its profile (create_managed_profile and the undo of a
-- withdrawal), and every function that deletes a profile deletes those records first; so an empty link means ON DELETE SET NULL: the profile is gone.
-- Self records (privacy_notice, family_visibility, disclaimer) never carry a profile and are not matched.
create function app.delete_orphaned_consent_rows()
returns integer
language sql
volatile
security definer
set search_path = ''
as $$
  with gone as (delete from public.consent_records where kind in ('managed_adult', 'parental') and subject_profile_id is null returning 1)
  select count(*)::int from gone
$$;
revoke all on function app.delete_orphaned_consent_rows() from public, anon, authenticated;

-- once, at deploy; prints the count only
do $$
declare
  v_n integer := app.delete_orphaned_consent_rows();
begin
  raise notice 'STORY-088: orphaned consent records removed: %', v_n;
end
$$;

-- purge_account as in 20261221160000, with one line more
create or replace function public.purge_account(p_account uuid, p_now timestamptz default now())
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
    delete from public.consent_records where subject_profile_id = v_profile;   -- about this person, whoever recorded it: a handover (OD-031)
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
