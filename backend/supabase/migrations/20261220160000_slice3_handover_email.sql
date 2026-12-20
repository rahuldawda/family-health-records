-- Slice 3, R13 (security review of PR 4 and 5): a handover invite is bound to the email of the person it is for, so a link that reaches someone else
-- cannot be used to take over the profile. The owner types the person's email when making the invite; the Edge Function stores only a KEYED hash
-- (HMAC-SHA256 with RATE_LIMIT_HMAC_KEY, prefix 'handover-email:', over lower(trim(email))) and never the email. prepare-invite compares the hash of
-- the email Google verified; a mismatch is answered as invite_unusable. Only handover invites hold a hash; ordinary invites stay free of any email.
-- No existing function signature changes: create_invite, prepare_invite_claim and redeem_invite are as before (the protected tests pin them).

alter table public.invites
  add column handover_email_hmac bytea check (octet_length(handover_email_hmac) = 32),
  add constraint invites_handover_email_only_for_handover check (handover_email_hmac is null or claim_profile_id is not null);

-- The hash is not needed once the invite is used or refused: it is cleared by whatever path sets used_at or refused_reason (redeem_invite, the under-18
-- refusal), and when claim_profile_id becomes null (deleting the profile fires the foreign key's on delete set null, which must pass the check above), and, for an invite nobody used, by clear_expired_handover_emails below.
create function app.invites_clear_handover_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.handover_email_hmac := null;
  return new;
end
$$;
revoke all on function app.invites_clear_handover_email() from public, anon, authenticated;
create trigger invites_clear_handover_email before update on public.invites
  for each row when (new.handover_email_hmac is not null and (new.used_at is not null or new.refused_reason is not null or new.claim_profile_id is null))
  execute function app.invites_clear_handover_email();

-- A handover invite: everything create_invite checks (same order, same errors, same limits, same audit entry), for a profile that must be given,
-- plus the email hash (32 bytes, else invalid_email). One transaction: if any step fails nothing is written.
create function public.create_handover_invite(
  p_actor            uuid,
  p_group_id         uuid,
  p_token_hash       bytea,
  p_role             text,
  p_adult_confirmed  boolean,
  p_claim_profile_id uuid,
  p_email_hmac       bytea,
  p_now              timestamptz default now()
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_claim_profile_id is null then raise exception 'handover_invalid' using errcode = 'P0001'; end if;
  v_id := public.create_invite(p_actor, p_group_id, p_token_hash, p_role, p_adult_confirmed, p_claim_profile_id, p_now);
  if p_email_hmac is null or octet_length(p_email_hmac) <> 32 then raise exception 'invalid_email' using errcode = 'P0001'; end if;
  update public.invites set handover_email_hmac = p_email_hmac where id = v_id;
  return v_id;
end
$$;
revoke all on function public.create_handover_invite(uuid, uuid, bytea, text, boolean, uuid, bytea, timestamptz) from public, anon, authenticated;
grant execute on function public.create_handover_invite(uuid, uuid, bytea, text, boolean, uuid, bytea, timestamptz) to service_role;

-- prepare-invite asks this before it writes a claim: true when the invite holds no email hash (every ordinary invite) or the hash is the one given.
-- A null or malformed hash never matches a bound invite. An unknown token answers true: prepare_invite_claim then reports the invite as unusable itself, so this adds no hint.
create function public.invite_email_matches(p_token_hash bytea, p_email_hmac bytea)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- an unbound invite: true; a bound one: only an exact 32-byte match (a null or short hash is no match, never null); an unknown token: true
  select coalesce((select case when i.handover_email_hmac is null then true
                               else coalesce(p_email_hmac is not null and octet_length(p_email_hmac) = 32 and i.handover_email_hmac = p_email_hmac, false) end
                     from public.invites i where i.token_hash = p_token_hash), true)
$$;
revoke all on function public.invite_email_matches(bytea, bytea) from public, anon, authenticated;
grant execute on function public.invite_email_matches(bytea, bytea) to service_role;

-- Nightly: an invite that expired unused no longer needs its hash. Same shape and clock guard as the other purges; returns how many were cleared.
create function public.clear_expired_handover_emails(p_now timestamptz default now())
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_cleared integer;
begin
  if p_now is null or p_now > now() + interval '5 minutes' then raise exception 'invalid_now' using errcode = 'P0001'; end if;
  update public.invites set handover_email_hmac = null where handover_email_hmac is not null and expires_at <= p_now;
  get diagnostics v_cleared = row_count;
  return v_cleared;
end
$$;
revoke all on function public.clear_expired_handover_emails(timestamptz) from public, anon, authenticated;
grant execute on function public.clear_expired_handover_emails(timestamptz) to service_role;
