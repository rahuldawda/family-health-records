import { useCallback, useEffect, useRef, useState } from 'react';
import { accountIdFromToken, buildFamily, todayInIndia, type FamilyApi, type RoleWord } from '@fhr/core';
import { CalmShell, type CalmTabName } from './CalmShell.tsx';
import { CalmTab } from './CalmTab.tsx';

type HostState = { k: 'loading' } | { k: 'error' } | { k: 'ok'; role: RoleWord };

/** True when the phone has just come back online and the last load failed: the host then loads again by itself. */
export function shouldReloadOnReconnect(wasOnline: boolean, online: boolean | undefined, state: HostState): boolean {
  return online !== false && !wasOnline && state.k === 'error';
}

/** What the tab shows: offline with nothing loaded is the "Nothing saved on this phone yet" state, not the load error. */
export function tabStatus(online: boolean | undefined, state: HostState): 'empty' | 'loading' | 'error' | 'offline' {
  if (state.k === 'ok') return 'empty';
  return state.k === 'error' && online === false ? 'offline' : state.k;
}

/** The Calm shell with its three tabs for a signed-in person. It reads only the person's role (a Viewer is told to ask the family); the tabs hold their empty states until slice 5. */
export function CalmHost(p: { api: FamilyApi; token: () => Promise<string>; tab: CalmTabName; onTab: (t: CalmTabName) => void; onSettings: () => void; online?: boolean; onOpenEmergency?: () => void; addReport?: { canAdd: boolean; onOpen: () => void } }) {
  const { api, token: getToken } = p;
  const [state, setState] = useState<HostState>({ k: 'loading' });
  const load = useCallback(async () => {
    const token = await getToken();
    const me = token ? accountIdFromToken(token) : null;
    const r = token && me ? await api.loadFamilyRows(token) : null;
    const fam = r && r.ok && me ? buildFamily(r, me, todayInIndia(new Date())) : null;
    setState(fam ? { k: 'ok', role: fam.role } : { k: 'error' });
  }, [api, getToken]);
  // Loads once when the shell opens; the first state is "loading".
  useEffect(() => { void load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect
  // Back online after a failed load: load again by itself, so the person does not have to find Try again.
  const wasOnline = useRef(true);
  useEffect(() => {
    if (shouldReloadOnReconnect(wasOnline.current, p.online, state)) { setState({ k: 'loading' }); void load(); }
    wasOnline.current = p.online !== false;
  }, [p.online, state, load]);
  // Nothing is saved on the phone until STORY-080 builds the offline cache, so offline with nothing loaded says so (no load error, no Try again)
  // and the banner says the page needs a connection. When STORY-080 lands: drop `offlineWords="page"` (the banner returns to "Showing what is saved
  // on this phone.") and show the cached rows here instead of 'offline'.
  return (
    <CalmShell tab={p.tab} onTab={p.onTab} onSettings={p.onSettings} online={p.online} offlineWords="page">
      <CalmTab tab={p.tab} status={tabStatus(p.online, state)} role={state.k === 'ok' ? state.role : 'member'} viewing="own" online={p.online} onOpenEmergency={p.onOpenEmergency} onRetry={() => { setState({ k: 'loading' }); void load(); }} addReport={p.addReport} />
    </CalmShell>
  );
}
