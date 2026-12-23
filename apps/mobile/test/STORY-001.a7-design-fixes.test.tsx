// STORY-001 AC1 AC8, STORY-006 AC4 (S5-A7 design review at 1871b90, findings 1 to 4): the UP-1 sheet scrolls, TalkBack focus returns to "Add a report", the "Page removed" note never covers Done, and a failed
// family reload never blanks the name or hides the button without a word. Rendered with the shared react-native stub; ScrollView and Modal are marked so the structure can be read.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

const seen: Record<string, unknown>[] = [];
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub.tsx')).reactNativeStub as Record<string, unknown>;
  const mark = (tag: string) => (p: { children?: React.ReactNode }) => createElement('div', { 'data-kind': tag }, p.children);
  return new Proxy({}, { get: (_t, k: string) => (k === 'ScrollView' ? mark('scroll') : k === 'Modal' ? mark('modal') : stub[k]), has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
vi.mock('../src/home/AddReportFab.tsx', async (orig) => ({ ...(await orig<typeof import('../src/home/AddReportFab.tsx')>()), AddReportFab: (p: Record<string, unknown>) => { seen.push(p); return null; } }));

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};

describe('STORY-001 AC1 the UP-1 sheet scrolls at large text', () => {
  it('STORY-001 AC1 the content of a sheet (title, both rows, Cancel) sits inside a scroll view inside the modal', async () => {
    const { Sheet } = await import('../src/kit.tsx');
    const { UploadSourceSheet } = await import('../src/upload/UploadSourceSheet.tsx');
    const html = render(<Sheet onClose={noop}><UploadSourceSheet onChooseFile={noop} onChoosePhotos={noop} onCancel={noop} /></Sheet>);
    const modal = html.indexOf('data-kind="modal"'); const scroll = html.indexOf('data-kind="scroll"');
    expect(modal).toBeGreaterThanOrEqual(0); expect(scroll).toBeGreaterThan(modal);
    for (const id of ['upload-choose-file', 'upload-choose-photos', 'upload-cancel']) expect(html.indexOf(id), id).toBeGreaterThan(scroll);
  });
});

describe('STORY-001 AC8 TalkBack focus returns to "Add a report"', () => {
  it('STORY-001 AC8 Home and Calm pass the host\'s focusKey on to the button', async () => {
    const { HomeScreen } = await import('../src/HomeScreen.tsx');
    seen.length = 0;
    render(<HomeScreen addReport={{ canAdd: true, onOpen: noop, focusKey: 7 }} />);
    expect(seen.at(-1)).toMatchObject({ canAdd: true, focusKey: 7 });
    const { CalmTab } = await import('../src/CalmTab.tsx');
    seen.length = 0;
    render(<CalmTab tab="home" status="empty" role="owner" addReport={{ canAdd: true, onOpen: noop, focusKey: 9 }} {...({} as object)} />);
    expect(seen.at(-1)).toMatchObject({ canAdd: true, focusKey: 9 });
  });
});

describe('STORY-006 AC4 the "Page removed" note never covers Done on UP-5', () => {
  it('STORY-006 AC4 the note is drawn in the footer above Done, in the flow, not floating over it', async () => {
    const { UploadPages } = await import('../src/upload/UploadPages.tsx');
    const { PageRemovedNote } = await import('../src/upload/UploadNotes.tsx');
    const html = render(<UploadPages pages={[{ id: 'a', src: 'file:///x/a.jpg' }]} openPage={null} privateDir="/x" onOpen={noop} onMoveEarlier={noop} onMoveLater={noop} onDelete={noop} onAddPage={noop} onDone={noop} onCancel={noop} note={<PageRemovedNote inline n={2} onUndo={noop} onDismiss={noop} />} />);
    expect(html.indexOf('upload-page-removed')).toBeGreaterThan(0);
    expect(html.indexOf('upload-page-removed')).toBeLessThan(html.indexOf('upload-pages-done'));
    expect(html.indexOf('upload-pages-done')).toBeLessThan(html.indexOf('data-testid="upload-cancel"'));
  });
});

describe('STORY-080 STORY-001 a reload that fails keeps the last good family and says why the button is off', () => {
  it('STORY-001 AC8 a failed reload keeps what was loaded; a first failed load is null', async () => {
    const { keepLastGood } = await import('../src/upload/UploadHost.tsx');
    expect(keepLastGood({ n: 1 }, null)).toEqual({ n: 1 }); expect(keepLastGood({ n: 1 }, { n: 2 })).toEqual({ n: 2 }); expect(keepLastGood(null, null)).toBeNull();
  });
  it('STORY-001 AC8 with no family ever loaded the button is drawn disabled with its reason, not left out; a viewer still gets nothing', async () => {
    vi.doUnmock('../src/home/AddReportFab.tsx'); vi.resetModules();
    const { AddReportFab } = await import('../src/home/AddReportFab.tsx');
    const html = render(<AddReportFab unavailable onOpen={noop} />);
    expect(html).toContain('add-report'); expect(html).toContain('aria-disabled="true"');
    expect(render(<AddReportFab canAdd={false} onOpen={noop} />)).toBe('');
  });
});

describe('STORY-001 AC8 the reason for a disabled button is visible, and focus returns once', () => {
  it('STORY-001 AC8 the disabled "Add a report" shows its reason in words next to the button, Standard and Calm', async () => {
    vi.doUnmock('../src/home/AddReportFab.tsx'); vi.resetModules();
    const { AddReportFab } = await import('../src/home/AddReportFab.tsx');
    const words = 'Needs a connection. Try again when you are online.';
    for (const look of ['standard', 'calm'] as const) {
      const html = render(<AddReportFab unavailable onOpen={noop} look={look} />);
      expect(html).toContain('add-report-reason'); expect(html).toContain(words);
    }
    expect(render(<AddReportFab canAdd onOpen={noop} />)).not.toContain('add-report-reason');
  });
  it('STORY-001 AC8 a focus key is used once: the same key on a later visit to Home does nothing; a new key works', async () => {
    const { takeFocusKey, fabReserve } = await import('../src/home/AddReportFab.tsx');
    expect(takeFocusKey(undefined)).toBe(false); expect(takeFocusKey(0)).toBe(false);
    expect(takeFocusKey(5)).toBe(true); expect(takeFocusKey(5)).toBe(false); expect(takeFocusKey(6)).toBe(true);
    expect(fabReserve(1, true)).toBeGreaterThan(fabReserve(1));
  });
});
