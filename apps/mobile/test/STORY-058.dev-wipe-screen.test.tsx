// STORY-058 (developer tests; security L2): what is on screen while the saved copy is wiped on the way out of the account. The saved-copy Home stays until the screen changes: were the saved-copy
// mode ended first, the normal Home would be drawn for that moment and would ask the server for the people.
// The real AppRoot and @fhr/core run. The repo has no React renderer that runs effects, so React's hooks are plain cells here and every screen and native module is a named stand-in: what is
// checked is which screen AppRoot hands to React, not how that screen looks.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const ME = '00000000-0000-4000-8000-000000000001';
  const rt = { cells: [] as unknown[], at: 0, dirty: false, effects: [] as (() => void)[] };
  /** A module of components: each export is a function that only carries its name. */
  const stubs = (...names: string[]) => Object.fromEntries(names.map((n) => [n, Object.defineProperty(() => null, 'name', { value: n })]));
  const net = { online: false };
  const calls = { people: 0 };
  const auth = { event: null as null | ((e: string) => void) };
  const wipe = { release: null as null | (() => void) };
  return { ME, rt, stubs, net, calls, auth, wipe };
});

vi.mock('react', async (real) => {
  const memo = <T,>(make: () => T, deps?: unknown[]): T => {
    const i = h.rt.at++;
    const prev = h.rt.cells[i] as { v: T; deps?: unknown[] } | undefined;
    if (prev && deps && deps.every((d, n) => Object.is(d, prev.deps?.[n]))) return prev.v;
    const v = make(); h.rt.cells[i] = { v, deps }; return v;
  };
  const useState = (init: unknown) => {
    const cell = memo(() => {
      const c = { v: typeof init === 'function' ? (init as () => unknown)() : init, set: (n: unknown) => { const next = typeof n === 'function' ? (n as (x: unknown) => unknown)(c.v) : n; if (!Object.is(next, c.v)) { c.v = next; h.rt.dirty = true; } } };
      return c;
    }, []);
    return [cell.v, cell.set];
  };
  const useEffect = (fn: () => void | (() => void), deps?: unknown[]) => {
    const slot = memo(() => ({ deps: undefined as unknown[] | undefined, ran: false, clean: undefined as void | (() => void) }), []);
    if (slot.ran && deps && deps.every((d, n) => Object.is(d, slot.deps?.[n]))) return;
    h.rt.effects.push(() => { slot.clean?.(); slot.ran = true; slot.deps = deps; slot.clean = fn(); });
  };
  return {
    ...(await real<typeof import('react')>()),
    useState, useEffect, useMemo: memo,
    useCallback: (fn: unknown, deps: unknown[]) => memo(() => fn, deps),
    useRef: (init: unknown) => memo(() => ({ current: init }), []),
    useSyncExternalStore: (subscribe: (l: () => void) => () => void, get: () => unknown) => { useEffect(() => subscribe(() => { h.rt.dirty = true; }), [subscribe]); return get(); },
  };
});
vi.mock('react-native', () => ({ View: 'View', Linking: { openURL: async () => {}, openSettings: async () => {}, canOpenURL: async () => true }, AppState: { addEventListener: () => ({ remove() {} }) }, BackHandler: { addEventListener: () => ({ remove() {} }) } }));
vi.mock('react-i18next', () => { const t = (k: string) => k; return { useTranslation: () => ({ t }) }; });
vi.mock('expo-constants', () => ({ default: { expoConfig: {} } }));
vi.mock('expo-linking', () => ({ addEventListener: () => ({ remove() {} }), getInitialURL: async () => null, getLinkingURL: () => null }));
vi.mock('../src/useOnline.ts', () => ({ useOnline: () => h.net.online }));
vi.mock('../src/online.ts', () => ({ phoneOnline: async () => h.net.online }));
vi.mock('../src/engine-temps.ts', () => ({ sweepEngineTemps: () => {}, sweepSettledWithin: async () => {} }));
vi.mock('../modules/fhr-http-cache/index.ts', () => ({ purgeHttpCache: () => {} }));
vi.mock('../src/useFamilyRole.ts', () => ({ useFamilyRole: () => null }));
vi.mock('../src/services.ts', () => {
  const token = `x.${btoa(JSON.stringify({ sub: h.ME }))}.x`;
  const nothing = async () => null;
  return {
    DELETE_PAGE_URL: null, inviteOrigins: [], saf: {}, google: {}, backend: {}, exportSource: () => ({}), exportLeftover: {}, secureWindow: { enter: async () => true, leave: async () => {} },
    supabase: { auth: { getSession: async () => ({ data: { session: { access_token: token } } }), signOut: async () => ({}), onAuthStateChange: (fn: (e: string) => void) => { h.auth.event = fn; return { data: { subscription: { unsubscribe() {} } } }; } } },
    familyApi: {
      deletionStatus: async () => (h.net.online ? { state: 'none' } : null),
      // the answer after reconnect is a definite "no": About you is not confirmed for this account
      getAboutYou: async () => ({ ok: true, about: { confirmed: false, fullName: '', dateOfBirth: null } }),
      loadFamilyRows: async () => { h.calls.people++; return { ok: false }; },
      readPersonChoice: nothing, readUiMode: nothing, offlineEmergencyCards: async () => ({ ok: false }),
    },
    deviceAuth: () => ({ screenLockState: async () => 'secure', authenticate: async () => 'success' }),
    lockPreference: { load: async () => false, save: async () => {} },
    groupStore: { load: nothing, save: async () => {}, clear: async () => {} },
    offlineLocal: { load: async () => ({ look: 'standard', ownProfileId: 'own' }), save: async () => {}, clear: () => new Promise<void>((r) => { h.wipe.release = r; }) },
    ackLocal: { clear: async () => {} },
    disclaimerAck: { due: async () => false, flush: async () => {}, check: nothing, acknowledge: async () => 'done' },
    offlineRuntime: Promise.resolve({ store: { ids: async () => [], sync: async () => {} }, session: { generation: () => 1, start: async () => 'ready', profileLeft: async () => {}, end: async (_reason: string, next: () => void) => { next(); } } }),
  };
});
vi.mock('../src/AboutYouScreen.tsx', () => h.stubs('AboutYouScreen'));
vi.mock('../src/ConsentFlowScreen.tsx', () => h.stubs('ConsentFlowScreen'));
vi.mock('../src/ConsentSettings.tsx', () => h.stubs('ConsentSettings'));
vi.mock('../src/DeleteAccountScreen.tsx', () => h.stubs('DeleteAccountScreen'));
vi.mock('../src/DeleteFlow.tsx', () => h.stubs('DeleteFlow'));
vi.mock('../src/DeletionPendingScreen.tsx', () => h.stubs('DeletionPendingScreen'));
vi.mock('../src/ErrorBoundary.tsx', () => ({ setErrorScale: () => {} }));
vi.mock('../src/ExportFlow.tsx', () => h.stubs('ExportFlow'));
vi.mock('../src/ExportLeftoverNotice.tsx', () => h.stubs('ExportLeftoverNotice'));
vi.mock('../src/CalmHost.tsx', () => h.stubs('CalmHost'));
// screens that come with the Reports tab (#113); a path that does not exist yet is simply never imported
vi.mock('../src/home/AddReportFab.tsx', () => h.stubs('AddReportFab'));
vi.mock('../src/review/ReviewHost.tsx', () => h.stubs('ReviewHost'));
vi.mock('../src/reports/ReportHost.tsx', () => h.stubs('ReportHost'));
vi.mock('../src/reports/ReportsTab.tsx', () => h.stubs('ReportsTab'));
vi.mock('../src/trends/TrendsPage.tsx', () => h.stubs('TrendsPage'));
vi.mock('../src/upload/UploadHost.tsx', () => h.stubs('UploadHost'));
vi.mock('../src/upload/UploadNotes.tsx', () => h.stubs('DroppedNote'));
vi.mock('../src/FamilyFlow.tsx', () => h.stubs('FamilyFlow'));
vi.mock('../src/GateScreens.tsx', () => h.stubs('GateWaiting'));
vi.mock('../src/HomeScreen.tsx', () => h.stubs('HomeScreen'));
vi.mock('../src/offline/OfflineStart.tsx', () => ({ OfflineStart: h.stubs('HomeScreen').HomeScreen })); // Home of a start without a connection
vi.mock('../src/InviteOnlyScreen.tsx', () => h.stubs('InviteOnlyScreen'));
vi.mock('../src/InviteScreens.tsx', () => h.stubs('InviteProblemScreen', 'InviteScreen', 'UseInviteScreen'));
vi.mock('../src/LockScreen.tsx', () => h.stubs('LockScreen'));
vi.mock('../src/LookChoiceScreen.tsx', () => h.stubs('LookChoiceScreen'));
vi.mock('../src/MoreScreen.tsx', () => h.stubs('MoreScreen'));
vi.mock('../src/PolicyScreen.tsx', () => h.stubs('PolicyScreen'));
vi.mock('../src/RemovedScreen.tsx', () => h.stubs('RemovedScreen'));
vi.mock('../src/SettingsScreen.tsx', () => h.stubs('SettingsScreen'));
vi.mock('../src/SignInScreen.tsx', () => h.stubs('SignInScreen'));
vi.mock('../src/kit.tsx', () => h.stubs('ScaleProvider', 'SettingsLoading', 'TabBar', 'Banner', 'useColors'));
vi.mock('../src/CalmIcons.tsx', () => h.stubs('CalmIcon'));
vi.mock('../src/emergency/EmergencyFlow.tsx', () => h.stubs('EmergencyFlow'));
vi.mock('../src/DisclaimerFooter.tsx', () => h.stubs('DisclaimerFooter'));
vi.mock('../src/disclaimer/index.ts', () => h.stubs('AboutScreen', 'DisclaimerStep'));
vi.mock('../src/summary/SummaryProvider.tsx', () => h.stubs('SummaryProvider'));

const { AppRoot } = await import('../src/AppRoot.tsx');

type El = { type: unknown; props: Record<string, unknown> };
/** Every element AppRoot drew, by name, with its props. The upload host's children are a function of its "add a report" entry. */
function walk(node: unknown, out: Array<{ name: string; props: Record<string, unknown> }> = []) {
  if (Array.isArray(node)) { for (const n of node) walk(n, out); return out; }
  if (!node || typeof node !== 'object') return out;
  const el = node as El;
  if (!el.props) return out;
  const name = typeof el.type === 'function' ? el.type.name : String(el.type);
  out.push({ name, props: el.props });
  const children = el.props.children;
  return walk(name === 'UploadHost' && typeof children === 'function' ? (children as (e: unknown) => unknown)({}) : children, out);
}
let tree: unknown;
const draw = () => { h.rt.at = 0; h.rt.effects = []; tree = AppRoot(); for (const e of h.rt.effects.splice(0)) e(); };
/** Lets promises settle and draws again as long as something changed. */
async function settle() {
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 0)); if (h.rt.dirty) { h.rt.dirty = false; draw(); } }
}
const home = () => walk(tree).filter((e) => e.name === 'HomeScreen').map((e) => (e.props.choice ? 'normal Home' : 'saved-copy Home'));
const has = (name: string) => walk(tree).some((e) => e.name === name);

beforeEach(() => { Object.assign(h.rt, { cells: [], at: 0, dirty: false, effects: [] }); h.net.online = false; h.calls.people = 0; h.auth.event = null; h.wipe.release = null; });

async function savedCopyHome() {
  draw(); await settle();
  expect(home()).toEqual(['saved-copy Home']);
  expect(h.calls.people).toBe(0);
}

describe('STORY-058 while the saved copy is wiped', () => {
  it.each([
    ['the sign-out event (a removed or deleted account)', () => h.auth.event!('SIGNED_OUT')],
    ['a definite "no" from the checks after reconnect', () => { h.net.online = true; h.rt.dirty = true; }],
  ])('STORY-058 %s: the saved-copy Home stays, nobody is asked for, then sign-in is drawn', async (_n, leave) => {
    await savedCopyHome();
    leave(); await settle();
    expect(h.wipe.release, 'the wipe has begun and not ended').not.toBeNull();
    expect(home()).toEqual(['saved-copy Home']);
    expect(h.calls.people).toBe(0);
    h.wipe.release!(); await settle();
    expect(home()).toEqual([]);
    expect(has('SignInScreen')).toBe(true);
    expect(h.calls.people).toBe(0);
  });
});
