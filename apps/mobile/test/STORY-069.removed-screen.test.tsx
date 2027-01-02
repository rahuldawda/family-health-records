// STORY-069 AC2 (developer tests): a removed member meets SI-6 and stays on it, whichever comes first: the removal answer or the end of the sign-in. Every other end of the session by the
// server says "You have been signed out" (STORY-100). The real AppRoot and @fhr/core run. The repo has no React renderer that runs effects, so React's hooks are plain cells here and every
// screen and native module is a named stand-in: what is checked is which screen AppRoot hands to React.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const ME = '00000000-0000-4000-8000-000000000001';
  const rt = { cells: [] as unknown[], at: 0, dirty: false, effects: [] as (() => void)[] };
  const stubs = (...names: string[]) => Object.fromEntries(names.map((n) => [n, Object.defineProperty(() => null, 'name', { value: n })]));
  const auth = { event: null as null | ((e: string) => void) };
  /** The group the server names, and its answer to that question, which a test may hold back. */
  const server = { group: 'g1', held: null as null | Promise<void>, deletion: 'none', asked: 0, look: 'standard' };
  /** `heard`: what the phone's own events have told the app, which can be late. */
  const net = { online: true, heard: null as null | boolean };
  return { ME, rt, stubs, auth, server, net };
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
vi.mock('../src/useOnline.ts', () => ({ useOnline: () => h.net.heard ?? h.net.online }));
vi.mock('../src/online.ts', () => ({ phoneOnline: async () => h.net.online }));
vi.mock('../src/engine-temps.ts', () => ({ sweepEngineTemps: () => {}, sweepSettledWithin: async () => {} }));
vi.mock('../modules/fhr-http-cache/index.ts', () => ({ purgeHttpCache: () => {} }));
vi.mock('../src/useFamilyRole.ts', () => ({ useFamilyRole: () => null }));
vi.mock('../src/services.ts', () => {
  const token = `x.${btoa(JSON.stringify({ sub: h.ME }))}.x`;
  const nothing = async () => null;
  let session = true;
  return {
    DELETE_PAGE_URL: null, inviteOrigins: [], saf: {}, google: {}, backend: {}, exportSource: () => ({}), exportLeftover: {}, secureWindow: { enter: async () => true, leave: async () => {} },
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: session ? { access_token: token } : null } }),
        // as the auth library does it: the session goes, and the event is sent before `signOut` resolves
        signOut: async () => { session = false; h.auth.event?.('SIGNED_OUT'); return {}; },
        onAuthStateChange: (fn: (e: string) => void) => { session = true; h.auth.event = fn; return { data: { subscription: { unsubscribe() {} } } }; },
      },
    },
    familyApi: {
      deletionStatus: async () => { h.server.asked++; return (h.net.online ? { state: h.server.deletion } : null); },
      getAboutYou: async () => ({ ok: true, about: { confirmed: true, fullName: '', dateOfBirth: null } }),
      loadGroupState: async () => { const group = h.server.group; await h.server.held; return { ok: true, state: { groupId: group, approvedLeaves: [] } }; },
      loadFamilyRows: async () => ({ ok: false }), readPersonChoice: nothing, readUiMode: nothing, offlineEmergencyCards: async () => ({ ok: false }),
    },
    deviceAuth: () => ({ screenLockState: async () => 'secure', authenticate: async () => 'success' }),
    lockPreference: { load: async () => false, save: async () => {} },
    groupStore: { load: async () => ({ accountId: h.ME, groupId: 'g1', since: '2026-01-01T00:00:00Z' }), save: async () => {}, clear: async () => {} },
    offlineLocal: { load: async () => ({ look: h.server.look, ownProfileId: 'own' }), save: async () => {}, clear: async () => {} },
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
vi.mock('../src/home/AddReportFab.tsx', () => h.stubs('AddReportFab'));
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
vi.mock('../src/review/ReviewHost.tsx', () => h.stubs('ReviewHost'));
vi.mock('../src/review/useReview.ts', () => ({ dropReviewHold: () => {}, flushReviewForSignOut: async () => {} }));

const { AppRoot } = await import('../src/AppRoot.tsx');

type El = { type: unknown; props: Record<string, unknown> };
/** Every element AppRoot drew, by name, with its props. */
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
const find = (name: string) => walk(tree).find((e) => e.name === name);
/** The words of the sign-in screen: 'signed_out' is "You have been signed out". */
const signInStatus = () => find('SignInScreen')?.props.status;
const pressOk = async () => { (find('RemovedScreen')!.props.onOk as () => void)(); await settle(); };
const start = async () => { draw(); await settle(); };

beforeEach(() => { Object.assign(h.rt, { cells: [], at: 0, dirty: false, effects: [] }); h.auth.event = null; h.server.group = 'g1'; h.server.held = null; h.server.deletion = 'none'; h.net.online = true; h.net.heard = null; h.server.asked = 0; h.server.look = 'standard'; });

describe('STORY-069 AC2 the screen of a removed member', () => {
  it('STORY-069 AC2 the removal answer comes first: SI-6 stays when the sign-out it causes is heard, and OK leads to sign-in with no words', async () => {
    h.server.group = 'g-new';
    await start();
    expect(find('RemovedScreen')).toBeDefined();
    expect(find('SignInScreen')).toBeUndefined();
    await pressOk();
    expect(signInStatus()).toBe('idle');
  });

  it('STORY-069 AC2 the server ends the session before the removal answer arrives: SI-6 is still drawn, and OK leads to sign-in with no words', async () => {
    let answer!: () => void;
    h.server.group = 'g-new'; h.server.held = new Promise<void>((r) => { answer = r; });
    await start();
    h.auth.event!('SIGNED_OUT'); await settle();
    expect(signInStatus()).toBe('signed_out');
    answer(); await settle();
    expect(find('RemovedScreen')).toBeDefined();
    expect(find('SignInScreen')).toBeUndefined();
    await pressOk();
    expect(signInStatus()).toBe('idle');
  });

  /** A cold start with no connection, on the saved copy; then the connection comes back. */
  async function startOfflineThenConnect() {
    h.net.online = false;
    await start();
    expect(find('HomeScreen')).toBeDefined();
    h.net.online = true; h.rt.dirty = true; await settle();
  }

  // a removal leaves the person's own account, age confirmation and profile in a new group of their own, so the checks after reconnect pass and the group check then meets the removal
  it('STORY-069 AC2 a removed person who starts with no connection meets SI-6 once connected, and no signed-out words', async () => {
    h.server.group = 'g-new';
    await startOfflineThenConnect();
    expect(find('RemovedScreen')).toBeDefined();
    expect(find('SignInScreen')).toBeUndefined();
    await pressOk();
    expect(signInStatus()).toBe('idle');
  });

  it('STORY-100 a session the server ends, with no removal, shows the signed-out words', async () => {
    await start();
    h.auth.event!('SIGNED_OUT'); await settle();
    expect(find('RemovedScreen')).toBeUndefined();
    expect(signInStatus()).toBe('signed_out');
  });

  it('STORY-100 after the removed screen, a later server-ended session says so again and does not come back to SI-6', async () => {
    h.server.group = 'g-new';
    await start(); await pressOk();
    h.auth.event!('SIGNED_OUT'); await settle();
    expect(find('RemovedScreen')).toBeUndefined();
    expect(signInStatus()).toBe('signed_out');
  });
});

describe('STORY-051 STORY-080 a start without a connection: "Try again" makes the checks of a start, and nothing else opens the app', () => {
  const retry = async () => { (find('HomeScreen')!.props.onRetry as () => void)(); await settle(); };
  /** The Home of a signed-in person is given the person choice; the one of a start without a connection is not. */
  const savedCopy = () => find('HomeScreen') !== undefined && find('HomeScreen')!.props.choice === undefined;
  it.each(['standard', 'calm'])('STORY-051 STORY-080 Home is drawn in the look kept on the phone: %s', async (look) => {
    h.server.look = look; h.net.online = false; await start();
    expect(savedCopy()).toBe(true); expect(find('HomeScreen')!.props).toMatchObject({ look, online: false }); expect(find('LookSizes')!.props.calm).toBe(look === 'calm');
  });
  it('STORY-051 STORY-080 still no connection: the page stays and nothing is asked', async () => {
    h.net.online = false; await start(); h.server.asked = 0;
    await retry(); await retry();
    expect(savedCopy()).toBe(true); expect(h.server.asked).toBe(0);
  });
  it('STORY-051 STORY-080 the phone is connected and the app has not heard of it yet: the checks run and Home opens', async () => {
    h.net.online = false; await start(); h.net.online = true; h.net.heard = false; h.server.asked = 0;
    await retry(); expect(h.server.asked).toBeGreaterThan(0); expect(savedCopy()).toBe(false); expect(find('HomeScreen')!.props.choice).toBeDefined();
  });
  it('STORY-051 STORY-080 a deletion is under way: "Try again" signs out as the return of the connection does, and no family opens', async () => {
    h.net.online = false; await start(); h.net.online = true; h.net.heard = false; h.server.deletion = 'cancellable';
    await retry(); expect(find('HomeScreen')).toBeUndefined(); expect(find('SignInScreen')).toBeDefined();
  });
});
