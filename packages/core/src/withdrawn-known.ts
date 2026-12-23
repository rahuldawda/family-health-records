// STORY-101: the last list of withdrawn profiles that could be read, so that a read that fails never draws a withdrawn person as a normal one. In memory only, per api client and per account:
// never saved, and another account never sees it. A screen that has no list shows its failed state.
import type { WithdrawalDates, WithdrawnProfile } from './family-api.ts';

const known = new WeakMap<object, { me: string; list: WithdrawnProfile[] }>();
const of = (api: object, me: string) => { const k = known.get(api); return k && k.me === me ? k : null; };

/** The list to draw after a read: the server's answer, else the last one it gave, else null (not known: draw no one). */
export function withdrawnAfterRead(api: object, me: string, read: { ok: true; withdrawn: WithdrawnProfile[] } | { ok: false }): WithdrawnProfile[] | null {
  if (!read.ok) return of(api, me)?.list ?? null;
  known.set(api, { me, list: read.withdrawn });
  return read.withdrawn;
}

/** This device has just withdrawn or undone: the kept list follows. Nothing is started here: one entry alone would not be a list. */
export function noteWithdrawn(api: object, me: string, profileId: string, dates: WithdrawalDates): void {
  const k = of(api, me);
  if (k) k.list = [...k.list.filter((w) => w.profileId !== profileId), { profileId, canUndo: false, ...dates }];
}
export function noteUndone(api: object, me: string, profileId: string): void {
  const k = of(api, me);
  if (k) k.list = k.list.filter((w) => w.profileId !== profileId);
}
