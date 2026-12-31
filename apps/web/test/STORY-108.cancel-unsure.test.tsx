// STORY-108 (design, S5-A12): Cancel while a save had no answer says the report may be there; an ordinary Cancel says that the report was not saved (STORY-011, contract UPLOAD-LEAVE, part A).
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
const PDF = { type: 'application/pdf', size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
const values = (personId: string) => ({ personId, docType: 'lab_report', docDate: null, lab: null, doctor: null });

beforeEach(() => {
  hoisted.runner!.reset();
  hoisted.complete.mockReset().mockResolvedValue('failed');
  hoisted.abandon.mockReset().mockResolvedValue(true);
  hoisted.createUpload.mockReset().mockResolvedValue({ ok: true, documentId: 'doc-new', url: 'u', headers: {}, duplicate: true });
});

async function atReview() {
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => { f(); return 0; });
  vi.stubGlobal('document', { querySelector: () => null, getElementById: () => null, activeElement: null, body: null });
  vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {}, setTimeout: () => 0, clearTimeout: () => {} });
  const props = { api: {} as never, token: async () => 't', online: true, children: (x: unknown) => x as never };
  const draw = () => hoisted.runner!.settle(UploadHost, props);
  const pick = async () => { all(await draw(), 'UploadDialog')[0]!.props['onFile'](PDF); };
  const open = async () => { all(await draw(), 'AddReportFab')[0]!.props['onOpen'](); };
  const settle = async () => { for (let i = 0; i < 10; i++) { await draw(); await tick(); } };
  await draw(); await open(); await pick();
  const person = async () => all(await draw(), 'UploadPersonScreen')[0]!.props;
  const toReview = async () => { (await person())['onChoose']('asha'); (await person())['onContinue'](); await settle(); };
  const review = async () => all(await draw(), 'UploadReview')[0]!.props;
  const p = async (id: string) => all(await draw(), 'p').filter((n) => n.props['data-testid'] === id).length;
  const note = async () => all(await draw(), 'Snackbar');
  const said = async () => ({ notSaved: (await note()).length, maybe: await p('upload-dropped-unsure'), skipped: await p('upload-skipped') });
  return { draw, open, person, toReview, review, settle, note, said };
}

describe('STORY-011 leaving "Check before saving" on the web without saving', () => {
  it('STORY-011 Cancel says that the report was not saved, in a note with no button', async () => {
    const s = await atReview(); await s.toReview();
    (await s.review())['onCancel'](); await s.settle();
    expect(await s.said()).toEqual({ notSaved: 1, maybe: 0, skipped: 0 });
    const n = (await s.note())[0]!.props;
    expect([n['testId'], n['message'], n['onUndo']]).toEqual(['upload-not-saved', 'upload.notSaved', undefined]);
  });
  it.each(['its own end', 'the next "Add a report"', 'a file dropped on the page', 'several files dropped on the page'])('STORY-011 the note goes with %s', async (how) => {
    const s = await atReview(); await s.toReview();
    (await s.review())['onCancel'](); await s.settle();
    if (how === 'its own end') (await s.note())[0]!.props['onDismiss']();
    else if (how === 'the next "Add a report"') await s.open();
    else {
      const files = how === 'a file dropped on the page' ? [PDF] : [PDF, PDF];
      all(await s.draw(), 'section').find((n) => n.props['data-testid'] === 'upload-dropzone')!.props['onDrop']({ preventDefault: () => {}, dataTransfer: { items: [], files } });
    }
    await s.settle();
    if (how === 'a file dropped on the page') { (await s.person())['onCancel'](); await s.settle(); } // the page is not drawn while the flow is open
    expect((await s.said()).notSaved).toBe(0);
  });
  it('STORY-011 while saving only "may not be saved" is said, never "was not saved"', async () => {
    hoisted.complete.mockReturnValue(new Promise(() => {}));
    const s = await atReview(); await s.toReview();
    (await s.review())['onSave'](values('asha')); await s.settle();
    (await s.review())['onCancel'](); await s.settle();
    expect(await s.said()).toEqual({ notSaved: 0, maybe: 1, skipped: 0 });
  });
  it('STORY-011 after "Skip" only the skipped note is shown', async () => {
    const s = await atReview(); await s.toReview();
    (await s.review())['onSkip'](); await s.settle();
    expect(await s.said()).toEqual({ notSaved: 0, maybe: 0, skipped: 1 });
  });
  it('STORY-011 Cancel before the check screen says nothing', async () => {
    const s = await atReview();
    (await s.person())['onCancel'](); await s.settle();
    expect(await s.said()).toEqual({ notSaved: 0, maybe: 0, skipped: 0 });
  });
});

describe('STORY-108 Cancel while the save had no answer', () => {
  it.each([['had no answer', 'failed', true], ['was never pressed', null, false]] as const)('STORY-108 Cancel after a save that %s', async (_n, answer, said) => {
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
    if (answer) { (await review())['onSave'](values('asha')); for (let i = 0; i < 10; i++) await tick(); }
    (await review())['onCancel']();
    for (let i = 0; i < 10; i++) { await draw(); await tick(); }
    expect(all(await draw(), 'p').some((n) => n.props['data-testid'] === 'upload-dropped-unsure')).toBe(said);
  });
});
