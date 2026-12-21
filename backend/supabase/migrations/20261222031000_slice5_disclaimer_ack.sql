-- S5-B5 (STORY-090 AC2): the health-disclaimer acknowledgement. It is a consent_records row of kind 'disclaimer' (ADR-003; no new column), written by one function.
-- It is NOT consent: app.subject_has_consent and withdraw_my_consent look only at privacy_notice / family_visibility and are not touched here.
-- Security plan: docs/security/S5-B5-plan.md section 2. Forward-only.
--
-- No text version is published by this migration. The disclaimer wording is not yet a file in docs/compliance/consent-texts/ with its hash (README rule 6: nothing is
-- published from a draft), so until a later migration inserts the ('disclaimer', '<label>-<hash>') row the function refuses every version: it fails closed.
--
-- public.record_my_disclaimer_ack(p_text_version text) returns boolean
--   Acts on auth.uid() only (no account parameter); needs an accounts row, not a membership. granted_at is the server's now(), never a client value.
--   true: a record was written. false: the caller already has a disclaimer record with that exact text_version (nothing written).
--   42501 not_allowed: no signed-in caller, or no accounts row. P0001 disclaimer_version: null, empty, unknown, another kind's, older, future-dated or no published
--   version (the code only; the value is never in the message). Current = newest published_at <= now() of kind 'disclaimer', as record_my_consent_again.
create function public.record_my_disclaimer_ack(p_text_version text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  -- the caller's accounts row is locked first: two taps at once queue here, so the second sees the first's record and writes nothing
  perform 1 from public.accounts a where a.id = v_uid for update;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_text_version is null or p_text_version is distinct from (
       select t.text_version from public.consent_text_versions t
       where t.kind = 'disclaimer' and t.published_at <= now()
       order by t.published_at desc, t.text_version desc limit 1) then
    raise exception 'disclaimer_version' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.consent_records c where c.account_id = v_uid and c.kind = 'disclaimer' and c.text_version = p_text_version) then
    return false;
  end if;
  insert into public.consent_records (account_id, kind, capacity, text_version, method) values (v_uid, 'disclaimer', 'self', p_text_version, 'button');
  return true;
end
$$;
revoke all on function public.record_my_disclaimer_ack(text) from public, anon;
grant execute on function public.record_my_disclaimer_ack(text) to authenticated;
