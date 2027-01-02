import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { accountIdFromToken, buildFamily, todayInIndia, type FamilyApi, type PersonChoiceController, type Role, type RoleWord } from '@fhr/core';
import { CalmShell, type CalmTabName } from './CalmShell.tsx';
import { CalmTab } from './CalmTab.tsx';
import type { SidebarAccount } from './Sidebar.tsx';
import { PersonBar, PersonLoadState } from './person/PersonBar.tsx';
import { useOptionalPersonChoice } from './person/usePersonChoice.ts';
import { setReviewAccess } from './review/access.ts';
import { TrendsPage } from './trends/TrendsPage.tsx';
import { ValuesToCheckSlot } from './home/ValuesToCheckSlot.tsx';

/** The Calm shell with its three tabs for a signed-in person. It reads only the person's role (a Viewer is told to ask the family); the tabs hold their empty states until slice 5. */
export function CalmHost(p: { api: FamilyApi; token: () => Promise<string | null>; tab: CalmTabName; online: boolean; addReport?: ReactNode; addAnswered?: boolean; onOpenEmergency?: () => void; /** The person in the sidebar (STORY-121). */ account?: SidebarAccount | null; /** "Whose reports?" (S5-B4): the session's person choice. Without it the tabs draw no person button. */ choice?: PersonChoiceController }) {
  const { api, token: getToken } = p;
  const [state, setState] = useState<{ k: 'loading' } | { k: 'error' } | { k: 'ok'; role: RoleWord }>({ k: 'loading' });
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
  // Back online after a failed load: load again by itself, once per return (not in a loop while the server keeps failing).
  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && state.k === 'error') { setState({ k: 'loading' }); void load(); }
  }, [p.online, state.k, load]);
  const pc = useOptionalPersonChoice(p.choice);
  // what the Values to check card's counts say: "No results yet" is true only when there is no value at all
  const [emptyFor, setEmptyFor] = useState<string | null>(null);
  // the person on screen now: what was said about another one is not used
  const homePersonId = p.choice && pc?.status === 'ready' ? p.choice.resolve('home').personId : null;
  // No person content until the people and the stored choice have loaded (never the own person first and then a switch).
  const status = state.k === 'ok' && pc?.status === 'loading' ? 'loading' : state.k === 'ok' ? 'empty' : state.k === 'error' && !p.online ? 'offline' : state.k;
  if (p.tab === 'trends') {
    return (
      <CalmShell account={p.account ?? null} tab={p.tab} online={p.online} loadedPeople={pc?.status === 'ready'} personBar={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online} part="button" /> : undefined}>
        <TrendsPage look="calm" reportApi={p.api} choice={p.choice} token={getToken} online={p.online} addReport={p.addReport} notices={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online} part="notices" /> : undefined} />
      </CalmShell>
    );
  }
  return (
    <CalmShell account={p.account ?? null} tab={p.tab} online={p.online} loadedPeople={pc?.status === 'ready'} personBar={p.choice && p.tab !== undefined ? <PersonBar choice={p.choice} tab={p.tab} online={p.online} everyone part="button" /> : undefined}>
      <CalmTab choice={p.choice} addAnswered={p.addAnswered} review={(onCounts) => <ValuesToCheckSlot look="calm" choice={p.choice} token={getToken} online={p.online} onEmptyFor={setEmptyFor} onAnswered={onCounts} />} homeEmpty={!p.choice || (emptyFor !== null && emptyFor === homePersonId)} reports={p.choice ? { api, token: getToken, online: p.online, choice: p.choice } : undefined} tab={p.tab} addReport={p.addReport} onOpenEmergency={p.onOpenEmergency} notices={p.choice ? <PersonBar choice={p.choice} tab={p.tab} online={p.online} part="notices" /> : undefined} personState={p.choice && pc?.status === 'error' && state.k === 'ok' ? <PersonLoadState choice={p.choice} online={p.online} /> : undefined} status={status} role={state.k === 'ok' ? state.role : 'member'} onRetry={() => { setState({ k: 'loading' }); void load(); }} />
    </CalmShell>
  );
}
