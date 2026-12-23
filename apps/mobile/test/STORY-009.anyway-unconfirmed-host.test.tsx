// STORY-009 with STORY-006: the host of the upload screens after "Save anyway" and a `complete` that fails: unconfirmed, the next press asks about the same report, and the person it was sent for stays.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const hoisted = vi.hoisted(() => ({ runner: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner>, complete: vi.fn(), createUpload: vi.fn() }));
vi.mock('react', async (original) => {
  const { flowRunner: make } = await import('./helpers/flow-runner.ts');
  hoisted.runner = make();
  const hooks = hoisted.runner.hooks;
  return { ...(await original<typeof import('react')>()), ...hooks, useMemo: (fn: () => unknown, deps: unknown[]) => (hooks.useCallback(fn(), deps) as unknown) };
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
  api: { createUpload: hoisted.createUpload, savePages: async () => true, put: async () => true, complete: hoisted.complete, findDuplicateDocuments: async () => ({ ok: true, matches: [{ documentId: 'doc-old', profileId: 'asha', docDate: null, savedOn: '2026-12-01', inTrash: false, deletedAt: null }] }) },
  log: () => {},
});
vi.mock('react-native', async () => {
  const { reactNativeStub } = await import('./helpers/rn-stub.tsx');
  const extra: Record<string, unknown> = { BackHandler: { addEventListener: () => ({ remove: () => {} }) }, AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} } };
  return new Proxy(reactNativeStub as Record<string, unknown>, { get: (t, k: string) => extra[k] ?? t[k], has: (t, k: string) => k in extra || k in t });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
vi.mock('../src/upload/picker.ts', async (original) => ({ ...(await original<typeof import('../src/upload/picker.ts')>()), pickFiles: async () => ({ ok: true, uris: ['u'] }) }));
vi.mock('../src/upload/intake.ts', async (original) => ({ ...(await original<typeof import('../src/upload/intake.ts')>()), copyMany: async () => ({ ok: true, copies: [{ ok: true, file: { type: 'application/pdf', size: 3, read: async () => new Uint8Array([1, 2, 3]) }, discard: async () => {} }] }) }));

const { UploadHost } = await import('../src/upload/UploadHost.tsx');
const tick = () => new Promise((r) => setTimeout(r, 0));
const values = (personId: string) => ({ personId, docType: 'lab_report', docDate: null, lab: null, doctor: null });

beforeEach(() => {
  hoisted.runner!.reset();
  hoisted.complete.mockReset().mockResolvedValueOnce('failed').mockResolvedValueOnce('ready');
  hoisted.createUpload.mockReset().mockResolvedValue({ ok: true, documentId: 'doc-new', url: 'u', headers: {}, duplicate: true });
});

describe('STORY-009 STORY-006 Save anyway, then complete fails, in the upload host', () => {
  it('STORY-009 STORY-006 the next press asks about the same report and saves it for the person it was sent for', async () => {
    const native = () => ({ picker: {}, intake: { srcOf: () => null, endJob: async () => {} }, sweepEngineTemps: async () => {}, stopEngines: async () => {}, upload: () => ({ ports: ports(), takeTexts: () => [], photoPorts: () => ({}) }) });
    const props = { api: {} as never, token: async () => 't', online: true, native: native as never, children: () => null };
    const draw = () => hoisted.runner!.settle(UploadHost, props);
    await draw();
    all(await draw(), 'Page')[0]!.props['entry'].onOpen();
    all(await draw(), 'UploadSourceSheet')[0]!.props['onChooseFile']();
    for (let i = 0; i < 10; i++) await tick();
    all(await draw(), 'UploadPersonScreen')[0]!.props['onChoose']('asha');
    all(await draw(), 'UploadPersonScreen')[0]!.props['onContinue']();
    for (let i = 0; i < 10; i++) await tick();
    const review = async () => all(await draw(), 'UploadReview')[0]!.props;
    const press = async (who: string) => { (await review())['onSave'](values(who)); for (let i = 0; i < 10; i++) await tick(); };
    expect((await review())['unsure']).toBeFalsy();
    await press('asha');
    expect(await review()).toMatchObject({ unsure: true, failed: false, saving: false });
    await press('ravi');
    expect(hoisted.complete.mock.calls).toEqual([['doc-new'], ['doc-new']]);
    expect(hoisted.createUpload).toHaveBeenCalledTimes(1);
    const saved = all(await draw(), 'UploadSaved')[0]!.props;
    expect(saved['personName']).toBe('Asha');
  });
});
