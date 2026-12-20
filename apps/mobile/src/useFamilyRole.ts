import { useEffect, useState } from 'react';
import { accountIdFromToken, buildFamily, todayInIndia, type FamilyApi, type RoleWord } from '@fhr/core';

/** The signed-in person's role in the family, or null while unknown (loading, offline, failed). Read once when `active` turns on; used to show only the rows a role may use. */
export function useFamilyRole(api: FamilyApi, getToken: () => Promise<string | null>, active: boolean): RoleWord | null {
  const [role, setRole] = useState<RoleWord | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    void (async () => {
      const token = await getToken();
      const me = token ? accountIdFromToken(token) : null;
      const r = token && me ? await api.loadFamilyRows(token) : null;
      const fam = r && r.ok && me ? buildFamily(r, me, todayInIndia(new Date())) : null;
      if (live) setRole(fam ? fam.role : null);
    })().catch(() => { /* unknown role: the row stays hidden */ });
    return () => { live = false; };
  }, [api, getToken, active]);
  return role;
}
