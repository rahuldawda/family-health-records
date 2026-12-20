import { useCallback, useEffect, useState } from 'react';
import { accountIdFromToken, buildFamily, todayInIndia, type FamilyApi, type RoleWord } from '@fhr/core';
import { CalmShell, type CalmTabName } from './CalmShell.tsx';
import { CalmTab } from './CalmTab.tsx';

/** The Calm shell with its three tabs for a signed-in person. It reads only the person's role (a Viewer is told to ask the family); the tabs hold their empty states until slice 5. */
export function CalmHost(p: { api: FamilyApi; token: () => Promise<string>; tab: CalmTabName; onTab: (t: CalmTabName) => void; onSettings: () => void; online?: boolean }) {
  const { api, token: getToken } = p;
  const [state, setState] = useState<{ k: 'loading' } | { k: 'error' } | { k: 'ok'; role: RoleWord }>({ k: 'loading' });
  const load = useCallback(async () => {
    const token = await getToken();
    const me = token ? accountIdFromToken(token) : null;
    const r = token && me ? await api.loadFamilyRows(token) : null;
    const fam = r && r.ok && me ? buildFamily(r, me, todayInIndia(new Date())) : null;
    setState(fam ? { k: 'ok', role: fam.role } : { k: 'error' });
  }, [api, getToken]);
  // Loads once when the shell opens; the first state is "loading".
  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect
  return (
    <CalmShell tab={p.tab} onTab={p.onTab} onSettings={p.onSettings} online={p.online}>
      <CalmTab tab={p.tab} status={state.k === 'ok' ? 'empty' : state.k} role={state.k === 'ok' ? state.role : 'member'} viewing="own" online={p.online} onRetry={() => { setState({ k: 'loading' }); void load(); }} />
    </CalmShell>
  );
}
