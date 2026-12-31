// STORY-108 (design section 114 Lows): after Cancel or Back on UP-7 while the report may be saved, Home says so, as after the app lock.
// STORY-011 (contract UPLOAD-LEAVE, part A): after any other Cancel or Back on UP-7 Home says that the report was not saved.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const phone = vi.hoisted(() => ({ back: null as null | (() => boolean), said: vi.fn() }));
const hoisted = vi.hoisted(() => ({ runner: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner>, complete: vi.fn(), createUpload: vi.fn(), abandon: vi.fn() }));
vi.mock('react', async (original) => {
  const { flowRunner: make } = await import('./helpers/flow-runner.ts');
  hoisted.runner = make();
  const hooks = hoisted.runner.hooks;
  // the runner runs no clean-up of an effect; React does, so this does too
  const useEffect = (fn: () => unknown, deps?: unknown[]) => { const last = hooks.useRef(null) as { current: null | (() => void) }; hooks.useEffect(() => { last.current?.(); const c = fn(); last.current = typeof c === 'function' ? (c as () => void) : null; }, deps); };
  return { ...(await original<typeof import('react')>()), ...hooks, useEffect, useMemo: (fn: () => unknown, deps: unknown[]) => (hooks.useCallback(fn(), deps) as unknown) };
});
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));
const PEOPLE = [{ id: 'asha', name: 'Asha', isYou: true, waiting: false }, { id: 'ravi', name: 'Ravi', isYou: false, waiting: false }];
vi.mock('@fhr/core', async (original) => ({
  ...(await original<typeof import('@fhr/core')>()),
  loadUploadFamily: async () => ({ fam: { role: 'owner', ownProfileId: 'asha' } }),
  uploadPool: () => ({ people: PEOPLE, allowedIds: ['asha', 'ravi'] }),
}));
const ports = () => ({
  limits: { maxUploadBytes: null },
  engines: { strip: async (b: Uint8Array) => ({ ok: true, bytes: b, pageCount: 1 }), optimise: async () => ({ ok: false }), cleanImage: async (b: Uint8Array) => ({ ok: true, bytes: b }), pageTexts: async () => [] },
  hash: async () => 'a'.repeat(64),
  api: { createUpload: hoisted.createUpload, savePages: async () => true, put: async () => true, complete: hoisted.complete, abandonUpload: hoisted.abandon, findDuplicateDocuments: async () => ({ ok: true, matches: [{ documentId: 'doc-old', profileId: 'asha', docDate: null, savedOn: '2026-12-01', inTrash: false, deletedAt: null }] }) },
  log: () => {},
});
vi.mock('react-native', async () => {
  const { reactNativeStub } = await import('./helpers/rn-stub.tsx');
  const extra: Record<string, unknown> = { BackHandler: { addEventListener: (_e: string, f: () => boolean) => { phone.back = f; return { remove: () => {} }; } }, AccessibilityInfo: { announceForAccessibility: phone.said, setAccessibilityFocus: () => {} } };
  return new Proxy(reactNativeStub as Record<string, unknown>, { get: (t, k: string) => extra[k] ?? t[k], has: (t, k: string) => k in extra || k in t });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
vi.mock('../src/upload/picker.ts', async (original) => ({ ...(await original<typeof import('../src/upload/picker.ts')>()), pickFiles: async () => ({ ok: true, uris: ['u'] }) }));
vi.mock('../src/upload/intake.ts', async (original) => ({ ...(await original<typeof import('../src/upload/intake.ts')>()), copyMany: async () => ({ ok: true, copies: [{ ok: true, file: { type: 'application/pdf', size: 3, read: async () => new Uint8Array([1, 2, 3]) }, discard: async () => {} }] }) }));

const { UploadHost } = await import('../src/upload/UploadHost.tsx');
const tick = () => new Promise((r) => setTimeout(r, 0));
const values = (personId: string) => ({ personId, docType: 'lab_report', docDate: null, lab: null, doctor: null });

beforeEach(() => {
  phone.back = null; phone.said.mockReset();
  hoisted.runner!.reset();
  hoisted.complete.mockReset().mockResolvedValue('failed');
  hoisted.abandon.mockReset().mockResolvedValue(true);
  hoisted.createUpload.mockReset().mockResolvedValue({ ok: true, documentId: 'doc-new', url: 'u', headers: {}, duplicate: true });
});

const flush = async () => { for (let i = 0; i < 10; i++) await tick(); };
async function atReview(goOn = true) {
  const native = () => ({ picker: {}, intake: { srcOf: () => null, endJob: async () => {} }, sweepEngineTemps: async () => {}, stopEngines: async () => {}, upload: () => ({ ports: ports(), takeTexts: () => [], photoPorts: () => ({}) }) });
  const props = { api: {} as never, token: async () => 't', online: true, native: native as never, children: () => null };
  const draw = () => hoisted.runner!.settle(UploadHost, props);
  await draw();
  const open = async () => { all(await draw(), 'Page')[0]!.props['entry'].onOpen(); };
  await open();
  all(await draw(), 'UploadSourceSheet')[0]!.props['onChooseFile']();
  await flush();
  all(await draw(), 'UploadPersonScreen')[0]!.props['onChoose']('asha');
  if (goOn) all(await draw(), 'UploadPersonScreen')[0]!.props['onContinue']();
  await flush();
  const review = async () => all(await draw(), 'UploadReview')[0]!.props;
  const save = async () => { (await review())['onSave'](values('asha')); await flush(); };
  const settle = async () => { for (let i = 0; i < 10; i++) { await draw(); await tick(); } };
  const notes = async () => all(await draw(), 'DroppedNote');
  return { draw, open, review, save, settle, notes };
}

describe('STORY-108 AC11 Cancel on Android while the report may be saved', () => {
  it.each([['Cancel', 'after no answer'], ['Cancel', 'during the first "Saving..."'], ['Back', 'after no answer'], ['Back', 'during the first "Saving..."']])('STORY-108 AC11 %s %s says it may be saved', async (how, when) => {
    if (when !== 'after no answer') hoisted.complete.mockReturnValue(new Promise(() => {}));
    const s = await atReview();
    await s.save();
    if (how === 'Cancel') (await s.review())['onCancel'](); else { await s.draw(); expect(phone.back!()).toBe(true); }
    await s.settle();
    const notes = await s.notes();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.props['unsure']).toBe(true);
    expect(phone.said.mock.calls).toEqual([['upload.droppedUnsure']]);
    // the button does not pull TalkBack off the note, as after "Skip"
    expect(all(await s.draw(), 'Page')[0]!.props['entry'].focusKey).toBe(0);
  });
  it.each(['its own end', 'the next "Add a report"'])('STORY-108 AC11 the note goes with %s', async (how) => {
    const s = await atReview();
    await s.save();
    (await s.review())['onCancel']();
    await s.settle();
    if (how === 'its own end') (await s.notes())[0]!.props['onDismiss'](); else await s.open();
    await s.settle();
    expect(await s.notes()).toHaveLength(0);
  });
});

describe('STORY-011 leaving "Check before saving" on Android without saving', () => {
  const said = async (s: Awaited<ReturnType<typeof atReview>>) => ({ notSaved: all(await s.draw(), 'NotSavedNote').length, maybe: (await s.notes()).length, skipped: all(await s.draw(), 'SkippedNote').length });
  it.each(['Cancel', 'Back'])('STORY-011 %s says once that the report was not saved, and TalkBack is not pulled to the button', async (how) => {
    const s = await atReview();
    if (how === 'Cancel') (await s.review())['onCancel'](); else { await s.draw(); expect(phone.back!()).toBe(true); expect(phone.back!()).toBe(true); }
    await s.settle();
    expect(await said(s)).toEqual({ notSaved: 1, maybe: 0, skipped: 0 });
    expect(phone.said.mock.calls).toEqual([['upload.notSaved']]);
    expect(all(await s.draw(), 'Page')[0]!.props['entry'].focusKey).toBe(0);
  });
  it.each(['its own end', 'the next "Add a report"'])('STORY-011 the note goes with %s', async (how) => {
    const s = await atReview();
    (await s.review())['onCancel']();
    await s.settle();
    if (how === 'its own end') all(await s.draw(), 'NotSavedNote')[0]!.props['onDismiss'](); else await s.open();
    await s.settle();
    expect((await said(s)).notSaved).toBe(0);
  });
  it('STORY-011 after no answer only "may not be saved" is said, never "was not saved"', async () => {
    const s = await atReview();
    await s.save();
    (await s.review())['onCancel']();
    await s.settle();
    expect(await said(s)).toEqual({ notSaved: 0, maybe: 1, skipped: 0 });
  });
  it('STORY-011 after "Skip" only the skipped note is shown', async () => {
    const s = await atReview();
    (await s.review())['onSkip']();
    await s.settle();
    expect(await said(s)).toEqual({ notSaved: 0, maybe: 0, skipped: 1 });
  });
  it('STORY-011 Back before the check screen says nothing and gives the button its focus back', async () => {
    const s = await atReview(false);
    expect(phone.back!()).toBe(true);
    await s.settle();
    expect(await said(s)).toEqual({ notSaved: 0, maybe: 0, skipped: 0 });
    expect(phone.said).not.toHaveBeenCalled();
    expect(all(await s.draw(), 'Page')[0]!.props['entry'].focusKey).toBe(1);
  });
});
