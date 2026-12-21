import { accountIdFromToken } from '@fhr/core';
import type { Services } from './App.tsx';

export type Role = 'owner' | 'caregiver' | 'member' | 'viewer';

/** The signed-in account's role, from the server (the membership row). Undefined when it cannot be read: callers then offer nothing owner-only (fail closed). */
export async function loadRole(s: Services): Promise<Role | undefined> {
  const token = await s.manager.getAccessToken();
  const fam = token ? await s.family.loadFamilyRows(token).catch(() => null) : null;
  const me = token ? accountIdFromToken(token) : null;
  const r = fam && fam.ok ? fam.memberships.find((m) => m.account_id === me)?.role : undefined;
  return r === 'owner' || r === 'caregiver' || r === 'member' || r === 'viewer' ? r : undefined;
}
