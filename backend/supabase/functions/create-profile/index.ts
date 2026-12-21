// STORY-064 AC1-AC5, AC9-AC11 and STORY-092 AC2, AC4-AC7: a caregiver or the owner adds a person who has no login, with the consent record, in one
// transaction (public.create_managed_profile). Body exactly {group_id, full_name, date_of_birth, relationship, consent: {text_version, method, attested}};
// the consent keys are all optional but nothing else is allowed, at either level. The account is the verified session. The kind (adult or child) is
// decided in the database from the date of birth in India. 200 {profile_id, status: 'active' | 'waiting_for_approval'}. Codes only; nothing logged.
import { authedPost, dbCode, fail, isoDate, isUuid, reply, rpc, statusOf, strictBody } from '../_shared/authed.ts';
import { withErrorBoundary } from '../_shared/errors.ts';

const CONSENT_KEYS = ['text_version', 'method', 'attested'];

Deno.serve(withErrorBoundary(authedPost(async (userId, req) => {
  const body = await strictBody(req, ['group_id', 'full_name', 'date_of_birth', 'relationship', 'consent']);
  if (!body || !isUuid(body.group_id)) return fail(400, 'bad_request');
  const consent = body.consent;
  if (!consent || typeof consent !== 'object' || Array.isArray(consent) || !Object.keys(consent).every((k) => CONSENT_KEYS.includes(k))) return fail(400, 'bad_request');
  const c = consent as Record<string, unknown>;
  // anything of the wrong type goes to the database as null: it answers with the first problem in its fixed order
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  const { data, error } = await rpc<string>('create_managed_profile', {
    p_actor: userId,
    p_group_id: body.group_id,
    p_full_name: str(body.full_name),
    p_date_of_birth: isoDate(body.date_of_birth),
    p_relationship: str(body.relationship),
    p_text_version: str(c.text_version),
    p_method: str(c.method),
    p_attested: c.attested === true,
  });
  if (error || typeof data !== 'string') {
    const code = dbCode(error);
    const status = statusOf(code);
    return status && code ? fail(status, code) : fail(500, 'server_error');
  }
  const st = await rpc<string>('managed_profile_status', { p_profile: data });
  // never answer 'active' for a profile whose state could not be read (security review I13)
  if (st.error || (st.data !== 'active' && st.data !== 'waiting_for_approval')) return fail(500, 'server_error');
  return reply(200, { profile_id: data, status: st.data });
})));
