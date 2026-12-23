import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { accountIdFromToken, buildFamily, todayInIndia, type FamilyApi, type PersonChoiceController, type Role, type RoleWord } from '@fhr/core';
import { CalmShell, type CalmTabName } from './CalmShell.tsx';
import { CalmTab } from './CalmTab.tsx';
import { setReviewAccess } from './review/access.ts';
import { ValuesToCheckSlot } from './home/ValuesToCheckSlot.tsx';
import { PersonBar, PersonLoadState, WhoseLoaded } from './person/PersonBar.tsx';
import { useOptionalPersonChoice } from './person/usePersonChoice.ts';
// loaded only when the Trends tab opens: the chart's drawing library (react-native-svg) is not read for the other tabs
const TrendsPage = lazy(async () => ({ default: (await import('./trends/TrendsPage.tsx')).TrendsPage }));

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
export function CalmHost(p: { api: FamilyApi; token: () => Promise<string>; tab: CalmTabName; onTab: (t: CalmTabName) => void; onSettings: () => void; online?: boolean; onOpenEmergency?: () => void; /** "Whose reports?" (S5-B4): the session's person choice. Without it the tabs draw no person button. */ choice?: PersonChoiceController; addReport?: { canAdd: boolean; unavailable?: boolean; onOpen: () => void; focusKey?: number } }) {
  const { api, token: getToken } = p;
  const [state, setState] = useState<HostState>({ k: 'loading' });
  const load = useCallback(async () => {
    const token = await getToken();
    const me = token ? accountIdFromToken(token) : null;
    const r = token && me ? await api.loadFamilyRows(token) : null;
    const fam = r && r.ok && me ? buildFamily(r, me, todayInIndia(new Date())) : null;
    if (fam) setReviewAccess({ role: fam.role as Role, ownPersonId: fam.people.find((x) => x.isYou)?.id ?? null }); // the card and Trends use this one read, none of their own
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
  const pc = useOptionalPersonChoice(p.choice);
  // what the Values to check card's counts say: "No results yet" is true only when there is no value at all
  const [emptyFor, setEmptyFor] = useState<string | null>(null);
  // the person on screen now: what was said about another one is not used
  const homePersonId = p.choice && pc?.status === 'ready' ? p.choice.resolve('home').personId : null;
  // No person content until the people and the stored choice have loaded (never the own person first and then a switch).
  const status = tabStatus(p.online, state) === 'empty' && pc?.status === 'loading' ? 'loading' : tabStatus(p.online, state);
  // Nothing is saved on the phone until STORY-080 builds the offline cache, so offline with nothing loaded says so (no load error, no Try again)
  // and the banner says the page needs a connection. When STORY-080 lands: drop `offlineWords="page"` (the banner returns to "Showing what is saved
  // on this phone.") and show the cached rows here instead of 'offline'.
  if (p.tab === 'trends') {
    return (
      <CalmShell
        tab={p.tab} onTab={p.onTab} onSettings={p.onSettings} online={p.online} offlineWords="page"
        loaded={p.choice ? <WhoseLoaded choice={p.choice} /> : undefined} personBar={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online !== false} calm part="button" /> : undefined}
      >
        <Suspense fallback={null}><TrendsPage look="calm" choice={p.choice} token={getToken} addReport={p.addReport} online={p.online !== false} notices={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online !== false} calm part="notices" /> : undefined} /></Suspense>
      </CalmShell>
    );
  }
  return (
    <CalmShell
      tab={p.tab} onTab={p.onTab} onSettings={p.onSettings} online={p.online} offlineWords="page"
      loaded={p.choice ? <WhoseLoaded choice={p.choice} /> : undefined} personBar={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online !== false} calm part="button" /> : undefined}
    >
      <CalmTab tab={p.tab} review={<ValuesToCheckSlot look="calm" choice={p.choice} token={p.token} online={p.online !== false} onEmptyFor={setEmptyFor} />} homeEmpty={!p.choice || (emptyFor !== null && emptyFor === homePersonId)} onOpenEmergency={p.onOpenEmergency} notices={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online !== false} calm part="notices" /> : undefined} status={status} personState={p.choice && pc?.status === 'error' && state.k === 'ok' ? <PersonLoadState choice={p.choice} online={p.online !== false} calm /> : undefined} role={state.k === 'ok' ? state.role : 'member'} viewing="own" online={p.online} onRetry={() => { setState({ k: 'loading' }); void load(); }} addReport={p.addReport} />
    </CalmShell>
  );
}
