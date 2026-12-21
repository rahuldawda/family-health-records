import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { accountIdFromToken, buildFamily, todayInIndia, type FamilyApi, type RoleWord } from '@fhr/core';
import { CalmShell, type CalmTabName } from './CalmShell.tsx';
import { CalmTab } from './CalmTab.tsx';

/** The Calm shell with its three tabs for a signed-in person. It reads only the person's role (a Viewer is told to ask the family); the tabs hold their empty states until slice 5. */
export function CalmHost(p: { api: FamilyApi; token: () => Promise<string | null>; tab: CalmTabName; online: boolean; addReport?: ReactNode; onOpenEmergency?: () => void }) {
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
  // Back online after a failed load: load again by itself, once per return (not in a loop while the server keeps failing).
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && state.k === 'error') { setState({ k: 'loading' }); void load(); }
  }, [p.online, state.k, load]);
  const status = state.k === 'ok' ? 'empty' : state.k === 'error' && !p.online ? 'offline' : state.k;
  return (
    <CalmShell tab={p.tab} online={p.online}>
      <CalmTab tab={p.tab} addReport={p.addReport} onOpenEmergency={p.onOpenEmergency} status={status} role={state.k === 'ok' ? state.role : 'member'} onRetry={() => { setState({ k: 'loading' }); void load(); }} />
    </CalmShell>
  );
}
