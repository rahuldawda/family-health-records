import { useEffect, useState } from 'react';
import { dropHeld } from './check/held.ts';
import { accountIdFromToken, buildFamily, countsAfterAnswer, mayAnswerFor, todayInIndia, type FamilyApi, type Role } from '@fhr/core';

// Who may check values for whom, kept in memory: the role of the signed-in account and the person that is their own. Nothing is stored. Until it is known, nobody may answer (fail closed).
interface Access { role: Role | null; ownPersonId: string | null }
let access: Access = { role: null, ownPersonId: null };
let target: { personId: string | null; documentId: string | null } = { personId: null, documentId: null };
let opener: ((fromHome: boolean) => void) | null = null;
const listeners = new Set<() => void>();
/** The Home card's counts, per person: a tab change does not read them again, and each answer the server accepts moves them at once (OD-046). */
const countsCache = new Map<string, { waiting: number; checked: number }>();
export const cachedCounts = (personId: string): { waiting: number; checked: number } | undefined => countsCache.get(personId);
export const cacheCounts = (personId: string, c: { waiting: number; checked: number }): void => { countsCache.set(personId, c); };
export const countAnswered = (personId: string, answer: 'confirmed' | 'rejected'): void => { const c = countsCache.get(personId); if (c) countsCache.set(personId, countsAfterAnswer(c, answer)); };
export function setReviewAccess(a: Access): void { access = a; for (const l of [...listeners]) l(); }
export const clearReviewAccess = (): void => { access = { role: null, ownPersonId: null }; countsCache.clear(); target = { personId: null, documentId: null }; dropHeld(); };

/** The same rule as `review-start`: the owner and a caregiver for any person, a member for their own person, a viewer never. */
export const mayAnswer = (personId: string): boolean => mayAnswerFor(access.role, personId, access.ownPersonId);
export const reviewTarget = (): { personId: string | null; documentId: string | null } => target;
/** The app root registers how the review screens open (it owns the screen state). */
export function registerReviewOpener(open: ((fromHome: boolean) => void) | null): void { opener = open; }
/** The one entry into Values to check (VR-1) for a person; with a report, VR-2 starts at that report's first waiting value. Screens that own a "Check them" line call this. */
export function openValuesToCheck(personId: string, documentId?: string, backToHome = false): void {
  target = { personId, documentId: documentId ?? null };
  opener?.(backToHome);
}

/** Reads the role once when `active` and shares it with `mayAnswer`. Returns the role, 'loading', or null when it could not be read. */
export function useReviewAccess(api: FamilyApi | undefined, getToken: (() => Promise<string | null>) | undefined, active = true): Role | 'loading' | null {
  const [state, setState] = useState<Role | 'loading' | null>(access.role ?? 'loading');
  useEffect(() => {
    const on = () => setState(access.role ?? 'loading');
    listeners.add(on);
    return () => { listeners.delete(on); };
  }, []);
  useEffect(() => {
    if (!api || !getToken || !active || access.role) return; // the role is read once per sign-in, not on every tab change
    let live = true;
    void (async () => {
      const token = await getToken();
      const me = token ? accountIdFromToken(token) : null;
      const r = token && me ? await api.loadFamilyRows(token) : null;
      const fam = r && r.ok && me ? buildFamily(r, me, todayInIndia(new Date())) : null;
      if (!live) return;
      if (fam) { setReviewAccess({ role: fam.role as Role, ownPersonId: fam.people.find((p) => p.isYou)?.id ?? null }); setState(fam.role as Role); } else setState(null);
    })().catch(() => { if (live) setState(null); });
    return () => { live = false; };
  }, [api, getToken, active]);
  return state;
}
