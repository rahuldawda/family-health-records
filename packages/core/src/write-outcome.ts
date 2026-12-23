import { loadEmergencyCard, saveEmergencyCard, validateEmergencyCard, type EmergencyCardPort, type SaveResult } from './insights/emergency-card.ts';
import type { FamilyApi, SaveAboutYouResult } from './family-api.ts';
import { isEighteenOrOver, todayInIndia } from './age.ts';

// STORY-051: a write that gets no answer may have been saved, so "it did not work" may be false. The state is read again and what is there is shown.
export type WriteOutcome =
  /** The change is there. */
  | 'done'
  /** It is not: the screen's failure sentence is true. */
  | 'failed'
  /** It could not be read: say nothing about the change. */
  | 'unread';

/** `answer` null: nothing was sent (no session). `isDone` null: what was read cannot tell. */
export async function writeOutcome<S>(answer: { ok: boolean; code?: string } | null, read: () => Promise<S | null>, isDone: (now: S) => boolean | null): Promise<WriteOutcome> {
  if (!answer) return 'failed';
  if (answer.ok) return 'done';
  if (answer.code !== 'offline') return 'failed';
  const now = await read().catch(() => null);
  const there = now === null ? null : isDone(now);
  return there === null ? 'unread' : there ? 'done' : 'failed';
}

/** `saveEmergencyCard`, and with no answer the card is read again. 'unread': it could not be read, so nothing is said about the save. */
export async function saveCardReadBack(port: EmergencyCardPort, profileId: string, input: unknown): Promise<SaveResult | { ok: false; code: 'unread' }> {
  const r = await saveEmergencyCard(port, profileId, input);
  if (r.ok || r.code !== 'offline') return r;
  const sent = validateEmergencyCard(input);
  let now;
  try { now = await loadEmergencyCard(port, profileId); } catch { return { ok: false, code: 'unread' }; }
  return sent.ok && JSON.stringify(now) === JSON.stringify(sent.value) ? { ok: true, card: sent.value } : r;
}

/**
 * `save-about-you`, and with no answer About you is read again. The server may not know this account any more (a lost "under 18" answer: it is already deleted), so "Try again" can never work:
 * with a date under 18 that is the refusal ('under_18'), otherwise 'gone', which claims nothing about why.
 */
export async function saveAboutReadBack(api: Pick<FamilyApi, 'saveAboutYou' | 'getAboutYou'>, token: string, v: { full_name: string; date_of_birth: string }): Promise<SaveAboutYouResult | { ok: false; status: number; code: 'unread' | 'gone' }> {
  const gone = (status: number) => (isEighteenOrOver(v.date_of_birth, todayInIndia(new Date())) ? { ok: false as const, status, code: 'gone' as const } : { ok: true as const, status: 'under_18' as const });
  // no token: nothing is sent, so the server's 401 to it is never taken for an account that is gone
  if (!token) return { ok: false, status: 0, code: 'offline' };
  const r = await api.saveAboutYou(token, v);
  if (!r.ok && r.status === 401) return gone(r.status);
  if (r.ok || r.code !== 'offline') return r;
  const now = await api.getAboutYou(token).catch(() => null);
  if (now && !now.ok && (now.status === 401 || now.status === 404)) return gone(now.status);
  if (!now || !now.ok) return { ok: false, status: 0, code: 'unread' };
  return now.about.confirmed ? { ok: true, status: 'saved' } : r;
}
