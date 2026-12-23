// STORY-088 on the device: what the app does when the user confirms "Delete my account", and what it shows at the next sign-in. Pure: the ports are given, nothing here reads a clock or the platform.
// The server decides everything (the dates, who may ask); the app only reacts to its answer, and wipes the cache and signs out here only after the server has said yes.

export type DeleteChannel = 'app' | 'web';
export type RequestOutcome =
  | { ok: true; requestedAt: string; cancelUntil: string; deleteBy: string; backupsGoneBy: string }
  | { ok: false; code: 'owner_must_transfer' | 'offline' | 'failed' }
  | { ok: false; code: 'managed_profiles_remain'; count: number };

export interface DeletionPorts {
  /** `my_deletion_status()`, asked when the request got no answer: the deletion may have been recorded all the same. */
  status?: () => Promise<(DeletionStatus & { requested_at?: string; backups_gone_by?: string }) | null>;
  /** The Edge Function request-account-deletion: its HTTP status and JSON body. A rejected promise is a network failure. */
  request: (channel: DeleteChannel) => Promise<{ status: number; body: unknown }>;
  /** Signs out on this device. */
  signOutHere: () => Promise<void>;
  /** Wipes the local encrypted cache (ADR-006). */
  wipeCache: () => Promise<void>;
}

const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const inFlight = new WeakMap<object, Promise<RequestOutcome>>();

async function run(ports: DeletionPorts, channel: DeleteChannel): Promise<RequestOutcome> {
  let answer: { status: number; body: unknown };
  try { answer = await ports.request(channel); } catch {
    // no answer (STORY-051): an open request that can be read counts as the server's yes; otherwise nothing is said about it and this device stays as it is
    const now = await ports.status?.().catch(() => null);
    if (!now || now.state === 'none') return { ok: false, code: 'offline' };
    answer = { status: 200, body: now };
  }
  const body = (answer.body ?? {}) as Record<string, unknown>;
  if (answer.status === 409 && body.error === 'owner_must_transfer') return { ok: false, code: 'owner_must_transfer' };
  if (answer.status === 409 && body.error === 'managed_profiles_remain') {
    return { ok: false, code: 'managed_profiles_remain', count: typeof body.count === 'number' && Number.isSafeInteger(body.count) && body.count >= 0 ? body.count : 0 };
  }
  if (answer.status !== 200 || !isDate(body.requested_at) || !isDate(body.cancel_until) || !isDate(body.delete_by) || !isDate(body.backups_gone_by)) return { ok: false, code: 'failed' };
  // the server has said yes: both are attempted, and one failing does not stop the other (the server already ended every session)
  await Promise.allSettled([ports.wipeCache(), ports.signOutHere()]);
  return { ok: true, requestedAt: body.requested_at, cancelUntil: body.cancel_until, deleteBy: body.delete_by, backupsGoneBy: body.backups_gone_by };
}

/** One request per tap: a second call while the first is running gets the first one's answer. */
export function requestAccountDeletion(ports: DeletionPorts, channel: DeleteChannel): Promise<RequestOutcome> {
  const running = inFlight.get(ports);
  if (running) return running;
  const p = run(ports, channel).finally(() => { inFlight.delete(ports); });
  inFlight.set(ports, p);
  return p;
}

export interface DeletionStatus { state: 'none' | 'cancellable' | 'locked'; delete_by?: string; cancel_until?: string }

/** The screen after a sign-in: 'family' (no request), 'pending' (under 7 days: "Keep my account?"), 'locked' (from day 8) or 'retry' (the status could not be read: never open the family on a guess). */
export function afterSignIn(status: DeletionStatus | null | undefined): 'family' | 'pending' | 'locked' | 'retry' {
  const s = status as { state?: unknown } | null | undefined;
  if (s === null || s === undefined || typeof s !== 'object' || Array.isArray(s)) return 'retry';
  return s.state === 'none' ? 'family' : s.state === 'cancellable' ? 'pending' : s.state === 'locked' ? 'locked' : 'retry';
}

/** Keeping the account is followed by the consent screens, never straight by the family: consent_records is append-only and the person agrees again. */
export const afterKeep = (): 'consent' => 'consent';

/** The last check of Calm Mode sits where "Delete my account" was: a second tap that arrives before this many ms have passed since the check appeared is a shaky double tap, not an answer. */
export const LAST_CHECK_HOLD_MS = 1000;
export const pressAllowed = (shownAtMs: number, nowMs: number, holdMs: number = LAST_CHECK_HOLD_MS): boolean => nowMs - shownAtMs >= holdMs;

/** "Keep my account" (STORY-088 AC12). With no answer, a status that now reads 'none' means it is kept; anything else stays 'offline', whose sentence says nothing about the change. */
export async function keepDeletedAccount(ports: { cancel: () => Promise<'ok' | 'offline' | 'failed'>; status: () => Promise<DeletionStatus | null> }): Promise<'ok' | 'offline' | 'failed'> {
  const r = await ports.cancel();
  if (r !== 'offline') return r;
  const now = await ports.status().catch(() => null);
  return now?.state === 'none' ? 'ok' : r;
}

/** Agreeing again after keeping the account. The server writes both consents together, so the privacy notice being live for the version sent means it was recorded. */
export async function agreeAgain<R extends { ok: true } | { ok: false; code: string }>(ports: { record: () => Promise<R>; consent: () => Promise<{ textVersion: string } | null> }, privacyVersion: string): Promise<R | { ok: true }> {
  const r = await ports.record();
  if (r.ok || r.code !== 'offline') return r;
  const now = await ports.consent().catch(() => null);
  return now?.textVersion === privacyVersion ? { ok: true } : r;
}
