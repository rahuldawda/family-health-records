import { useEffect, useState } from 'react';
import { accountIdFromToken, buildFamily, todayInIndia, type FamilyApi, type RoleWord } from '@fhr/core';

/** The signed-in person's role in the family: 'loading' until the read settles, then the role, or null when it could not be read (offline, failed). Read once when `active` turns on; used to show only the rows a role may use, and to keep the list from moving once the role is known. */
export function useFamilyRole(api: FamilyApi, getToken: () => Promise<string | null>, active: boolean): RoleWord | 'loading' | null {
  const [role, setRole] = useState<RoleWord | 'loading' | null>('loading');
  useEffect(() => {
    if (!active) return;
    let live = true;
    setRole('loading'); // eslint-disable-line react-hooks/set-state-in-effect
    void (async () => {
      const token = await getToken();
      const me = token ? accountIdFromToken(token) : null;
      const r = token && me ? await api.loadFamilyRows(token) : null;
      const fam = r && r.ok && me ? buildFamily(r, me, todayInIndia(new Date())) : null;
      if (live) setRole(fam ? fam.role : null);
    })().catch(() => { if (live) setRole(null); /* unknown role: the row stays hidden */ });
    return () => { live = false; };
  }, [api, getToken, active]);
  return role;
}
