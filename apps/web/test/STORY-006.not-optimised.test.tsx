// STORY-006 AC3 and AC10 (web, design decision 123): the engine port says why nothing was made smaller, a failure label survives the workers, and the check screen shows exactly one size line.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

const engine = vi.hoisted(() => ({ analyseFile: vi.fn(), optimiseFile: vi.fn(), processFile: vi.fn(), readBlank: vi.fn(), readImages: vi.fn(), readTexts: vi.fn() }));
vi.mock('../src/engines/pipeline.ts', () => engine);
const core = vi.hoisted(() => ({ optimiseDigital: vi.fn() }));
vi.mock('@fhr/core/extraction/optimise', () => core);
const { browserPorts } = await import('../src/upload/ports.ts');
const { UploadReview } = await import('../src/upload/UploadReview.tsx');

const layout = (page: number) => ({ page, width: 595, height: 842, items: page === 1 ? [{ text: 'Haemoglobin 13.5 g/dL', x: 50, y: 300, w: 200, h: 10 }] : [], graphicsAreaFraction: 0 });
const optimise = () => browserPorts({ api: {} as never, token: async () => 't' }).engines.optimise(Uint8Array.of(1), Uint8Array.of(2));

beforeEach(() => {
  engine.analyseFile.mockResolvedValue([layout(1), layout(2)]);
  engine.readBlank.mockResolvedValue([false, true]);
  engine.readImages.mockResolvedValue({ pages: [{ images: [], invisibleText: false }, { images: [], invisibleText: false }], metadata: { producer: null, creator: null } });
  engine.optimiseFile.mockReset().mockResolvedValue({ ok: true, bytes: Uint8Array.of(3), pageCount: 1, removedPageCount: 1, label: null });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('STORY-006 AC10 the browser port says whether nothing was to do or something failed', () => {
  it('STORY-006 AC3 no page to take out', async () => {
    engine.readBlank.mockResolvedValue([false, false]);
    expect(await optimise()).toEqual({ ok: false, reason: 'nothing_to_remove' });
  });
  it.each([
    ['the pages cannot be read', () => engine.analyseFile.mockResolvedValue(null)], ['the blank check could not be made', () => engine.readBlank.mockResolvedValue(null)],
    ['the blank check counts other pages', () => engine.readBlank.mockResolvedValue([true])], ['the pictures cannot be read', () => engine.readImages.mockResolvedValue(null)],
    ['the removal timed out', () => engine.optimiseFile.mockResolvedValue({ ok: false, reason: 'timeout' })],
  ])('STORY-006 AC10 a failure when %s', async (_n, arrange) => {
    arrange();
    const r = await optimise();
    expect(r.ok).toBe(false);
    expect((r as { reason?: string }).reason).not.toBe('nothing_to_remove');
  });
  it('STORY-006 AC10 the label of a removal that failed is passed on', async () => {
    engine.optimiseFile.mockResolvedValue({ ok: true, bytes: Uint8Array.of(3), pageCount: 2, removedPageCount: 0, label: 'not_optimised' });
    expect(await optimise()).toMatchObject({ ok: true, label: 'not_optimised' });
  });
});

describe('STORY-006 AC10 the label survives the web workers', () => {
  it('STORY-006 AC10 the editor worker posts it', async () => {
    const posted: unknown[] = []; let onMessage: ((e: { data: unknown }) => void) | undefined;
    vi.stubGlobal('self', { addEventListener: (_t: string, f: (e: { data: unknown }) => void) => { onMessage ??= f; }, postMessage: (m: unknown) => { posted.push(m); } });
    core.optimiseDigital.mockResolvedValue({ ok: true, bytes: Uint8Array.of(3), pageCount: 2, removedPageCount: 0, label: 'not_optimised' });
    await import('../src/engines/editor.worker.ts');
    onMessage!({ data: { type: 'optimise', id: 1, bytes: new ArrayBuffer(1), plan: { remove: [2], kinds: ['blank'] } } });
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({ type: 'optimised', ok: true, label: 'not_optimised' });
  });
  it('STORY-006 AC10 the pipeline hands it to the port', async () => {
    class FakeWorker {
      private f: ((e: { data: unknown }) => void)[] = [];
      addEventListener(t: string, f: (e: { data: unknown }) => void) { if (t === 'message') this.f.push(f); }
      removeEventListener() {}
      terminate() {}
      postMessage(m: { type: string; id: number }) { if (m.type === 'optimise') queueMicrotask(() => { for (const f of this.f) f({ data: { type: 'optimised', id: m.id, ok: true, bytes: new ArrayBuffer(1), pageCount: 2, removedPageCount: 0, label: 'not_optimised' } }); }); }
    }
    vi.stubGlobal('Worker', FakeWorker);
    const real = await vi.importActual<typeof import('../src/engines/pipeline.ts')>('../src/engines/pipeline.ts');
    expect(await real.optimiseFile(Uint8Array.of(1), { remove: [2], kinds: ['blank'] })).toMatchObject({ ok: true, label: 'not_optimised' });
    real.stopEngines();
  });
});

describe('STORY-006 AC5 exactly one size line on the check screen', () => {
  const i18n = createI18n({ locale: 'en-IN' }).instance;
  const ids = ['upload-same-size', 'upload-made-smaller', 'upload-not-optimised', 'upload-photos-as-is'];
  const draw = (kind: 'same_size' | 'made_smaller' | 'not_optimised' | 'photo', look: 'standard' | 'calm', beforeBytes = 400_000, afterBytes = 390_000) => renderToString(
    <I18nextProvider i18n={i18n}><UploadReview person="A" look={look} online saving={false} failed={false} onSave={() => {}} onCancel={() => {}} result={{ kind, beforeBytes, afterBytes, keptPages: 2, removedPages: 0 }} /></I18nextProvider>).replace(/<!-- -->/g, '');
  it.each(['standard', 'calm'] as const)('STORY-006 AC5 %s', (look) => {
    for (const [kind, id] of [['same_size', ids[0]], ['made_smaller', ids[1]], ['not_optimised', ids[2]], ['photo', ids[3]]] as const) {
      const html = draw(kind, look);
      expect(ids.filter((i) => html.includes(`data-testid="${i}"`)), kind).toEqual([id]);
    }
    expect(draw('same_size', look)).toContain('File size: 390 KB. It stays about the same.');
  });
  it.each([['4 KB', 4_400, 3_900], ['1.11 MB', 1_114_000, 1_106_000]])('STORY-006 AC5 both sizes read "%s": the same-size line, never "Made smaller: A to A"', (shown, before, after) => {
    const html = draw('made_smaller', 'standard', before, after);
    expect(ids.filter((i) => html.includes(`data-testid="${i}"`))).toEqual(['upload-same-size']);
    expect(html).toContain(`File size: ${shown}. It stays about the same.`);
  });
});
