// Shared by the slice 3 functions that act for a signed-in person (change-role, transfer-ownership, create-invite, list-invites, ...).
// The account is whoever the bearer token belongs to: Supabase Auth verifies the token (this code never decodes it) and only the user id
// is used, so no body field can name the actor. Responses carry fixed codes only; nothing here logs a request value.
import { fail, preflight, readJson } from './invite.ts';
import { AuthUnavailable, userIdOf } from './rest.ts';

export { dbCode, fail, preflight, readJson, reply } from './invite.ts';
export { rpc } from './rest.ts';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** The database codes the admin functions raise, and the HTTP status each one means. */
export const DB_STATUS: Record<string, number> = {
  not_found: 404,
  forbidden: 403,
  invalid_role: 400,
  invalid_target: 400,
  adult_not_confirmed: 400,
  handover_invalid: 409,
  under_18: 403,
  invalid_name: 400,
  invalid_date: 400,
  invalid_relationship: 400,
  consent_missing: 400,
  consent_outdated: 409,   // the text shown has been replaced: the app needs an update (STORY-110)
  rate_limited: 429,
  too_many_open_invites: 409,
  too_many_profiles: 409,
  invalid_email: 400,
  owner_must_transfer: 409,
  not_pending: 409,
  not_withdrawn: 409,
  undo_expired: 409,

  deployment_full: 409,
  invite_not_allowed: 403,
};

/** The verified account id of the caller, or null for no, malformed, expired or publishable-key-only bearer tokens. Throws AuthUnavailable when Auth cannot say. */
export async function callerId(req: Request): Promise<string | null> {
  const bearer = /^Bearer (\S+)$/.exec(req.headers.get('authorization') ?? '')?.[1];
  return bearer ? await userIdOf(bearer) : null;
}

/** The body when it is a JSON object whose keys are all in `allowed` and include every key in `required`; otherwise null. */
export async function strictBody(req: Request, required: string[], allowed: string[] = required): Promise<Record<string, unknown> | null> {
  const body = await readJson(req);
  if (!body) return null;
  const keys = Object.keys(body);
  if (!required.every((k) => keys.includes(k)) || !keys.every((k) => allowed.includes(k))) return null;
  return body;
}

/** Wraps a handler: OPTIONS, POST only, session check first (401, or 503 when Auth cannot answer), then the handler; any other thrown error is a bare 500. */
export function authedPost(handler: (userId: string, req: Request) => Promise<Response>): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method === 'OPTIONS') return preflight();
    if (req.method !== 'POST') return fail(405, 'method_not_allowed');
    try {
      const userId = await callerId(req);
      if (!userId) return fail(401, 'unauthorized');
      return await handler(userId, req);
    } catch (e) {
      return e instanceof AuthUnavailable ? fail(503, 'service_unavailable') : fail(500, 'server_error');
    }
  };
}

/** The HTTP status for a database code the functions know, else null. Object.hasOwn: a code such as "constructor" is not a status (security review I2). */
export const statusOf = (code: string | null): number | null => (code !== null && Object.hasOwn(DB_STATUS, code) ? DB_STATUS[code]! : null);

/** A real calendar date in strict YYYY-MM-DD form (31 February is not one), else null. */
export function isoDate(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? v : null;
}
