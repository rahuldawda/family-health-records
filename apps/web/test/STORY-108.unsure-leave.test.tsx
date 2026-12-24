// STORY-108 on top of STORY-006: however the check screen is left while a save has no answer, the unfinished upload is given up.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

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
vi.mock('../src/upload/ports.ts', () => ({ uploadCap: () => 1_000_000, browserPorts: () => ({ ...ports(), takeTexts: () => [], forget: () => {} }) }));
vi.mock('../src/engines/pipeline.ts', () => ({ stopEngines: () => {} }));

const { UploadHost } = await import('../src/upload/UploadHost.tsx');
const tick = () => new Promise((r) => setTimeout(r, 0));
const values = (personId: string) => ({ personId, docType: 'lab_report', docDate: null, lab: null, doctor: null });

beforeEach(() => {
  hoisted.runner!.reset();
  hoisted.complete.mockReset().mockResolvedValue('failed');
  hoisted.abandon.mockReset().mockResolvedValue(true);
  hoisted.createUpload.mockReset().mockResolvedValue({ ok: true, documentId: 'doc-new', url: 'u', headers: {}, duplicate: true });
});

describe('STORY-108 leaving the check screen with no answer', () => {
  it('STORY-108 Cancel gives the upload up, once, and nothing is given up while the screen is open', async () => {
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => { f(); return 0; });
    vi.stubGlobal('document', { querySelector: () => null, getElementById: () => null, activeElement: null, body: null });
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    const props = { api: {} as never, token: async () => 't', online: true, children: (x: unknown) => x as never };
    const draw = () => hoisted.runner!.settle(UploadHost, props);
    await draw();
    all(await draw(), 'AddReportFab')[0]!.props['onOpen']();
    all(await draw(), 'UploadDialog')[0]!.props['onFile']({ type: 'application/pdf', size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer });
    all(await draw(), 'UploadPersonScreen')[0]!.props['onChoose']('asha');
    all(await draw(), 'UploadPersonScreen')[0]!.props['onContinue']();
    for (let i = 0; i < 10; i++) await tick();
    const review = async () => all(await draw(), 'UploadReview')[0]!.props;
    const press = async (who: string) => { (await review())['onSave'](values(who)); for (let i = 0; i < 10; i++) await tick(); };
    await press('asha');
    expect(await review()).toMatchObject({ unsure: true });
    expect(hoisted.abandon).not.toHaveBeenCalled();
    (await review())['onCancel']();
    for (let i = 0; i < 10; i++) { await draw(); await tick(); }
    expect(hoisted.abandon.mock.calls).toEqual([['doc-new']]);
  });
});
