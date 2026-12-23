-- STORY-110 (server part; AC2, 3, 5, 9, 10): ask people to agree again when the privacy or family-visibility text changes (OD-032). Forward-only.
-- Working rule PR-Q1 A: every new published version of privacy_notice and family_visibility needs agreement. Current = the newest published_at of its kind that is not in the future.
-- PR-Q2 B is NOT built: nobody's records are hidden for not having agreed to the newer text. app.subject_has_consent still asks for a live record of each kind, whatever its version.
--
-- 1. record_my_consent_again now writes a record for a kind when the caller has no live record of it AT THE CURRENT VERSION (before: no live record at all). One new record per changed text;
--    earlier records are neither changed nor withdrawn. A published but replaced version is consent_outdated, one never published consent_missing. Everything else is as in 20261221160000 (STORY-088 AC12).
-- 2. Because it can now write while an older consent is live, a deletion request or a withdrawal running at the same moment could miss the new record and leave it live (AC9, AC10).
--    request_account_deletion and withdraw_my_consent now lock the caller's membership row first, the lock record_my_consent_again already takes, so the three run one after another.
--    Their bodies are otherwise those of 20261221160000 and 20261219130100.
-- 3. my_consent_state: the read the apps need for AC1, 6, 7 and 8. Clients cannot read consent_text_versions, and still cannot.

-- The ONE rule for every server path that takes a text version from an app (record_my_consent_again, redeem_invite, create_managed_profile, undo_managed_consent_withdrawal):
-- consent_missing when a version was never published for its kind (unknown, the other kind, empty, null or dated in the future), else consent_outdated when it was published
-- and has since been replaced (the app is older than the text), else nothing. All "missing" checks come first. Current = the newest published_at of its kind that is not in the future.
create function app.require_current_consent_text(p_kinds text[], p_versions text[])
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (select 1 from unnest(p_kinds, p_versions) as w (kind, version)
              where not exists (select 1 from public.consent_text_versions t where t.kind = w.kind and t.text_version = w.version and t.published_at <= now())) then
    raise exception 'consent_missing' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(p_kinds, p_versions) as w (kind, version)
              where w.version is distinct from (select t.text_version from public.consent_text_versions t where t.kind = w.kind and t.published_at <= now() order by t.published_at desc, t.text_version desc limit 1)) then
    raise exception 'consent_outdated' using errcode = 'P0001';
  end if;
end
$$;
revoke all on function app.require_current_consent_text(text[], text[]) from public, anon, authenticated;

create or replace function public.record_my_consent_again(p_privacy_text_version text, p_family_text_version text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_wrote   boolean := false;
  v_kind    text;
  v_version text;
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  -- the caller's membership row is locked first: two calls at once queue here, so the second sees the first's records and writes nothing (security review: no duplicate live records)
  perform 1 from public.memberships m where m.account_id = v_uid for update;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.deletion_requests r where r.account_id = v_uid and r.completed_at is null and r.cancelled_at is null) then raise exception 'deletion_open' using errcode = 'P0001'; end if;
  perform app.require_current_consent_text(array['privacy_notice', 'family_visibility'], array[p_privacy_text_version, p_family_text_version]);
  for v_kind, v_version in select * from (values ('privacy_notice', p_privacy_text_version), ('family_visibility', p_family_text_version)) k (kind, version) loop
    if not exists (select 1 from public.consent_records c where c.account_id = v_uid and c.kind = v_kind and c.subject_profile_id is null and c.withdrawn_at is null and c.text_version = v_version) then
      insert into public.consent_records (account_id, kind, capacity, text_version, method) values (v_uid, v_kind, 'self', v_version, 'button');
      v_wrote := true;
    end if;
  end loop;
  return v_wrote;
end
$$;
revoke all on function public.record_my_consent_again(text, text) from public, anon;
grant execute on function public.record_my_consent_again(text, text) to authenticated;

create or replace function public.request_account_deletion(p_channel text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_req   public.deletion_requests%rowtype;
  v_group uuid;
  v_n     integer;
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_channel is null or p_channel not in ('app', 'web') then raise exception 'bad_request' using errcode = 'P0001'; end if;
  -- waits for a record_my_consent_again of this account that is under way, so the withdrawal below sees what it wrote (STORY-110 AC9)
  perform 1 from public.memberships m where m.account_id = v_uid for update;
  select * into v_req from public.deletion_requests r where r.account_id = v_uid and r.completed_at is null and r.cancelled_at is null;
  if not found then
    select m.group_id into v_group from public.memberships m where m.account_id = v_uid and m.role = 'owner';
    if v_group is not null then
      if exists (select 1 from public.memberships m where m.group_id = v_group and m.account_id <> v_uid) then raise exception 'owner_must_transfer' using errcode = 'P0001'; end if;
      select count(*)::int into v_n from public.profiles p
       where p.group_id = v_group and p.account_id is null
         and exists (select 1 from public.consent_records c where c.subject_profile_id = p.id and c.kind in ('managed_adult', 'parental') and c.withdrawn_at is null);
      if v_n > 0 then raise exception 'managed_profiles_remain' using errcode = 'P0001', detail = v_n::text; end if;
    end if;
    update public.consent_records set withdrawn_at = now()
     where account_id = v_uid and kind in ('privacy_notice', 'family_visibility') and withdrawn_at is null;
    insert into public.deletion_requests (account_id, requested_at, due_by, channel) values (v_uid, now(), now() + interval '30 days', p_channel) returning * into v_req;
  end if;
  -- signed out on every device: the sessions and their refresh tokens go (writing auth.* from this function is the assumption of the under-18 refusal too; UNVERIFIED on hosted, fallback: the Auth Admin API)
  delete from auth.refresh_tokens where user_id::text = v_uid::text;
  delete from auth.sessions where user_id = v_uid;                   -- the access token in hand stops working with its session (security review L-62-3)
  return jsonb_build_object('requested_at', v_req.requested_at, 'cancel_until', v_req.requested_at + interval '7 days',
                            'delete_by', v_req.requested_at + interval '23 days', 'backups_gone_by', v_req.requested_at + interval '30 days');
end
$$;
revoke all on function public.request_account_deletion(text) from public, anon;
grant execute on function public.request_account_deletion(text) to authenticated;

create or replace function public.withdraw_my_consent()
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
  -- as above: a record being written by record_my_consent_again is withdrawn too (STORY-110 AC9)
  perform 1 from public.memberships m where m.account_id = v_uid for update;
  -- an owner with other members must hand the family over first (OD-010)
  if exists (select 1 from public.memberships m
              where m.account_id = v_uid and m.role = 'owner'
                and exists (select 1 from public.memberships o where o.group_id = m.group_id and o.account_id <> v_uid)) then
    raise exception 'owner_must_transfer' using errcode = 'P0001';
  end if;
  -- withdrawn_at is never before granted_at, whatever clock granted it
  update public.consent_records
     set withdrawn_at = greatest(now(), granted_at)
   where account_id = v_uid and kind in ('privacy_notice', 'family_visibility') and withdrawn_at is null;
end
$$;
revoke all on function public.withdraw_my_consent() from public, anon;
grant execute on function public.withdraw_my_consent() to authenticated;

-- What the caller still has to agree to. Acts on auth.uid() only; reads, never writes. The arguments are the versions this app build shows.
-- For each of privacy_notice and family_visibility:
--   needs_agreement  true when the caller is a member with no open deletion request, a current version is published, and the caller has no live record of it.
--                    (False for everyone who record_my_consent_again would refuse: there is nothing for the app to ask.)
--   app_text         what the build's version is: 'current', 'older' (published, not current: the app needs an update, AC7) or 'unpublished' (unknown, or dated in the future, AC8).
--   family_can_see   (top level) true only while a live earlier agreement lets the family read the caller's records: the caller is a member and app.subject_has_consent holds, the rule the row-level
--                    security policies use. The screen may say "your family can still see your reports" only when it is true (STORY-110 AC13): false after "Keep my account", after a withdrawal and
--                    for somebody who never agreed.
--   withdrew_before  (top level) true when the caller has privacy_notice or family_visibility records of their own and none of them is live: after "Keep my account" or another withdrawal.
--                    False with a live older agreement and for somebody who never agreed. The title "We changed our privacy policy" is not shown when it is true (design contract 5).
-- The app's rule: nothing needs agreement, show nothing. Both app_text 'current', ask. Otherwise, any 'older', say the app needs an update; else ask nothing yet.
-- Both must be 'current' before asking, because record_my_consent_again takes both current versions, also for the text that did not change.
create function public.my_consent_state(p_privacy_text_version text, p_family_text_version text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_askable boolean;
  v_kind    text;
  v_app     text;
  v_current text;
  v_out     jsonb;
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  v_out := jsonb_build_object('family_can_see', exists (select 1 from public.memberships m where m.account_id = v_uid) and app.subject_has_consent(v_uid),
    'withdrew_before', coalesce((select bool_and(c.withdrawn_at is not null) from public.consent_records c
                                  where c.account_id = v_uid and c.subject_profile_id is null and c.kind in ('privacy_notice', 'family_visibility')), false));
  v_askable := exists (select 1 from public.memberships m where m.account_id = v_uid)
    and not exists (select 1 from public.deletion_requests r where r.account_id = v_uid and r.completed_at is null and r.cancelled_at is null);
  for v_kind, v_app in select * from (values ('privacy_notice', p_privacy_text_version), ('family_visibility', p_family_text_version)) k (kind, version) loop
    select t.text_version into v_current from public.consent_text_versions t where t.kind = v_kind and t.published_at <= now() order by t.published_at desc, t.text_version desc limit 1;
    v_out := v_out || jsonb_build_object(v_kind, jsonb_build_object(
      'needs_agreement', v_askable and v_current is not null and not exists (
        select 1 from public.consent_records c where c.account_id = v_uid and c.kind = v_kind and c.subject_profile_id is null and c.withdrawn_at is null and c.text_version = v_current),
      'app_text', case
        when v_app is not distinct from v_current and v_app is not null then 'current'
        when exists (select 1 from public.consent_text_versions t where t.kind = v_kind and t.text_version = v_app and t.published_at <= now()) then 'older'
        else 'unpublished' end));
  end loop;
  return v_out;
end
$$;
revoke all on function public.my_consent_state(text, text) from public, anon;
grant execute on function public.my_consent_state(text, text) to authenticated;
