// STORY-114 (merged with STORY-015 "See on report" and STORY-110 "agree again"), Android: the real AppRoot and @fhr/core run; the hooks and stand-ins are those of STORY-087.dev-leftover-scale.test.tsx.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const ME = '00000000-0000-4000-8000-000000000001';
  const rt = { cells: [] as unknown[], at: 0, dirty: false, effects: [] as (() => void)[] };
  const stubs = (...names: string[]) => Object.fromEntries(names.map((n) => [n, Object.defineProperty(() => null, 'name', { value: n })]));
  const net = { online: true };
  const server = { deletion: 'none', agreeAgain: true };
  /** The link that started the app, if any. */
  const link = { initial: null as string | null };
  /** The look saved on the account and on the phone; a test may hold back the account's answer. */
  const look = { mode: 'calm' as 'calm' | 'standard', held: null as null | Promise<void> };
  return { ME, rt, stubs, net, server, look, link };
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
vi.mock('expo-linking', () => ({ addEventListener: () => ({ remove() {} }), getInitialURL: async () => h.link.initial, getLinkingURL: () => h.link.initial }));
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
    supabase: { auth: { getSession: async () => ({ data: { session: { access_token: token } } }), signOut: async () => ({}), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } },
    familyApi: {
      deletionStatus: async () => (h.net.online ? { state: h.server.deletion } : null),
      getAboutYou: async () => ({ ok: true, about: { confirmed: true, fullName: '', dateOfBirth: null } }),
      readUiMode: async () => { await h.look.held; return { mode: h.look.mode, chosen: true }; },
      loadGroupState: async () => ({ ok: false, status: 0 }), loadFamilyRows: async () => ({ ok: false }), readPersonChoice: nothing, consentState: async () => { const text = { needsAgreement: h.server.agreeAgain, appText: 'current' }; return { familyCanSee: true, withdrewBefore: false, privacyNotice: text, familyVisibility: text }; }, offlineEmergencyCards: async () => ({ ok: false }),
    },
    deviceAuth: () => ({ screenLockState: async () => 'secure', authenticate: async () => 'success' }),
    lockPreference: { load: async () => false, save: async () => {} },
    groupStore: { load: nothing, save: async () => {}, clear: async () => {} },
    offlineLocal: { load: async () => ({ look: h.look.mode, ownProfileId: 'own' }), save: async () => {}, clear: async () => {} },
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
/** Every element drawn, including what "Add a report" hands its page to. */
function walk(node: unknown, out: Array<{ name: string; props: Record<string, unknown> }> = []) {
  if (Array.isArray(node)) { for (const n of node) walk(n, out); return out; }
  if (!node || typeof node !== 'object') return out;
  const el = node as El;
  if (!el.props) return out;
  const name = typeof el.type === 'function' ? el.type.name : String(el.type);
  out.push({ name, props: el.props });
  const children = name === 'UploadHost' ? (el.props.children as (entry: null) => unknown)(null) : el.props.children;
  return walk(children, out);
}
let tree: unknown;
const draw = () => { h.rt.at = 0; h.rt.effects = []; tree = AppRoot(); for (const e of h.rt.effects.splice(0)) e(); };
async function settle() {
  for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 0)); if (h.rt.dirty) { h.rt.dirty = false; draw(); } }
}
const start = async () => { draw(); await settle(); };
const names = () => walk(tree).map((e) => e.name);
const find = (name: string) => walk(tree).find((e) => e.name === name);
/** The page view lies over a chart or a report: only these draw it. */
const holdsPageView = () => names().filter((n) => n === 'CalmHost' || n === 'TrendsPage' || n === 'ReportHost');

beforeEach(() => { Object.assign(h.rt, { cells: [], at: 0, dirty: false, effects: [] }); h.look.mode = 'calm'; h.look.held = null; h.net.online = true; h.server.deletion = 'none'; h.server.agreeAgain = true; h.link.initial = null; });

describe('STORY-114 with STORY-015: the page view does not open before the person has agreed again', () => {
  it.each(['calm', 'standard'] as const)('STORY-114 after a restart in %s there is "agree again" and nothing that can draw a page', async (mode) => {
    h.look.mode = mode;
    await start();
    expect(names()).toContain('ConsentFlowScreen');
    expect(holdsPageView()).toEqual([]);
  });
  it.each(['fhr://emergency', 'fhr://report/00000000-0000-4000-8000-000000000002'])('STORY-114 started by the link %s, and back from what it opens, it is still so', async (url) => {
    h.link.initial = url;
    await start();
    expect(holdsPageView()).toEqual([]);
    const card = find('EmergencyFlow');
    if (card) { (card.props.onExit as () => void)(); await settle(); }
    expect(names()).toContain('ConsentFlowScreen');
    expect(holdsPageView()).toEqual([]);
  });
  it('STORY-114 with nothing left to agree to, the same app reaches a report, so the tests above look in the right place', async () => {
    h.server.agreeAgain = false;
    await start();
    (find('CalmHost')!.props.onOpenReport as (id: string) => void)('00000000-0000-4000-8000-000000000002');
    await settle();
    expect(holdsPageView()).toEqual(['ReportHost']);
  });
});
