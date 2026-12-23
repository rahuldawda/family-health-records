// STORY-006 and security S5-A7 R2, R4 (Android): PageImage, the one picture of a report page on the phone, with the same props as the web (docs/testing/s5/S5-A6.md) except that the address is a file in the app's own private
// folder. Component: apps/mobile/src/pages/PageImage.tsx   PageImage({ uri, alt, privateDir, highlight?, scale? })
//   uri: drawn only when it is `file://` + privateDir + `/` + a name, with no `..` and no second scheme; content://, http, https, data:, file:// of another folder, a path with `..`, an empty text, a text with spaces at its ends and
//        anything that is not text are NOT drawn: the fixed text of upload.pageUnavailable in an element with testID page-image-unavailable instead. The app never shows a picture it did not copy into its own folder.
//   alt: required text, read to TalkBack (accessibilityLabel) and nothing else (never the file's name or the uri); empty or missing is not drawn.
//   highlight, scale: as the web (a box in fractions of the page, 0 to 1, w and h above 0, x + w and y + h at most 1: one overlay with testID page-highlight in percent, importantForAccessibility "no-hide-descendants", no touches
//        (pointerEvents none), a border as well as a colour; anything else draws no overlay; scale above 0, default 1: the width is scale * 100 percent).
//   One Image only; it never makes a network request: the source is { uri } and nothing else (no headers, no cache hints that name a remote). No console output.
// Contract: docs/testing/s5/S5-A7.md. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
const { by, elements } = await import('./helpers/upload-rn.tsx');
const { PageImage } = await import('../src/pages/PageImage.tsx');

const DIR = '/data/user/0/dev.fhr.app/files/inbox'; const OK = `file://${DIR}/00000000-0000-4000-8000-000000000001`;
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const draw = (o: Record<string, unknown> = {}) => render(<PageImage uri={OK} alt="Page 2 of 3" privateDir={DIR} {...(o as { uri?: string })} />);
const images = (html: string) => elements(html).filter((e) => e.kind === 'Image');

describe('STORY-006 R2 PageImage draws only a file in the app\'s own folder', () => {
  it('STORY-006 R2 a copy in the private folder is drawn as one Image, with its alt for TalkBack and nothing of the uri on the screen', () => {
    const html = draw(); const [i] = images(html); expect(images(html)).toHaveLength(1); expect((i!.props.source as { uri: string }).uri).toBe(OK); expect(i!.props.accessibilityLabel).toBe('Page 2 of 3'); expect(Object.keys(i!.props.source as object)).toEqual(['uri']);
    expect(html).not.toContain('page-image-unavailable');
  });
  it.each([`file://${DIR}/../secret.db`, `file://${DIR}/a/../../b`, 'file:///data/user/0/dev.fhr.app/databases/app.db', `file://${DIR}`, `file://${DIR}x/y`, `file://${DIR}/`, `file:///sdcard/Download/a.png`, 'content://media/external/images/1', 'https://example.test/p.png', 'http://example.test/p.png', 'data:image/png;base64,AAAA', 'file://file://x', `${OK} `, ` ${OK}`, '', '   ', 5, null, undefined, {}])('STORY-006 R2 the address %j is not drawn: the fixed unavailable text instead', (uri) => {
    const html = draw({ uri }); expect(images(html)).toHaveLength(0); expect(by(html, 'page-image-unavailable')).toBeDefined(); expect(html).not.toMatch(/content:\/\/|https?:|\.\.\//);
  });
  it.each(['', '   ', undefined, null, 5])('STORY-006 R4 an alt of %j is not allowed: nothing is drawn but the unavailable text', (alt) => { const html = draw({ alt }); expect(images(html)).toHaveLength(0); expect(by(html, 'page-image-unavailable')).toBeDefined(); });
  it('STORY-006 R4 the alt is the only text of the picture: no file name, no path', () => { const html = draw({ alt: 'Page 1' }); expect(images(html)[0]!.props.accessibilityLabel).toBe('Page 1'); expect(html.replace(/<[^>]+>/g, '')).not.toMatch(/inbox|0000000/); });
  it('STORY-006 R2 it prints nothing to the console, drawn or refused', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {})); draw(); draw({ uri: 'content://x/1' }); for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
});

describe('STORY-006 the highlight box and the scale (the same rules as the web)', () => {
  it('STORY-006 a good box is one overlay in percent, hidden from TalkBack, with no touches and a border', () => {
    const o = by(draw({ highlight: { x: 0.1, y: 0.25, w: 0.5, h: 0.05 } }), 'page-highlight')!; expect(o).toBeDefined(); expect(o.props.importantForAccessibility).toBe('no-hide-descendants'); expect(o.props.pointerEvents).toBe('none');
    expect(o.props.style).toMatchObject({ left: '10%', top: '25%', width: '50%', height: '5%' }); expect(Number(o.props.style.borderWidth)).toBeGreaterThan(0);
  });
  it.each([{ x: -0.1, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 0, h: 0.5 }, { x: 0.6, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0.8, w: 0.5, h: 0.3 }, { x: NaN, y: 0, w: 0.5, h: 0.5 }, { x: '0.1', y: 0, w: 0.5, h: 0.5 }, null, 'box'])('STORY-006 the box %j draws no overlay: never a wrong box', (h) => { expect(by(draw({ highlight: h }), 'page-highlight')).toBeUndefined(); });
  it('STORY-006 no box, no overlay; the default scale is the full width, 1.5 is 150 percent, and 0, a negative, NaN or text are ignored', () => {
    expect(by(draw(), 'page-highlight')).toBeUndefined(); expect(images(draw())[0]!.props.style).toMatchObject({ width: '100%' }); expect(images(draw({ scale: 1.5 }))[0]!.props.style).toMatchObject({ width: '150%' });
    for (const s of [0, -2, NaN, '2', Infinity]) expect(images(draw({ scale: s }))[0]!.props.style, String(s)).toMatchObject({ width: '100%' });
  });
});
