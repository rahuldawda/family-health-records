// STORY-067: an invite link that arrives at any moment before Home is kept, and acted on once, after the step in hand is finished; the age and consent steps stay first.
// The real AppRoot and @fhr/core run, as in STORY-069.removed-screen.test.tsx: hooks are plain cells and every screen is a named stand-in. Made-up values only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const ME = '00000000-0000-4000-8000-000000000001';
  // `between`: run once, after a render and before its effects (what React does between the two)
  const rt = { cells: [] as unknown[], at: 0, dirty: false, effects: [] as (() => void)[], between: null as null | (() => void) };
  const back = { press: null as null | (() => boolean) };
  const previews: string[] = [];
  const stubs = (...names: string[]) => Object.fromEntries(names.map((n) => [n, Object.defineProperty(() => null, 'name', { value: n })]));
  const auth = { event: null as null | ((e: string) => void) };
  const server = {
    group: 'g1', held: null as null | Promise<void>, deletion: 'none', session: true, confirmed: true, lookChosen: true,
    savedCopy: 'ready', aboutFails: false, consent: null as unknown, aboutHeld: null as null | Promise<void>, google: null as null | Promise<void>, googleAnswer: { ok: true, idToken: 'id', nonce: 'n' } as unknown,
    join: null as null | Promise<void>, joinAnswer: { ok: true } as unknown, owesStep: false, asked: 0, exchangeError: null as null | { message: string }, ack: null as null | Promise<void>,
    // one step the server or the phone has not answered: only the first call of it waits, and it answers with what was true when it was asked
    slow: {} as Record<string, Promise<void> | undefined>, statusAsked: 0, statusLost: false,
    consentFails: false, mode: 'standard', prepare: { ok: true } as unknown, saved: 'saved', record: null as null | { ok: false; code: string },
  };
  const take = async (step: string) => { const w = server.slow[step]; delete server.slow[step]; await w; };
  const net = { online: true };
  const links = { open: null as null | ((url: string, source: string) => void) };
  const app = { listeners: [] as ((s: string) => void)[] };
  return { ME, rt, stubs, auth, server, net, links, back, previews, take, app };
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
vi.mock('react-native', () => ({ View: 'View', Linking: { openURL: async () => {}, openSettings: async () => {}, canOpenURL: async () => true }, AppState: { addEventListener: (_e: string, fn: (s: string) => void) => { h.app.listeners.push(fn); return { remove: () => { h.app.listeners = h.app.listeners.filter((l) => l !== fn); } }; } }, BackHandler: { addEventListener: (_e: string, fn: () => boolean) => { h.back.press = fn; return { remove() {} }; } } }));
vi.mock('react-i18next', () => { const t = (k: string) => k; return { useTranslation: () => ({ t }) }; });
vi.mock('expo-constants', () => ({ default: { expoConfig: {} } }));
vi.mock('expo-linking', () => ({ addEventListener: () => ({ remove() {} }), getInitialURL: async () => null, getLinkingURL: () => null }));
vi.mock('../src/useOnline.ts', () => ({ useOnline: () => h.net.online }));
vi.mock('../src/online.ts', () => ({ phoneOnline: async () => { const online = h.net.online; await h.take('phone'); return online; } }));
vi.mock('../src/engine-temps.ts', () => ({ sweepEngineTemps: () => {}, sweepSettledWithin: async () => {} }));
vi.mock('../modules/fhr-http-cache/index.ts', () => ({ purgeHttpCache: () => {} }));
vi.mock('../src/useFamilyRole.ts', () => ({ useFamilyRole: () => null }));
vi.mock('../src/services.ts', () => {
  const token = `x.${btoa(JSON.stringify({ sub: h.ME }))}.x`;
  const nothing = async () => null;
  return {
    DELETE_PAGE_URL: null, inviteOrigins: ['https://x.test'], saf: {}, backend: { myPrivacyConsent: async () => ({ textVersion: (await import('@fhr/core')).CONSENT_VERSIONS.privacy_notice, grantedAt: '2026-01-01T00:00:00Z' }), invitePreviewDetailed: async (token: string) => (h.previews.push(token[0]!), { result: { ok: true, familyName: 'F', inviterFirstName: 'A', memberCount: 2 }, status: 200 }) },
    google: { getIdToken: async () => { h.server.asked++; const answer = h.server.googleAnswer; await h.take('google'); await h.server.google; return answer; } }, exportSource: () => ({}), exportLeftover: {}, secureWindow: { enter: async () => true, leave: async () => {} },
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: h.server.session ? { access_token: token } : null } }),
        // as the auth library does it: the session goes, and the event is sent before `signOut` resolves
        signInWithIdToken: async () => { if (h.server.exchangeError) return { error: h.server.exchangeError }; h.server.session = true; return { error: null }; },
        signOut: async () => { h.server.session = false; h.auth.event?.('SIGNED_OUT'); return {}; },
        onAuthStateChange: (fn: (e: string) => void) => { h.auth.event = fn; return { data: { subscription: { unsubscribe() {} } } }; },
      },
    },
    familyApi: {
      deletionStatus: async () => { h.server.statusAsked++; const st = h.net.online && !h.server.statusLost ? { state: h.server.deletion } : null; await h.take('status'); return st; },
      getAboutYou: async () => { const { confirmed, aboutFails } = h.server; await h.take('about'); await h.server.aboutHeld; if (aboutFails) return { ok: false, status: 500, code: 'failed' }; return { ok: true, about: { confirmed, fullName: '', dateOfBirth: null } }; },
      consentState: async () => { const c = h.server.consent; const fails = h.server.consentFails; await h.take('consent'); if (fails) throw new Error('not read'); return c; },
      recordConsentAgain: async () => { const no = h.server.record; await h.take('record'); if (no) return no; h.server.consent = null; return { ok: true }; },
      writeUiMode: async () => true,
      cancelDeletion: async () => { await h.take('cancel'); h.server.deletion = 'none'; return 'ok'; },
      loadGroupState: async () => { const group = h.server.group; await h.server.held; return { ok: true, state: { groupId: group, approvedLeaves: [] } }; },
      loadFamilyRows: async () => { await h.take('rows'); return { ok: false }; }, readPersonChoice: nothing, readUiMode: async () => { const chosen = h.server.lookChosen; await h.take('look'); return { mode: h.server.mode, chosen }; }, offlineEmergencyCards: async () => ({ ok: false }),
    },
    deviceAuth: () => ({ screenLockState: async () => 'secure', authenticate: async () => 'success' }),
    lockPreference: { load: async () => false, save: async () => {} },
    groupStore: { load: async () => ({ accountId: h.ME, groupId: 'g1', since: '2026-01-01T00:00:00Z' }), save: async () => {}, clear: async () => {} },
    offlineLocal: { load: async () => { await h.take('saved'); return { look: 'standard', ownProfileId: 'own' }; }, save: async () => {}, clear: async () => {} },
    ackLocal: { clear: async () => {} },
    disclaimerAck: { due: async () => h.server.owesStep, flush: async () => {}, check: nothing, acknowledge: async () => { await h.server.ack; return 'done'; } },
    offlineRuntime: Promise.resolve({ store: { ids: async () => [], sync: async () => {} }, session: { generation: () => 1, start: async () => { await h.take('start'); return h.server.savedCopy; }, profileLeft: async () => {}, end: async (_reason: string, next: () => void) => { next(); } } }),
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
vi.mock('../src/UpdateNeededScreen.tsx', () => h.stubs('UpdateNeededScreen'));
vi.mock('../src/kit.tsx', () => h.stubs('ScaleProvider', 'SettingsLoading', 'TabBar', 'Banner', 'useColors'));
vi.mock('../src/CalmIcons.tsx', () => h.stubs('CalmIcon'));
vi.mock('../src/emergency/EmergencyFlow.tsx', () => h.stubs('EmergencyFlow'));
vi.mock('../src/DisclaimerFooter.tsx', () => h.stubs('DisclaimerFooter'));
vi.mock('../src/disclaimer/index.ts', () => h.stubs('AboutScreen', 'DisclaimerStep'));
vi.mock('../src/summary/SummaryProvider.tsx', () => h.stubs('SummaryProvider'));
vi.mock('../src/review/ReviewHost.tsx', () => h.stubs('ReviewHost'));
vi.mock('../src/review/useReview.ts', () => ({ dropReviewHold: () => {}, flushReviewForSignOut: async () => {} }));

vi.mock('../src/early-links.ts', () => ({ subscribeLinks: (fn: (url: string, source: string) => void) => { h.links.open = fn; return () => { h.links.open = null; }; } }));
vi.mock('../src/join-ports.ts', () => ({ mobileJoinPorts: () => ({ prepareInvite: async () => h.server.prepare, redeemInvite: async () => { await h.server.join; return h.server.joinAnswer; }, discardSession: async () => { h.server.session = false; h.auth.event?.('SIGNED_OUT'); } }) }));
vi.mock('@fhr/core', async (real) => ({ ...(await real<typeof import('@fhr/core')>()), saveAboutReadBack: async () => { const status = h.server.saved; await h.take('save'); h.server.confirmed = true; return status === 'already_saved' ? { ok: false, status: 409, code: status } : { ok: true, status }; } }));
const { AppRoot } = await import('../src/AppRoot.tsx');
const { holdUnsaved } = await import('../src/unsaved-work.ts');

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
const draw = () => { h.rt.at = 0; h.rt.effects = []; tree = AppRoot(); const b = h.rt.between; h.rt.between = null; b?.(); for (const e of h.rt.effects.splice(0)) e(); };
/** Lets promises settle and draws again as long as something changed. */
async function settle() {
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 0)); if (h.rt.dirty) { h.rt.dirty = false; draw(); } }
}
const find = (name: string) => walk(tree).find((e) => e.name === name);
const call = async (name: string, prop: string, ...args: unknown[]) => { (find(name)!.props[prop] as (...a: unknown[]) => void)(...args); await settle(); };
const start = async () => { draw(); await settle(); };
/** A tap on an invite link; `t` is the letter its made-up token is made of. */
const tap = async (t = 'A') => { h.links.open!(`https://x.test/join#t=${t.repeat(43)}`, 'event'); await settle(); };
/** A step the server has not answered yet. */
const hold = () => { let done!: () => void; return { wait: new Promise<void>((r) => { done = r; }), done: async () => { done(); await settle(); } }; };
/** Which of the screens that matter here is drawn. */
const shown = () => ['DeletionPendingScreen', 'InviteProblemScreen', 'InviteScreen', 'ConsentFlowScreen', 'AboutYouScreen', 'LookChoiceScreen', 'GateWaiting', 'SignInScreen', 'HomeScreen', 'EmergencyFlow', 'DisclaimerStep', 'UpdateNeededScreen'].filter((n) => find(n) !== undefined).join(',');
const member = () => { expect(shown()).toBe('InviteProblemScreen'); expect(find('InviteProblemScreen')!.props.kind).toBe('member'); };
/** "Back" on "already a member" leads to Home, and the link is not acted on a second time. */
const backToHome = async () => { await call('InviteProblemScreen', 'onBack'); expect(shown()).toBe('HomeScreen'); h.rt.dirty = true; await settle(); expect(shown()).toBe('HomeScreen'); };
const AGREE = { familyCanSee: true, withdrewBefore: false, privacyNotice: { needsAgreement: true, appText: 'current' }, familyVisibility: { needsAgreement: false, appText: 'current' } };

beforeEach(() => {
  Object.assign(h.rt, { cells: [], at: 0, dirty: false, effects: [], between: null }); h.auth.event = null; h.links.open = null; h.net.online = true; h.back.press = null; h.previews.length = 0;
  Object.assign(h.server, { group: 'g1', held: null, deletion: 'none', session: true, confirmed: true, lookChosen: true, savedCopy: 'ready', aboutFails: false, consent: null, aboutHeld: null, google: null, googleAnswer: { ok: true, idToken: 'id', nonce: 'n' }, join: null, joinAnswer: { ok: true }, owesStep: false, asked: 0, exchangeError: null, ack: null, slow: {}, statusAsked: 0, statusLost: false, prepare: { ok: true }, saved: 'saved', record: null, mode: 'standard', consentFails: false }); h.app.listeners = [];
  vi.restoreAllMocks();
});

describe('STORY-067 a member who opens an invite link before Home', () => {
  it('STORY-067 while the account is being checked: "already a member" is not overwritten by Home', async () => {
    const about = hold(); h.server.aboutHeld = about.wait;
    await start(); await tap();
    expect(shown()).toBe('GateWaiting');
    await about.done();
    member(); await backToHome();
  });

  it('STORY-067 as the app starts (the link cold-starts it): the same', async () => {
    const about = hold(); h.server.aboutHeld = about.wait;
    draw(); h.links.open!(`https://x.test/join#t=${'A'.repeat(43)}`, 'native'); await settle();
    await about.done();
    member();
  });

  it('STORY-067 during "About you": the age step stays, and the link is taken up after it', async () => {
    h.server.confirmed = false;
    await start(); await tap();
    expect(shown()).toBe('AboutYouScreen');
    await call('AboutYouScreen', 'onContinue', { full_name: 'Asha', date_of_birth: '1990-01-01' });
    member(); await backToHome();
  });

  it('STORY-067 during "agree again": the consent step stays, and the link is taken up after it', async () => {
    h.server.consent = AGREE;
    await start(); await tap();
    expect(shown()).toBe('ConsentFlowScreen');
    (find('ConsentFlowScreen')!.props.again as { onAgree: () => void }).onAgree(); await settle();
    member(); await backToHome();
  });

  it('STORY-067 during the choice of look: taken up after it', async () => {
    h.server.lookChosen = false;
    await start(); await tap();
    expect(shown()).toBe('LookChoiceScreen');
    await call('LookChoiceScreen', 'onSelect', 'standard');
    await call('LookChoiceScreen', 'onSubmit');
    member();
  });

  it('STORY-067 on the saved copy with no connection: taken up after the checks made on reconnect', async () => {
    h.net.online = false;
    await start(); await tap();
    expect(shown()).toBe('HomeScreen');
    h.net.online = true; h.rt.dirty = true; await settle();
    member();
  });

  it('STORY-067 once Home is there, a link is acted on at once, and again for a new tap', async () => {
    await start(); await tap(); member(); await backToHome();
    await tap(); member();
  });
});

describe('STORY-067 a link that arrives while signing in or joining', () => {
  const signedOut = async () => { h.server.session = false; await start(); expect(shown()).toBe('SignInScreen'); };
  const toConsent = async () => {
    await signedOut(); await tap('A');
    await call('InviteScreen', 'onJoin');
    expect(shown()).toBe('ConsentFlowScreen');
  };

  it('STORY-067 during Google sign-in of a member: "already a member" once Home is reached, not lost', async () => {
    const google = hold(); h.server.google = google.wait;
    await signedOut();
    await call('SignInScreen', 'onContinueWithGoogle');
    await tap();
    await google.done();
    member(); await backToHome();
  });

  it('STORY-067 during a Google sign-in that is cancelled: the invite opens', async () => {
    const google = hold(); h.server.google = google.wait; h.server.googleAnswer = { ok: false, reason: 'cancelled' };
    await signedOut();
    await call('SignInScreen', 'onContinueWithGoogle');
    await tap();
    await google.done();
    expect(shown()).toBe('InviteScreen');
  });

  it('STORY-067 the same link tapped again on the consent screens changes nothing', async () => {
    await toConsent(); await tap('A');
    expect(shown()).toBe('ConsentFlowScreen');
    await call('ConsentFlowScreen', 'onAcknowledged', {});
    expect(shown()).toBe('HomeScreen');
  });

  it('STORY-067 another link on the consent screens waits for them; leaving them opens it, once', async () => {
    await toConsent(); await tap('B');
    expect(shown()).toBe('ConsentFlowScreen');
    await call('ConsentFlowScreen', 'onClosed');
    expect(shown()).toBe('InviteScreen');
    await call('InviteScreen', 'onNotNow');
    expect(shown()).toBe('SignInScreen');
  });

  it('STORY-067 a link while the join runs is not dropped by a join that succeeds', async () => {
    const join = hold(); h.server.join = join.wait;
    await toConsent();
    await call('ConsentFlowScreen', 'onAcknowledged', {});
    await tap('B');
    await join.done();
    member();
  });

  it('STORY-067 a join that does not go through (its half sign-in is ended) does not drop the newer link', async () => {
    const join = hold(); h.server.join = join.wait; h.server.joinAnswer = { ok: false, status: 409, code: 'invite_used' };
    await toConsent();
    await call('ConsentFlowScreen', 'onAcknowledged', {});
    await tap('B');
    await join.done();
    expect(shown()).toBe('InviteScreen');
  });
});

describe('STORY-067 a kept link does not outlive the account it was tapped under', () => {
  it('STORY-067 the session ends during "About you": the link is dropped, and the next sign-in does not meet it', async () => {
    h.server.confirmed = false;
    await start(); await tap();
    h.auth.event!('SIGNED_OUT'); await settle();
    expect(shown()).toBe('SignInScreen');
    h.server.confirmed = true;
    await call('SignInScreen', 'onContinueWithGoogle');
    expect(shown()).toBe('HomeScreen');
  });

  it('STORY-067 a link kept during a Google sign-in belongs to that account: its sign-out drops it', async () => {
    const google = hold(); h.server.google = google.wait; h.server.session = false; h.server.confirmed = false;
    await start();
    await call('SignInScreen', 'onContinueWithGoogle');
    await tap();
    await google.done();
    expect(shown()).toBe('AboutYouScreen');
    h.auth.event!('SIGNED_OUT'); await settle();
    expect(shown()).toBe('SignInScreen');
  });
});

describe('STORY-067 the join itself answers "already a member": every step before Home comes first', () => {
  const ALREADY = { ok: false, status: 409, code: 'already_member' };
  /** Signed out, on the invite's consent screens, agreeing; the server then says this account is already a member. */
  const join = async (before: () => void = () => {}) => {
    h.server.session = false; h.server.joinAnswer = ALREADY;
    await start(); await tap('A');
    await call('InviteScreen', 'onJoin');
    before();
    await call('ConsentFlowScreen', 'onAcknowledged', {});
  };

  it('STORY-067 nothing outstanding: "already a member", and Back goes to Home', async () => {
    await join();
    member(); await backToHome();
  });

  it('STORY-067 the age is not confirmed: "About you" first', async () => {
    h.server.confirmed = false;
    await join();
    expect(shown()).toBe('AboutYouScreen');
    await call('AboutYouScreen', 'onContinue', { full_name: 'Asha', date_of_birth: '1990-01-01' });
    member(); await backToHome();
  });

  it('STORY-067 a deletion is pending: that screen first; after "Keep my account" and agreeing again, the message', async () => {
    h.server.deletion = 'cancellable';
    await join();
    expect(shown()).toBe('DeletionPendingScreen');
    await call('DeletionPendingScreen', 'onKeep');
    expect(shown()).toBe('ConsentFlowScreen');
    (find('ConsentFlowScreen')!.props.again as { onAgree: () => void }).onAgree(); await settle();
    member(); await backToHome();
  });

  it('STORY-067 a new privacy text: "agree again" first', async () => {
    h.server.consent = AGREE;
    await join();
    expect(shown()).toBe('ConsentFlowScreen');
    (find('ConsentFlowScreen')!.props.again as { onAgree: () => void }).onAgree(); await settle();
    member(); await backToHome();
  });

  it('STORY-067 no look chosen yet: the choice first', async () => {
    h.server.lookChosen = false;
    await join();
    expect(shown()).toBe('LookChoiceScreen');
    await call('LookChoiceScreen', 'onSelect', 'standard');
    await call('LookChoiceScreen', 'onSubmit');
    member(); await backToHome();
  });

  it('STORY-067 the account check fails: the waiting screen with "Retry", as after any sign-in; then the message', async () => {
    h.server.aboutFails = true;
    await join();
    expect(shown()).toBe('GateWaiting');
    expect(find('GateWaiting')!.props.failed).toBe(true);
    h.server.aboutFails = false;
    await call('GateWaiting', 'onRetry');
    member(); await backToHome();
  });

  /** A normal sign-in (the Google button) with no connection: what the join must match. */
  const plainSignIn = async () => { h.server.session = false; await start(); h.net.online = false; await call('SignInScreen', 'onContinueWithGoogle'); };
  const reconnect = async () => { h.net.online = true; h.rt.dirty = true; await settle(); };

  it('STORY-067 no connection: Home from the phone, exactly as after a normal sign-in; the message after the checks on reconnect', async () => {
    await plainSignIn();
    expect(shown()).toBe('HomeScreen');
    Object.assign(h.rt, { cells: [], at: 0, dirty: false, effects: [] }); h.net.online = true;
    await join(() => { h.net.online = false; });
    expect(shown()).toBe('HomeScreen');
    await reconnect();
    member(); await backToHome();
  });

  it('STORY-067 no connection and an age not confirmed: the reconnect check signs out, as after a normal sign-in, and no message follows', async () => {
    h.server.confirmed = false;
    await plainSignIn();
    await reconnect();
    expect(shown()).toBe('SignInScreen');
    Object.assign(h.rt, { cells: [], at: 0, dirty: false, effects: [] }); h.net.online = true;
    await join(() => { h.net.online = false; });
    expect(shown()).toBe('HomeScreen');
    await reconnect();
    expect(shown()).toBe('SignInScreen');
  });
});

/** Android's own Back (not a button on the screen); the answer is false when the app leaves it to the phone. */
const systemBack = async () => { const taken = h.back.press!(); await settle(); return taken; };
const emergency = async () => { h.links.open!('fhr://emergency', 'event'); await settle(); expect(shown()).toBe('EmergencyFlow'); };

describe('STORY-067 Android Back on "already a member" does what the Back button does', () => {
  it('STORY-067 it goes to Home, never to the sign-in screen of an account that is still signed in', async () => {
    await start(); await tap(); member();
    expect(await systemBack()).toBe(true);
    expect(shown()).toBe('HomeScreen');
    expect(h.server.session).toBe(true);
  });

  it('STORY-067 after it, the next account (after a sign-out) starts afresh: its own "Whose reports?" and "Please read"', async () => {
    await start();
    const first = find('HomeScreen')!.props.choice;
    await tap(); await systemBack();
    expect(shown()).toBe('HomeScreen');
    h.auth.event!('SIGNED_OUT'); await settle();
    h.server.owesStep = true;
    await call('SignInScreen', 'onContinueWithGoogle');
    expect(shown()).toBe('DisclaimerStep');
    await call('DisclaimerStep', 'onUnderstand');
    expect(find('HomeScreen')!.props.choice).not.toBe(first);
  });

  it('STORY-067 a link kept before Home ends there too', async () => {
    h.server.confirmed = false;
    await start(); await tap();
    await call('AboutYouScreen', 'onContinue', { full_name: 'Asha', date_of_birth: '1990-01-01' });
    member();
    await systemBack();
    expect(shown()).toBe('HomeScreen');
  });
});

describe('STORY-067 the emergency link does not step over a step before Home', () => {
  /** The link, then Back on the card: by the card's own exit, and by Android Back. */
  const ways: [string, () => Promise<unknown>][] = [['the card', () => call('EmergencyFlow', 'onExit')], ['Android Back', systemBack]];

  describe.each(ways)('left with %s', (_name, leave) => {
    const goAndComeBack = async () => { await emergency(); await leave(); };

    it('STORY-067 STORY-051 while the account is being checked: back to the waiting screen, and the check goes on', async () => {
      const about = hold(); h.server.aboutHeld = about.wait;
      await start(); await goAndComeBack();
      expect(shown()).toBe('GateWaiting');
      await about.done();
      expect(shown()).toBe('HomeScreen');
    });

    it('STORY-067 STORY-051 opened by the link that starts the app: the same', async () => {
      const about = hold(); h.server.aboutHeld = about.wait;
      draw(); h.links.open!('fhr://emergency', 'native'); await settle();
      expect(shown()).toBe('EmergencyFlow');
      await leave(); await settle();
      expect(shown()).toBe('GateWaiting');
    });

    it('STORY-067 during "About you": back to it', async () => {
      h.server.confirmed = false;
      await start(); await goAndComeBack();
      expect(shown()).toBe('AboutYouScreen');
    });

    it('STORY-067 deletion pending: back to that screen', async () => {
      h.server.deletion = 'cancellable';
      await start(); await goAndComeBack();
      expect(shown()).toBe('DeletionPendingScreen');
    });

    it('STORY-067 the account check failed: back to the waiting screen with "Retry"', async () => {
      h.server.aboutFails = true;
      await start(); await goAndComeBack();
      expect(shown()).toBe('GateWaiting');
      expect(find('GateWaiting')!.props.failed).toBe(true);
    });

    it('STORY-067 the choice of look: back to it', async () => {
      h.server.lookChosen = false;
      await start(); await goAndComeBack();
      expect(shown()).toBe('LookChoiceScreen');
    });

    it('STORY-067 "agree again": back to it', async () => {
      h.server.consent = AGREE;
      await start(); await goAndComeBack();
      expect(shown()).toBe('ConsentFlowScreen');
    });

    it('STORY-067 "needs an update": back to it', async () => {
      h.server.consent = { ...AGREE, privacyNotice: { needsAgreement: true, appText: 'older' } };
      await start(); await goAndComeBack();
      expect(shown()).toBe('UpdateNeededScreen');
    });

    it('STORY-067 with a link kept as well: the step first, the message after it', async () => {
      h.server.confirmed = false;
      await start(); await tap(); await goAndComeBack();
      expect(shown()).toBe('AboutYouScreen');
      await call('AboutYouScreen', 'onContinue', { full_name: 'Asha', date_of_birth: '1990-01-01' });
      member();
    });

    it('STORY-067 STORY-050 from Home: back to Home, also after a second link on the card', async () => {
      await start(); await emergency(); await goAndComeBack();
      expect(shown()).toBe('HomeScreen');
    });

    it('STORY-067 STORY-051 with no connection: back to Home from the saved copy', async () => {
      h.net.online = false;
      await start(); await goAndComeBack();
      expect(shown()).toBe('HomeScreen');
    });
  });

  it('STORY-067 a second link while the card is open keeps the step to return to', async () => {
    h.server.confirmed = false;
    await start(); await emergency(); await emergency(); await systemBack();
    expect(shown()).toBe('AboutYouScreen');
  });
});

describe('STORY-067 a newer link that arrives just as the kept one is acted on', () => {
  it('STORY-067 is kept and acted on, not cleared with the older one', async () => {
    h.server.session = false;
    await start();
    h.links.open!(`https://x.test/join#t=${'A'.repeat(43)}`, 'event');
    h.rt.between = () => h.links.open!(`https://x.test/join#t=${'B'.repeat(43)}`, 'event');
    await settle();
    expect(shown()).toBe('InviteScreen');
    expect(h.previews.at(-1)).toBe('B');
  });
});

/** "Already a member" left by Android Back, and by the screen's own button. */
const memberWays: [string, () => Promise<unknown>][] = [['Android Back', systemBack], ['the button', () => call('InviteProblemScreen', 'onBack')]];
const finishAbout = () => call('AboutYouScreen', 'onContinue', { full_name: 'Asha', date_of_birth: '1990-01-01' });
const agreeNow = async () => { (find('ConsentFlowScreen')!.props.again as { onAgree: () => void }).onAgree(); await settle(); };
const serverSignsOut = async () => { h.server.session = false; h.auth.event!('SIGNED_OUT'); await settle(); };

describe.each(memberWays)('STORY-067 "already a member" left with %s never uses the step the card was once opened from', (_name, leave) => {
  /** Home, and it stays; then the next account on this phone comes to Home with a "Whose reports?" of its own. */
  const homeThenNextAccount = async () => {
    await leave(); await settle();
    expect(shown()).toBe('HomeScreen');
    const first = find('HomeScreen')!.props.choice;
    await serverSignsOut();
    await call('SignInScreen', 'onContinueWithGoogle');
    expect(shown()).toBe('HomeScreen');
    expect(find('HomeScreen')!.props.choice).not.toBe(first);
    await tap('C'); member(); await leave(); await settle();
    expect(shown()).toBe('HomeScreen');
  };

  it('STORY-067 the card during "About you"', async () => {
    h.server.confirmed = false;
    await start(); await tap(); await emergency(); await systemBack(); await finishAbout(); member();
    await homeThenNextAccount();
  });

  it('STORY-067 the card during the account check, which ends while it is open', async () => {
    const about = hold(); h.server.aboutHeld = about.wait;
    await start(); await emergency(); await about.done(); await tap(); member();
    await homeThenNextAccount();
  });

  it('STORY-067 the card during "agree again"', async () => {
    h.server.consent = AGREE;
    await start(); await emergency(); await systemBack(); await agreeNow(); await tap(); member();
    await homeThenNextAccount();
  });

  it('STORY-067 the card at "About you", the session ended by the server, another account', async () => {
    h.server.confirmed = false;
    await start(); await emergency(); await serverSignsOut();
    h.server.confirmed = true;
    await call('SignInScreen', 'onContinueWithGoogle');
    await tap(); member();
    await homeThenNextAccount();
  });
});

describe('STORY-067 a sign-in never carries one account into another', () => {
  it('STORY-067 a sign-in pressed over a live session asks Google nothing and runs the checks again', async () => {
    h.server.session = false;
    await start();
    const press = find('SignInScreen')!.props.onContinueWithGoogle as () => void;
    press(); await settle();
    expect(h.server.asked).toBe(1);
    h.server.confirmed = false;
    press(); await settle();
    expect(h.server.asked).toBe(1);
    expect(shown()).toBe('AboutYouScreen');
  });

  /** A Google sign-in that has not answered; meanwhile the person joins with an invite link and reaches Home. */
  const joinedWhileGoogleIsSlow = async () => {
    h.server.session = false;
    const google = hold(); h.server.google = google.wait;
    await start();
    await call('SignInScreen', 'onContinueWithGoogle');
    h.server.google = null;
    await call('SignInScreen', 'onUseInvite');
    await call('UseInviteScreen', 'onToken', 'B'.repeat(43));
    await call('InviteScreen', 'onJoin');
    await call('ConsentFlowScreen', 'onAcknowledged', {});
    expect(shown()).toBe('HomeScreen');
    return google;
  };

  it('STORY-067 the slow sign-in that ends after the join starts afresh: nothing of the first is kept', async () => {
    const google = await joinedWhileGoogleIsSlow();
    const first = find('HomeScreen')!.props.choice;
    h.server.owesStep = true;
    await google.done();
    expect(shown()).toBe('DisclaimerStep');
    await call('DisclaimerStep', 'onUnderstand');
    expect(find('HomeScreen')!.props.choice).not.toBe(first);
  });

  it('STORY-067 a slow sign-in that is refused after the join takes the person nowhere', async () => {
    const google = await joinedWhileGoogleIsSlow();
    h.server.exchangeError = { message: 'invite_only' };
    await google.done();
    expect(shown()).toBe('HomeScreen');
  });

  it('STORY-067 while the join saves "Please read", Back does not leave the consent screens', async () => {
    h.server.session = false;
    await start(); await tap('A');
    await call('InviteScreen', 'onJoin');
    const ack = hold(); h.server.ack = ack.wait;
    // as the real screen: its Back ends in onClosed
    const screen = find('ConsentFlowScreen')!.props as { backRef: { current: (() => void) | null }; onClosed: () => void };
    screen.backRef.current = screen.onClosed;
    await call('ConsentFlowScreen', 'onAcknowledged', {});
    await systemBack();
    expect(shown()).toBe('ConsentFlowScreen');
    await ack.done();
    expect(shown()).toBe('HomeScreen');
  });
});

/** Holds one step of account A, so it answers only after the next account is on the phone. */
const slow = (step: string) => { const x = hold(); h.server.slow[step] = x.wait; return x; };
/** A's session ends; B signs in and stops at "About you", or on the waiting screen with its check still running. */
const nextAccount = async (at: 'aboutYou' | 'waiting') => {
  await serverSignsOut();
  Object.assign(h.server, { confirmed: at !== 'aboutYou', deletion: 'none', consent: null, lookChosen: true, aboutFails: false, statusLost: false });
  h.net.online = true;
  if (at === 'waiting') h.server.slow.about = hold().wait;
  await call('SignInScreen', 'onContinueWithGoogle');
  expect(shown()).toBe(at === 'aboutYou' ? 'AboutYouScreen' : 'GateWaiting');
};
const stillWaiting = () => { expect(shown()).toBe('GateWaiting'); expect(find('GateWaiting')!.props.failed).toBe(false); };

describe('STORY-067 a late answer for an earlier account chooses nothing for the next one', () => {
  const cases: [string, string, Partial<typeof h.server> & { online?: boolean }, 'aboutYou' | 'waiting'][] = [
    ['the deletion status (a deletion pending)', 'status', { deletion: 'cancellable' }, 'waiting'],
    ['the deletion status (unreadable)', 'status', { statusLost: true }, 'waiting'],
    ['"is the phone online" after an unreadable status', 'phone', { statusLost: true }, 'waiting'],
    ['the saved copy, read with no connection', 'saved', { online: false }, 'aboutYou'],
    ['About you (confirmed)', 'about', {}, 'aboutYou'],
    ['About you (failed)', 'about', { aboutFails: true }, 'waiting'],
    ['the consent check', 'consent', { consent: AGREE }, 'aboutYou'],
    ['the family rows for "agree again"', 'rows', { consent: AGREE }, 'aboutYou'],
    ['the look', 'look', {}, 'aboutYou'],
  ];
  it.each(cases)('STORY-067 late: %s', async (_name, step, a, b) => {
    const { online = true, ...server } = a;
    h.net.online = online; Object.assign(h.server, server);
    const late = slow(step);
    await start();
    await nextAccount(b);
    await late.done();
    if (b === 'waiting') stillWaiting(); else expect(shown()).toBe('AboutYouScreen');
  });

  it('STORY-067 late: the saved cards being made ready; the older run asks nothing more', async () => {
    const late = slow('start');
    await start();
    await nextAccount('aboutYou');
    const asked = h.server.statusAsked;
    await late.done();
    expect(h.server.statusAsked).toBe(asked);
    expect(shown()).toBe('AboutYouScreen');
  });

  it('STORY-067 late: the check of the joined account, after a slow sign-in has ended as another', async () => {
    h.server.session = false;
    const google = slow('google');
    await start();
    await call('SignInScreen', 'onContinueWithGoogle');
    await call('SignInScreen', 'onUseInvite');
    await call('UseInviteScreen', 'onToken', 'B'.repeat(43));
    await call('InviteScreen', 'onJoin');
    const late = slow('about');
    await call('ConsentFlowScreen', 'onAcknowledged', {});
    h.server.confirmed = false;
    await google.done();
    expect(shown()).toBe('AboutYouScreen');
    await late.done();
    expect(shown()).toBe('AboutYouScreen');
  });

  it.each(['saved', 'under_18'])('STORY-067 late: "About you" of the earlier account answered "%s"', async (answer) => {
    h.server.confirmed = false; h.server.saved = answer;
    await start();
    const late = slow('save');
    await call('AboutYouScreen', 'onContinue', { full_name: 'Asha', date_of_birth: '1990-01-01' });
    await nextAccount('aboutYou');
    await late.done();
    expect(shown()).toBe('AboutYouScreen');
    expect(find('AboutYouScreen')!.props.status).toBe('idle');
    expect(h.server.session).toBe(true);
  });

  it('STORY-067 late: "Keep my account" of the earlier account', async () => {
    h.server.deletion = 'cancellable';
    await start();
    const late = slow('cancel');
    await call('DeletionPendingScreen', 'onKeep');
    await nextAccount('waiting');
    await late.done();
    stillWaiting();
  });

  it('STORY-067 late: "agree again" of the earlier account, answered with a newer text', async () => {
    h.server.consent = AGREE; h.server.record = { ok: false, code: 'consent_outdated' };
    await start();
    const late = slow('record');
    await agreeNow();
    await nextAccount('waiting');
    await late.done();
    stillWaiting();
  });
});

describe('STORY-067 a join that fails while someone is signed in', () => {
  /** The first Google sign-in ends while the join still waits for Google. */
  const overtakenJoin = async (joinAnswer: unknown) => {
    h.server.session = false;
    const first = slow('google');
    await start();
    await call('SignInScreen', 'onContinueWithGoogle');
    await call('SignInScreen', 'onUseInvite');
    await call('UseInviteScreen', 'onToken', 'B'.repeat(43));
    await call('InviteScreen', 'onJoin');
    const second = slow('google');
    h.server.googleAnswer = joinAnswer;
    await call('ConsentFlowScreen', 'onAcknowledged', {});
    await first.done();
    expect(shown()).toBe('HomeScreen');
    await second.done();
  };
  const OK = { ok: true, idToken: 'id', nonce: 'n' };

  it.each(['no_network', 'cancelled', 'failed'])('STORY-067 Google answers "%s": the person stays where they are', async (reason) => {
    await overtakenJoin({ ok: false, reason });
    expect(shown()).toBe('HomeScreen');
  });

  it('STORY-067 the invite is refused before the join signs in: the same', async () => {
    h.server.prepare = { ok: false, status: 409, code: 'invite_used' };
    await overtakenJoin(OK);
    expect(shown()).toBe('HomeScreen');
  });

  it('STORY-067 refused after the join signed in: that session is ended, and the sign-in screen shows', async () => {
    h.server.joinAnswer = { ok: false, status: 409, code: 'invite_used' };
    await overtakenJoin(OK);
    expect(h.server.session).toBe(false);
    expect(shown()).toBe('SignInScreen');
  });
});

describe('STORY-067 a link tapped while a screen holds unsaved work', () => {
  /** A screen says it holds work (the screens themselves are stand-ins here; what each one holds is in STORY-067.unsaved-work). */
  let release = () => {};
  const holding = async () => { release = holdUnsaved(); h.rt.dirty = true; await settle(); };
  const letGo = async () => { release(); await settle(); };
  afterEach(() => release());

  it.each(['standard', 'calm'])('STORY-067 waits (%s look), and is answered once when the work is finished', async (look) => {
    h.server.mode = look;
    await start(); await holding();
    await tap();
    expect(find('InviteProblemScreen')).toBeUndefined();
    expect(find('UploadHost')).toBeDefined();
    await letGo();
    member();
    await call('InviteProblemScreen', 'onBack');
    expect(find('InviteProblemScreen')).toBeUndefined();
    expect(find('UploadHost')).toBeDefined();
  });

  it('STORY-067 the session ends while it waits: the next account does not meet it', async () => {
    await start(); await holding(); await tap();
    await serverSignsOut();
    await letGo();
    await call('SignInScreen', 'onContinueWithGoogle');
    expect(shown()).toBe('HomeScreen');
  });

  it('STORY-067 a signed-out person is not kept waiting by it', async () => {
    h.server.session = false;
    await start(); await holding(); await tap();
    expect(shown()).toBe('InviteScreen');
  });

  it('STORY-110 AC1 STORY-067 "agree again" from a repeated check waits for it too', async () => {
    h.server.consentFails = true;
    let clock = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => clock);
    await start();
    Object.assign(h.server, { consentFails: false, consent: AGREE });
    clock += 3_600_000;
    await holding();
    h.app.listeners.forEach((l) => l('active')); await settle();
    expect(shown()).toBe('HomeScreen');
    await letGo();
    expect(shown()).toBe('ConsentFlowScreen');
  });
});

describe('STORY-067 a late answer after the session ended, with nobody signed in', () => {
  const signedOut = () => { expect(shown()).toBe('SignInScreen'); };

  it.each(['saved', 'already_saved'])('STORY-067 "About you" answered "%s": the sign-in screen stays', async (answer) => {
    h.server.confirmed = false; h.server.saved = answer;
    await start();
    const late = slow('save');
    await finishAbout();
    await serverSignsOut();
    await late.done();
    signedOut();
  });

  it('STORY-067 "agree again" recorded: the sign-in screen stays', async () => {
    h.server.consent = AGREE;
    await start();
    const late = slow('record');
    await agreeNow();
    await serverSignsOut();
    await late.done();
    signedOut();
  });
});

describe('STORY-067 the check made again after a failed one belongs to the account that asked', () => {
  /** A comes to Home with a consent check that failed; the app returns to the front and asks again, and that answer is slow. */
  const aAsksAgain = async () => {
    h.server.consentFails = true;
    let clock = Date.now(); // the check takes its clock when it is made, so the clock is replaced before the app starts
    vi.spyOn(Date, 'now').mockImplementation(() => clock);
    await start();
    expect(shown()).toBe('HomeScreen');
    Object.assign(h.server, { consentFails: false, consent: AGREE });
    const late = slow('consent');
    clock += 3_600_000; // the check is made again at most once a minute
    h.app.listeners.forEach((l) => l('active'));
    await settle();
    return late;
  };

  it('STORY-067 the same account: its "agree again" step comes on Home', async () => {
    const late = await aAsksAgain();
    await late.done();
    expect(shown()).toBe('ConsentFlowScreen');
  });

  it('STORY-067 the next account, still at "About you", does not get it on reaching Home', async () => {
    const late = await aAsksAgain();
    await nextAccount('aboutYou');
    await late.done();
    await finishAbout();
    expect(shown()).toBe('HomeScreen');
  });

  it('STORY-067 the next account, already on Home, does not get it', async () => {
    const late = await aAsksAgain();
    await serverSignsOut();
    Object.assign(h.server, { consent: null });
    await call('SignInScreen', 'onContinueWithGoogle');
    await late.done();
    expect(shown()).toBe('HomeScreen');
  });
});
