// STORY-067 (design section 172, security IL10): each screen that holds work, or an answer the person has not seen, says so while it does, and no longer. The real components run; hooks are plain cells.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/mount.ts';

const h = vi.hoisted(() => ({
  m: null as null | ReturnType<typeof import('./helpers/mount.ts').mounter>,
  picked: { ok: true, uris: ['u'] } as unknown, copied: null as unknown,
  review: { status: 'ready', view: 'list', visit: [], currentId: null, rest: null, snackbar: null as null | { undo: boolean } },
  run: null as null | Promise<unknown>, held: false, left: null as null | (() => void),
  sink: 'ok' as 'ok' | 'cancelled',
}));
vi.mock('react', async (original) => {
  const { mounter } = await import('./helpers/mount.ts');
  h.m = mounter();
  const k = h.m.hooks;
  const useMemo = <T,>(make: () => T, deps: unknown[]) => { const cell = k.useRef(null) as { current: null | { v: T; deps: unknown[] } }; if (!cell.current || deps.some((d, i) => !Object.is(d, cell.current!.deps[i]))) cell.current = { v: make(), deps }; return cell.current.v; };
  return {
    ...(await original<typeof import('react')>()), ...k, useMemo,
    useReducer: <S, A>(r: (s: S, a: A) => S, init: S) => { const [v, set] = k.useState(init) as [S, (n: (s: S) => S) => void]; return [v, (a: A) => set((s) => r(s, a))]; },
    useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
    useContext: (c: { _currentValue: unknown }) => c._currentValue,
  };
});
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => {
  const { recordingReactNative } = await import('./helpers/recording-rn.tsx');
  const extra: Record<string, unknown> = { BackHandler: { addEventListener: () => ({ remove: () => {} }) }, AppState: { addEventListener: () => ({ remove: () => {} }) }, AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, findNodeHandle: () => null };
  return new Proxy(recordingReactNative, { get: (t, k: string) => extra[k] ?? Reflect.get(t, k) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
vi.mock('@fhr/core', async (original) => ({
  ...(await original<typeof import('@fhr/core')>()),
  accountIdFromToken: () => 'me',
  buildFamily: () => ({ role: 'owner', groupId: 'g', managed: [], members: [], people: [] }),
  loadUploadFamily: async () => ({ fam: { role: 'owner', ownProfileId: 'a' } }),
  uploadPool: () => ({ people: [{ id: 'a', name: 'Asha', isYou: true, waiting: false }], allowedIds: ['a'] }),
  runExport: async () => { await h.run; return { files: 1, missing: [] }; },
}));
vi.mock('../src/upload/picker.ts', async (original) => ({ ...(await original<typeof import('../src/upload/picker.ts')>()), pickFiles: async () => h.picked }));
vi.mock('../src/upload/intake.ts', async (original) => ({ ...(await original<typeof import('../src/upload/intake.ts')>()), copyMany: async () => h.copied }));
vi.mock('../src/export-sink.ts', () => ({
  createSafSink: async () => ({ k: h.sink, writer: { write: async () => {}, close: async () => {}, abort: async () => {}, leftover: () => false, fileName: () => 'f.zip' } }),
}));
vi.mock('../src/review/useReview.ts', () => ({ useReviewStore: () => ({ load: async () => {}, retry: async () => {}, start: () => {}, back: async () => {}, held: () => h.held, leave: () => new Promise<void>((r) => { h.left = r; }) }), useReviewState: () => h.review, dropReviewHold: () => {}, flushReviewForSignOut: async () => {} }));
vi.mock('../src/review/access.ts', () => ({ mayAnswer: () => true, openValuesToCheck: () => {}, reviewTarget: () => ({ personId: 'a' }), useReviewAccess: () => 'owner' }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ crop: async () => null, wholePage: async () => null, dispose: async () => {} }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: {} }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: {} }));

const { unsavedWork } = await import('../src/unsaved-work.ts');
const held = () => unsavedWork.held();
const tick = () => new Promise((r) => setTimeout(r, 0));
type Props = Record<string, any>;
/** Draws the component until it is quiet; `first` gives the props of the first element with that name. */
function screen<P>(component: (p: P) => unknown, props: P) {
  const draw = async () => { for (let i = 0; i < 4; i++) { await h.m!.settle(component, props); await tick(); } return h.m!.settle(component, props); };
  const first = async (name: string): Promise<Props> => all(await draw(), name)[0]!.props;
  return { draw, first, leave: () => h.m!.unmount() };
}
const state = { saving: false, problem: null, lastFailed: false, snackbar: null, progress: null, docDates: {} };
const value = { id: 'v1', documentId: 'd1', profileId: 'a', pageNo: 1, bbox: null, rawText: '', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', refRangeText: '', refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending' };

beforeEach(() => { h.m!.reset(); h.run = null; h.sink = 'ok'; h.picked = { ok: true, uris: ['u'] }; h.review.snackbar = null; });

describe('STORY-067 adding a report holds a link until the last screen is closed', () => {
  const host = async () => {
    const { UploadHost } = await import('../src/upload/UploadHost.tsx');
    const native = () => ({ picker: {}, intake: { srcOf: () => null, endJob: async () => {} }, sweepEngineTemps: async () => {}, stopEngines: async () => {}, upload: () => ({ ports: {}, takeTexts: () => [], photoPorts: () => ({}) }) });
    return screen(UploadHost, { api: {} as never, token: async () => 't', online: true, native: native as never, children: () => null } as never);
  };

  it('STORY-067 a refused report: the refusal is held until it is closed', async () => {
    h.copied = { ok: false, code: 'too_large' };
    const s = await host();
    expect(held()).toBe(false);
    (await s.first('Page'))['entry'].onOpen();
    (await s.first('UploadSourceSheet'))['onChooseFile']();
    const refused = await s.first('UploadRefused');
    expect(held()).toBe(true);
    refused['onCancel']();
    await s.draw();
    expect(held()).toBe(false);
  });

  it('STORY-067 the screen goes away under the flow (the app lock): nothing stays held', async () => {
    const s = await host();
    (await s.first('Page'))['entry'].onOpen();
    await s.draw();
    expect(held()).toBe(true);
    s.leave();
    expect(held()).toBe(false);
  });
});

describe('STORY-067 a download holds a link until its result is put away', () => {
  const flow = async (pick: () => Promise<unknown>) => {
    const { ExportFlow } = await import('../src/ExportFlow.tsx');
    const source = () => ({ source: { me: async () => { await pick(); }, documents: async () => [] }, lastFamilyExport: async () => null });
    return screen(ExportFlow, { scope: 'mine', source, family: {}, token: async () => 't', saf: { pickDirectory: async () => { throw new Error('cancelled'); } }, note: { write: async () => {}, clear: async () => {} }, onBack: () => {} } as never);
  };

  /** Presses the button; `end` lets the export finish, well or badly. */
  const press = async () => {
    let end!: { ok: () => void; fail: () => void };
    h.run = new Promise<void>((ok, fail) => { end = { ok: () => ok(), fail: () => fail(new Error('x')) }; });
    h.run.catch(() => {});
    const s = await flow(async () => {});
    await s.draw();
    expect(held()).toBe(false);
    (await s.first('ExportScreen'))['onStart']();
    await s.draw();
    return { s, end };
  };

  it.each([['done', 'ok'], ['failed', 'fail']] as const)('STORY-067 held while it runs and while the result (%s) is on screen, released on leaving', async (k, how) => {
    const { s, end } = await press();
    expect(held()).toBe(true);
    end[how]();
    expect((await s.first('ExportScreen'))['view'].k).toBe(k);
    expect(held()).toBe(true);
    s.leave(); // "Done" or "Back": the screen goes
    expect(held()).toBe(false);
  });

  it('STORY-067 a cancelled folder picker leaves nothing held', async () => {
    h.sink = 'cancelled';
    const { s } = await press();
    expect((await s.first('ExportScreen'))['view'].k).toBe('idle');
    expect(held()).toBe(false);
  });
});

describe('STORY-067 checking values holds a link only while something can be lost', () => {
  it('STORY-067 the list: nothing held; an answer still in the snackbar: held until it is sent', async () => {
    const { ReviewHost } = await import('../src/review/ReviewHost.tsx');
    const s = screen(ReviewHost, { token: async () => 't', online: true, family: {}, footer: null, onScreen: () => {}, onClose: () => {}, onSeeTrends: () => {} } as never);
    await s.draw();
    expect(held()).toBe(false);
    h.review.snackbar = { undo: true };
    await s.draw();
    expect(held()).toBe(true);
    h.review.snackbar = { undo: false }; // sent: "changed" has no Undo
    await s.draw();
    expect(held()).toBe(false);
  });

  it('STORY-067 the "change it" sheet of Check this value', async () => {
    const { ChangeValue } = await import('../src/review/ChangeValue.tsx');
    const s = screen(ChangeValue, { state, store: {}, value, online: true, onClose: () => {} } as never);
    await s.draw();
    expect(held()).toBe(true);
    s.leave();
    expect(held()).toBe(false);
  });

  it('STORY-067 the unreadable row: held once something is typed', async () => {
    const { UnreadableRow } = await import('../src/review/UnreadableRow.tsx');
    const s = screen(UnreadableRow, { state, store: {}, pictures: {}, value, docDate: null, personName: 'Asha', forName: 'Asha', canAnswer: true, online: true, footer: null, onBack: () => {} } as never);
    await s.draw();
    expect(held()).toBe(false);
    const field = async (id: string) => all(await s.draw(), 'ReviewField').find((f) => f.props['testID'] === id)!.props;
    (await field('unreadable-test'))['onChangeText']('LDL');
    await s.draw();
    expect(held()).toBe(true);
    (await field('unreadable-test'))['onChangeText']('');
    await s.draw();
    expect(held()).toBe(false);
    (await field('unreadable-value'))['onChangeText']('143');
    await s.draw();
    expect(held()).toBe(true);
    s.leave();
    expect(held()).toBe(false);
  });

  it('STORY-067 the correction sheet of a report or a trend, while it is open', async () => {
    const { CorrectionSheet } = await import('../src/corrections/CorrectionSheet.tsx');
    const s = screen(CorrectionSheet, { valueId: 'v1', personName: 'Asha', token: async () => null, online: true, corrected: false, onClose: () => {}, onSaved: () => {}, onRefused: () => {} } as never);
    await s.draw();
    expect(held()).toBe(true);
    s.leave();
    expect(held()).toBe(false);
  });
});

describe('STORY-067 the family forms hold a link', () => {
  it('STORY-067 "Add person" and "Invite someone", not the family list', async () => {
    const { FamilyFlow } = await import('../src/FamilyFlow.tsx');
    const api = { loadFamilyRows: async () => ({ ok: true }), recordedProfiles: async () => [], listWithdrawn: async () => ({ ok: true, withdrawn: [] }), loadLeaveRows: async () => ({ ok: false }) };
    const s = screen(FamilyFlow, { api, token: async () => 't', start: 'family', online: true, onExit: () => {} } as never);
    for (const [open, form] of [['onAdd', 'AddPersonScreen'], ['onInvite', 'InviteCreateScreen']] as const) {
      const list = await s.first('FamilyScreen');
      expect(held()).toBe(false);
      list[open]();
      const at = await s.first(form);
      expect(held()).toBe(true);
      at['onBack']();
      await s.draw();
      expect(held()).toBe(false);
    }
  });
});

describe('STORY-120 OD-046 Android Back from the list of values', () => {
  it('STORY-120 OD-046 an answer still held is sent before Home is drawn, as with the Back on the screen; nothing held: Back is the app\'s', async () => {
    const { ReviewHost } = await import('../src/review/ReviewHost.tsx');
    const backRef = { current: null as null | (() => boolean) };
    const onClose = vi.fn();
    const s = screen(ReviewHost, { token: async () => 't', online: true, family: {}, footer: null, onScreen: () => {}, onClose, onSeeTrends: () => {}, backRef } as never);
    await s.draw();
    h.held = false;
    expect(backRef.current!()).toBe(false);
    h.held = true;
    expect(backRef.current!()).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    h.left!();
    await tick();
    expect(onClose).toHaveBeenCalledTimes(1);
    h.held = false;
  });
});
