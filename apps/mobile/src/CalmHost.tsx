import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { accountIdFromToken, buildFamily, todayInIndia, type FamilyApi, type PersonChoiceController, type Role, type RoleWord } from '@fhr/core';
import { CalmShell, type CalmTabName } from './CalmShell.tsx';
import { CalmTab } from './CalmTab.tsx';
import { setReviewAccess } from './review/access.ts';
import { ValuesToCheckSlot } from './home/ValuesToCheckSlot.tsx';
import { forgetList } from './reports/hooks.ts';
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

/** The role last read for each sign-in (its person choice), so that Back from a report draws the tab's content at once. Nothing is kept on the phone. */
const roles = new WeakMap<object, RoleWord>();

/** The Calm shell with its three tabs for a signed-in person. It reads only the person's role (a Viewer is told to ask the family); the tabs hold their empty states until slice 5. */
export function CalmHost(p: { api: FamilyApi; token: () => Promise<string>; tab: CalmTabName; onTab: (t: CalmTabName) => void; /** Opens a report (S5-B9); `returnReport` is the one that was open, so focus goes back to its row. */ onOpenReport?: (documentId: string) => void; returnReport?: string | null; onReturned?: () => void; onSettings: () => void; online?: boolean; onOpenEmergency?: () => void; /** "Whose reports?" (S5-B4): the session's person choice. Without it the tabs draw no person button. */ choice?: PersonChoiceController; addReport?: { canAdd: boolean; unavailable?: boolean; onOpen: () => void; focusKey?: number } }) {
  const { api, token: getToken } = p;
  // Back from a report starts from the role already read, so the list and its scroll area are mounted together. React Native sends `onLayout` and runs `scrollTo` before new views are
  // mounted, and Android clamps a scroll to the content a ScrollView already has: a list added later to a scroll area that only held "Loading" lost the return to its row (STORY-025 AC-5).
  const [state, setState] = useState<HostState>(() => {
    const role = p.returnReport && p.choice ? roles.get(p.choice) : undefined;
    return role ? { k: 'ok', role } : { k: 'loading' };
  });
  const { choice } = p;
  const load = useCallback(async () => {
    const token = await getToken();
    const me = token ? accountIdFromToken(token) : null;
    const r = token && me ? await api.loadFamilyRows(token) : null;
    const fam = r && r.ok && me ? buildFamily(r, me, todayInIndia(new Date())) : null;
    if (fam) setReviewAccess({ role: fam.role as Role, ownPersonId: fam.people.find((x) => x.isYou)?.id ?? null }); // the card and Trends use this one read, none of their own
    if (fam && choice) roles.set(choice, fam.role);
    // The server answered and the reader may not see the family (401, 403, no membership): what was kept goes. No connection or a server fault leaves what is drawn.
    const refused = r !== null && (r.ok ? !fam : r.status >= 400 && r.status < 500);
    if (refused && choice) { roles.delete(choice); forgetList(choice); }
    setState((prev) => (fam ? { k: 'ok', role: fam.role } : prev.k === 'ok' && !refused ? prev : { k: 'error' }));
  }, [api, getToken, choice]);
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
        <Suspense fallback={null}><TrendsPage look="calm" family={api} reportApi={api} onLeave={() => p.onTab('home')} onOpenReports={() => p.onTab('reports')} choice={p.choice} token={getToken} addReport={p.addReport} online={p.online !== false} notices={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online !== false} calm part="notices" /> : undefined} /></Suspense>
      </CalmShell>
    );
  }
  return (
    <CalmShell
      tab={p.tab} onTab={p.onTab} onSettings={p.onSettings} online={p.online} offlineWords="page"
      loaded={p.choice ? <WhoseLoaded choice={p.choice} /> : undefined} personBar={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online !== false} calm everyone part="button" /> : undefined}
    >
      <CalmTab choice={p.choice} review={(onCounts) => <ValuesToCheckSlot look="calm" choice={p.choice} token={getToken} online={p.online !== false} onEmptyFor={setEmptyFor} onAnswered={onCounts} />} homeEmpty={!p.choice || (emptyFor !== null && emptyFor === homePersonId)} reports={p.choice && p.onOpenReport ? { api, token: getToken, online: p.online !== false, choice: p.choice, onOpenReport: p.onOpenReport, returnTo: p.returnReport ?? null, onReturned: p.onReturned } : undefined} tab={p.tab} onOpenEmergency={p.onOpenEmergency} notices={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online !== false} calm part="notices" /> : undefined} status={status} personState={p.choice && pc?.status === 'error' && state.k === 'ok' ? <PersonLoadState choice={p.choice} online={p.online !== false} calm /> : undefined} role={state.k === 'ok' ? state.role : 'member'} viewing="own" online={p.online} onRetry={() => { setState({ k: 'loading' }); void load(); }} addReport={p.addReport} />
    </CalmShell>
  );
}
