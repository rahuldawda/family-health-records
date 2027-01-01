// STORY-096 AC4 and AC6: what an Edge Function answers, and logs, when a handler fails. A database error reaches the client as a status and a CODE only: the message, details and hint of
// a PostgreSQL error can hold record values ("duplicate key ... (full_name)=(...)"), so none of them is ever read into an answer or a log line. Pure: no Deno global, no console, no network.
// The table: 23505 and 23503 conflict 409. 23502, 23514, 22P02, 22001, 22003 and 22007 bad_request 400. 42501 forbidden 403. 40001 and 40P01 service_unavailable 503.
// P0001 (our own `raise exception 'owner_must_transfer'`): the message IS the code when it is one of OWN_CODES, status 409, else server_error. The answer carries the CORS headers of every other reply, so a browser can read the code. Everything else is server_error 500.
import { reply } from './cors.ts';
import { logHandlerFailure } from './log.ts';

const DB_TABLE: Record<string, { status: number; error: string }> = {
  '23505': { status: 409, error: 'conflict' }, '23503': { status: 409, error: 'conflict' },
  '23502': { status: 400, error: 'bad_request' }, '23514': { status: 400, error: 'bad_request' }, '22P02': { status: 400, error: 'bad_request' },
  '22001': { status: 400, error: 'bad_request' }, '22003': { status: 400, error: 'bad_request' }, '22007': { status: 400, error: 'bad_request' },
  '42501': { status: 403, error: 'forbidden' },
  '40001': { status: 503, error: 'service_unavailable' }, '40P01': { status: 503, error: 'service_unavailable' },
};
/** The codes our own `raise exception '<code>'` statements use (P0001), the keys of DB_STATUS in authed.ts and the words the migrations raise. Only these pass to a client and a log: any other P0001 text is `server_error`.
 *  A test reads the migrations and fails when one raises a word that is not here, so the list cannot drift. */
export const OWN_CODES: ReadonlySet<string> = new Set([
  'adult_not_confirmed', 'already_member', 'already_saved', 'append_only', 'bad_request', 'cancel_window_closed', 'changed_meanwhile', 'claim_expired', 'claim_mismatch', 'consent_missing', 'consent_outdated',
  'contact_tick_needed', 'date_of_birth_in_future', 'deletion_open', 'deployment_full', 'disclaimer_version', 'forbidden', 'handover_invalid', 'invalid_choice', 'invalid_date', 'invalid_doc_date', 'invalid_doc_type', 'invalid_doctor', 'invalid_email', 'invalid_lab', 'invalid_markers', 'invalid_name', 'invalid_page', 'invalid_range', 'invalid_unit',
  'invalid_now', 'invalid_provider', 'invalid_reason', 'invalid_relationship', 'invalid_role', 'invalid_target', 'invalid_transition', 'invalid_ui_mode', 'invalid_value', 'invite_expired', 'invite_not_allowed',
  'invite_unusable', 'invite_used', 'labels_not_system', 'managed_profiles_remain', 'method_not_allowed', 'move_failed', 'not_allowed', 'not_found', 'not_pending', 'not_withdrawn', 'owner_exists',
  'owner_must_transfer', 'rate_limited', 'reason_required', 'refusal_incomplete', 'refused', 'relationship_not_allowed', 'restore_expired', 'too_many_open_invites', 'too_many_profiles', 'unauthorized', 'under_18',
  'undo_expired', 'values_without_source',
]);
const SERVER_ERROR = { status: 500, body: { error: 'server_error' } } as const;

/** An OWN data property that is a string, or undefined. A getter, a proxy or an inherited property is never run or read. */
function ownString(e: unknown, key: string): string | undefined {
  try {
    if (typeof e !== 'object' || e === null) return undefined;
    const d = Object.getOwnPropertyDescriptor(e, key);
    return d && 'value' in d && typeof d.value === 'string' ? d.value : undefined;
  } catch {
    return undefined;
  }
}

export function errorResponseFor(err: unknown): { status: number; body: { error: string } } {
  const code = ownString(err, 'code');
  if (code === undefined) return { ...SERVER_ERROR, body: { ...SERVER_ERROR.body } };
  const hit = DB_TABLE[code];
  if (hit) return { status: hit.status, body: { error: hit.error } };
  if (code === 'P0001') {
    const message = ownString(err, 'message');
    if (message !== undefined && OWN_CODES.has(message)) return { status: 409, body: { error: message } };
  }
  return { ...SERVER_ERROR, body: { ...SERVER_ERROR.body } };
}

/** The net under every handler: a thrown or rejected error becomes `{ error: <code> }` and one `handler_failed` line with that code. A failing logger changes nothing. */
export function withErrorBoundary(
  handler: (req: Request) => Response | Promise<Response>,
  deps: { log?: (event: string, fields?: unknown) => void } = {},
): (req: Request) => Promise<Response> {
  return async (req) => {
    try {
      return await handler(req);
    } catch (e) {
      const { status, body } = errorResponseFor(e);
      try {
        if (deps.log) deps.log('handler_failed', { errorCode: body.error }); else logHandlerFailure(body.error);
      } catch { /* a failing logger never changes the answer */ }
      return reply(status, body);
    }
  };
}
