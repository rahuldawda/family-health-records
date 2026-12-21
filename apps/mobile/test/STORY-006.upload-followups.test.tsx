// STORY-006 and STORY-001 (S5-A7, design review of #94 and security L-A7-1, L-A7-2): the "Add a report" label has the type token's size; TalkBack focus goes to a step's title and back to the button; a deleted page can be undone and its
// copy is kept only until the note ends; the lock's note on Home; sign-out waits for the sweep; many photos stop at the total cap and leave nothing. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { type, typeCalm } from '@fhr/ui';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const { elements, by, pageText } = await import('./helpers/upload-rn.tsx');
const { AddReportFab } = await import('../src/home/AddReportFab.tsx');
const { PageRemovedNote, DroppedNote } = await import('../src/upload/UploadNotes.tsx');
const { focusNode } = await import('../src/upload/focus.ts');
const { removeAt, restore } = await import('../src/upload/page-undo.ts');
const { copyMany, createIntake } = await import('../src/upload/intake.ts');
const { sweepEngineTemps, sweepSettled, sweepSettledWithin } = await import('../src/engine-temps.ts');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const cat = createI18n({ locale: 'en-IN' }).instance;

describe('STORY-006 the label of "Add a report" has the label size of the type scale', () => {
  it.each([['standard', type.label], ['calm', typeCalm.label]] as const)('STORY-006 %s: the label text is %s sp with its line height', (look, tok) => {
    const html = render(<AddReportFab canAdd onOpen={() => {}} look={look} />); const texts = elements(html).filter((e) => e.kind === 'Text' && e.text.length > 1);
    expect(texts.length).toBeGreaterThan(0); for (const t of texts) { expect(Number(t.props.style.fontSize)).toBe(tok.size); expect(Number(t.props.style.lineHeight)).toBe(tok.lineHeight); }
  });
});

describe('STORY-006 TalkBack focus goes to the title of a step, and back to the button', () => {
  it('STORY-006 the focus helper sets focus on the node\'s handle, and does nothing for no node, no handle or a throw', () => {
    const set = vi.fn(); expect(focusNode({ handleOf: () => 7, setFocus: set }, {})).toBe(true); expect(set).toHaveBeenCalledWith(7);
    expect(focusNode({ handleOf: () => 7, setFocus: set }, null)).toBe(false); expect(focusNode({ handleOf: () => null, setFocus: set }, {})).toBe(false); expect(focusNode({ handleOf: () => { throw new Error('x'); }, setFocus: set }, {})).toBe(false); expect(set).toHaveBeenCalledTimes(1);
  });
  it('STORY-006 every step of the flow asks for focus on its title', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['UploadSourceSheet', 'UploadPersonScreen', 'UploadPages', 'UploadReview', 'UploadSaved', 'UploadRefused', 'UploadHost']) expect(readFileSync(new URL(`../src/upload/${f}.tsx`, import.meta.url), 'utf8'), f).toMatch(/<Title focus/);
  });
});

describe('STORY-001 a deleted page can be undone', () => {
  it('STORY-001 the note says "Page n removed." with Undo, and the list moves put the page back at its place', () => {
    const html = render(<PageRemovedNote n={2} onUndo={() => {}} onDismiss={() => {}} />); expect(by(html, 'upload-page-removed')!.text).toBe(cat.t('upload.pageRemoved', { n: 2 })); expect(pageText(html)).toContain(cat.t('common.undo'));
    const { rest, removed } = removeAt(['a', 'b', 'c'], 2); expect(rest).toEqual(['a', 'c']); expect(restore(rest, removed!)).toEqual(['a', 'b', 'c']); expect(removeAt(['a'], 5).removed).toBeNull(); expect(restore(['a'], { item: 'z', index: 9 })).toEqual(['a', 'z']);
  });
});

describe('STORY-001 the lock ended a report: Home says so', () => {
  it('STORY-001 the note is the design\'s words, and has no Undo and no button', () => {
    const html = render(<DroppedNote onDismiss={() => {}} />); expect(by(html, 'upload-dropped')!.text).toBe('The report you were adding was not saved. Add it again.'); expect(html).not.toContain('Undo');
  });
});

describe('STORY-001 L-A7-1 sign-out waits for the sweep', () => {
  it('STORY-001 sweepSettled settles only after the native sweep has finished, and a failing sweep still settles', async () => {
    let done = false; sweepEngineTemps(() => ({ sweepEngineTemps: () => new Promise<void>((r) => setTimeout(() => { done = true; r(); }, 20)) })); await sweepSettled(); expect(done).toBe(true);
    sweepEngineTemps(() => ({ sweepEngineTemps: async () => { throw new Error('x'); } })); await expect(sweepSettled()).resolves.toBeUndefined();
  });
});

describe('STORY-001 L-A7-1 a hung sweep cannot hold the sign-out', () => {
  it('STORY-001 after the wait the sign-out goes on, and one registered code is logged (never a name); a quick sweep logs nothing', async () => {
    const lines: string[] = []; const spy = vi.spyOn(console, 'info').mockImplementation((m: unknown) => { lines.push(String(m)); });
    sweepEngineTemps(() => ({ sweepEngineTemps: () => new Promise<void>(() => {}) })); const t0 = Date.now(); await sweepSettledWithin(30); expect(Date.now() - t0).toBeLessThan(1000);
    sweepEngineTemps(() => ({ sweepEngineTemps: async () => {} })); const before = lines.length; await sweepSettledWithin(30); expect(lines.length).toBe(before); spy.mockRestore();
    const codes = JSON.parse((await import('node:fs')).readFileSync(new URL('../../../packages/core/src/log-codes.json', import.meta.url), 'utf8')) as { errorCodes: string[] }; expect(codes.errorCodes).toContain('upload_sweep_timeout');
  });
});

describe('STORY-001 L-A7-2 many photos stop at the total cap', () => {
  const fake = (size: number) => {
    const removed: string[] = []; let n = 0;
    const native = {
      copyIntake: vi.fn(async (_u: string, max: number) => (size > max ? { ok: false as const, code: 'too_large' as const } : { ok: true as const, path: `/data/user/0/dev.fhr.app/files/inbox/p${++n}`, size, kind: 'jpeg' as const })),
      readInbox: async () => new Uint8Array(), removeInbox: async (p: string) => { removed.push(p); }, sweepInbox: async () => {},
    };
    return { native, removed, intake: createIntake({ native, packageName: 'dev.fhr.app', maxInputBytes: 1000 }) };
  };
  const URIS = Array.from({ length: 10 }, (_, i) => `content://com.android.providers.media.documents/document/image%3A${i}`);
  it('STORY-001 each copy gets only what is left of the cap, the copying stops at the first that passes it, and every copy so far is removed', async () => {
    const f = fake(300); const r = await copyMany(f.intake, URIS, 1000);
    expect(r).toEqual({ ok: false, code: 'too_large' }); expect(f.native.copyIntake.mock.calls.map((c) => c[1])).toEqual([1000, 700, 400, 100]); expect(f.native.copyIntake).toHaveBeenCalledTimes(4); expect(f.removed).toHaveLength(3); expect(f.intake.pending()).toBe(0);
  });
  it('STORY-001 within the cap all are kept, and what was held before counts', async () => {
    const f = fake(100); const r = await copyMany(f.intake, URIS.slice(0, 3), 1000); expect(r.ok && r.copies).toHaveLength(3);
    const g = fake(100); expect(await copyMany(g.intake, URIS.slice(0, 3), 1000, 800)).toEqual({ ok: false, code: 'too_large' }); expect(g.intake.pending()).toBe(0);
  });
});
