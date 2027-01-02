// STORY-108 (design section 114 Lows): the "may be saved" note also after Cancel during the first "Saving..."; a newly dropped file clears it; the room of "Check them" is kept, so "Done" does not move.
import { renderToString } from 'react-dom/server';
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
const { UploadSaved } = await import('../src/upload/UploadSaved.tsx');
const tick = () => new Promise((r) => setTimeout(r, 0));
const values = (personId: string) => ({ personId, docType: 'lab_report', docDate: null, lab: null, doctor: null });

beforeEach(() => {
  hoisted.runner!.reset();
  hoisted.complete.mockReset().mockResolvedValue('failed');
  hoisted.abandon.mockReset().mockResolvedValue(true);
  hoisted.createUpload.mockReset().mockResolvedValue({ ok: true, documentId: 'doc-new', url: 'u', headers: {}, duplicate: true });
});

const flush = async () => { for (let i = 0; i < 10; i++) await tick(); };
const file = { type: 'application/pdf', size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
/** A report cancelled on UP-7: after no answer, or while the first "Saving..." is still on the button. */
async function cancelled(answer: 'none' | 'running') {
  if (answer === 'running') hoisted.complete.mockReturnValue(new Promise(() => {}));
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => { f(); return 0; });
  vi.stubGlobal('document', { querySelector: () => null, getElementById: () => null, activeElement: null, body: null });
  const listeners = new Map<string, (e: unknown) => void>();
  vi.stubGlobal('window', { addEventListener: (k: string, f: (e: unknown) => void) => { listeners.set(k, f); }, removeEventListener: (k: string) => { listeners.delete(k); } });
  const props = { api: {} as never, token: async () => 't', online: true, children: (x: unknown) => x as never };
  const draw = () => hoisted.runner!.settle(UploadHost, props);
  await draw();
  all(await draw(), 'AddReportFab')[0]!.props['onOpen']();
  all(await draw(), 'UploadDialog')[0]!.props['onFile'](file);
  all(await draw(), 'UploadPersonScreen')[0]!.props['onChoose']('asha');
  all(await draw(), 'UploadPersonScreen')[0]!.props['onContinue']();
  await flush();
  const review = async () => all(await draw(), 'UploadReview')[0]!.props;
  (await review())['onSave'](values('asha'));
  await flush();
  expect((await review())['saving']).toBe(answer === 'running');
  (await review())['onCancel']();
  for (let i = 0; i < 10; i++) { await draw(); await tick(); }
  const noted = async () => all(await draw(), 'p').some((n) => n.props['data-testid'] === 'upload-dropped-unsure');
  const drop = (files: unknown[]) => listeners.get('drop')!({ preventDefault: () => {}, dataTransfer: { types: ['Files'], items: [], files } });
  return { draw, noted, drop };
}

describe('STORY-108 the "may be saved" note on the web', () => {
  it('STORY-108 AC11 Cancel during the first "Saving..." says the report may be saved', async () => {
    const { noted } = await cancelled('running');
    expect(await noted()).toBe(true);
  });
  it.each([['one file', [file]], ['two files, which are refused', [file, file]]])('STORY-108 AC11 dropping %s clears the note', async (_n, files) => {
    const { draw, noted, drop } = await cancelled('none');
    expect(await noted()).toBe(true);
    await draw(); drop(files);
    await flush();
    const person = all(await draw(), 'UploadPersonScreen')[0];
    if (person) { person.props['onCancel'](); await flush(); }
    expect(await noted()).toBe(false);
  });
});

describe('STORY-108 AC14 "Check them" arriving late does not move "Done"', () => {
  const result = (toCheck: number) => ({ kind: 'made_smaller', beforeBytes: 2, afterBytes: 1, keptPages: 1, removedPages: 0, hasText: true, values: { state: 'saved', count: 3, toCheck, unreadPages: 0, unreadRows: 0, dated: true } }) as never;
  const html = (toCheck: number, onCheck?: () => void) => renderToString(<UploadSaved look="calm" result={result(toCheck)} personName="Asha Synthetic" onDone={() => {}} onCheck={onCheck} />);
  const buttons = (h: string) => [...h.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
  it('STORY-108 AC14 until it is offered its room is kept above "Done", with nothing to see, read or press', () => {
    const [room, done] = buttons(html(1));
    const [offered] = buttons(html(1, () => {}));
    expect(done).toContain('upload-done');
    expect(room).toContain('upload-space');
    expect(room).toContain('aria-hidden="true"');
    expect(room).toContain('disabled=""');
    expect(room).not.toContain('data-testid');
    // the same button classes, so the same height
    expect(/class="([^"]*)"/.exec(room!)![1]!.replace(' upload-space', '')).toBe(/class="([^"]*)"/.exec(offered!)![1]);
  });
  it('STORY-108 AC14 no room when nothing waits', () => {
    expect(buttons(html(0))).toHaveLength(1);
  });
});
