// S5-A8 (security 5 and 6): who the upload flow may list, compare with the name on a report and name in the banner. The family comes from `buildFamily`, which does not know who is withdrawn; the withdrawn list is asked for
// whenever a managed person could be in it (as FamilyFlow does), and while it has not loaded the pool is closed (fail closed): nobody is compared and no banner is shown. Nothing here holds a report's text or a name from it.
import type { FamilyApi } from '../family-api.ts';
import { buildFamily, type FamilyView } from '../family-view.ts';
import { accountIdFromToken } from '../account-id.ts';
import { todayInIndia } from '../age.ts';
import { mayAddFor } from './confirm-form.ts';

export interface UploadFamily { fam: FamilyView; /** The withdrawn list could not be read: nobody is compared or named until it can. */ poolClosed: boolean }

export async function loadUploadFamily(api: FamilyApi, token: string): Promise<UploadFamily | null> {
  const me = accountIdFromToken(token);
  const r = me ? await api.loadFamilyRows(token) : null;
  if (!r || !r.ok || !me) return null;
  const built = buildFamily(r, me, todayInIndia(new Date()));
  if (!built) return null;
  const mayHaveWithdrawn = built.people.some((x) => !x.hasSignIn && !x.waiting);
  if (!mayHaveWithdrawn) return { fam: built, poolClosed: false };
  let gone: Awaited<ReturnType<FamilyApi['listWithdrawn']>> | null = null;
  try { gone = await api.listWithdrawn(token); } catch { gone = null; }
  if (!gone || !gone.ok) return { fam: built, poolClosed: true };
  const ids = new Set(gone.withdrawn.map((w) => w.profileId));
  return { fam: { ...built, people: built.people.map((x) => (ids.has(x.id) ? { ...x, withdrawn: true } : x)) }, poolClosed: false };
}

/** The people to list (withdrawn ones are never listed) and the ids the user may add for, which are the only ones compared and named; empty while the pool is closed. */
export function uploadPool(u: UploadFamily | null): { people: FamilyView['people']; allowedIds: string[]; onlyId: string | null } {
  if (!u) return { people: [], allowedIds: [], onlyId: null };
  const onlyId = u.fam.role === 'member' ? u.fam.ownProfileId : null;
  const people = [...u.fam.people.filter((x) => x.isYou && !x.withdrawn), ...u.fam.people.filter((x) => !x.isYou && !x.withdrawn)];
  const allowedIds = u.poolClosed ? [] : people.filter((x) => mayAddFor(x, onlyId)).map((x) => x.id);
  return { people, allowedIds, onlyId };
}
