-- S5-B5 (STORY-090 AC2): the health-disclaimer acknowledgement. It is a consent_records row of kind 'disclaimer' (ADR-003; no new column), written by one function.
-- It is NOT consent: app.subject_has_consent and withdraw_my_consent look only at privacy_notice / family_visibility and are not touched here.
-- Security plan: docs/security/S5-B5-plan.md section 2. Forward-only.
--
-- Publishes the disclaimer text: docs/compliance/consent-texts/disclaimer-ca2e694a.md (consent.read.title|body|bold|cta, the CONSENT.md C6 wording), approved by compliance on
-- 21 Dec 2026 (docs/compliance/DISCLAIMER.md and the S5-B5 ruling, Decision 2). The version is the first 8 hex digits of that file's SHA-256 (consent-texts/README.md).
-- It has no placeholder, so README rule 6 does not stop it. published_at is the default (now()).
--
-- public.record_my_disclaimer_ack(p_text_version text) returns boolean
--   Acts on auth.uid() only (no account parameter); needs an accounts row, not a membership. granted_at is the server's now(), never a client value.
--   true: a record was written. false: the caller already has a disclaimer record with that exact text_version (nothing written).
--   42501 not_allowed: no signed-in caller, or no accounts row. P0001 disclaimer_version: null, empty, unknown, another kind's, older, future-dated or no published
--   version (the code only; the value is never in the message). Current = newest published_at <= now() of kind 'disclaimer', as record_my_consent_again.
insert into public.consent_text_versions (kind, text_version) values ('disclaimer', 'disclaimer-ca2e694a');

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
