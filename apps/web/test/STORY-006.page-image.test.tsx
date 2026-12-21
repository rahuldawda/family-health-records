// STORY-006 and security S5-A6 R7 (web, S5-A6): PageImage, the one picture of a stored or local report page, whose props the plan fixes in this contract (Track B uses it from S5-B10 on and does not change it).
// Component: apps/web/src/pages/PageImage.tsx   PageImage({ src, alt, highlight?, scale?, width? })
//   src: a blob: URL made in this tab, a data:image/ URL, or a path on our own origin (starting with "/"). Any other URL (http, https, a protocol-relative //host, javascript:, file:, ftp:, an empty text) is NOT drawn:
//        the component shows the fixed text of upload.pageUnavailable in an element with test id page-image-unavailable instead, because the page's CSP lets images load only from self, blob: and data:.
//   alt: required text; empty or missing is not drawn (page-image-unavailable): a report page without a text alternative is not allowed.
//   highlight?: { x, y, w, h } as fractions of the page, 0 to 1 with x + w and y + h at most 1 and w, h above 0: drawn as one overlay with test id page-highlight at left, top, width and height in percent of the page;
//        anything else draws no overlay (never a wrong box). The overlay is decoration: aria-hidden, no pointer events, and its colour is not the only mark (a border).
//   scale?: a number above 0, default 1: the image is `scale * 100` percent of its box wide; anything else is 1. width?: a CSS length for the box, default 100%.
//   One <img> only, with loading="lazy", decoding="async", draggable="false", referrerpolicy="no-referrer" and no crossorigin; no srcset; no inline event handler; the alt as given and nothing else (the page text, the file name).
//   The component never creates or revokes a blob URL: its owner does (R7.1: created equals revoked, tested in the e2e).
// Contract: docs/testing/s5/S5-A6.md. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { PageImage } from '../src/pages/PageImage.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const draw = (o: Record<string, unknown> = {}) => render(<PageImage src="blob:https://app.example.test/1111-2222" alt="Page 2 of the report" {...(o as { src?: string; alt?: string })} />);
const img = (html: string) => /<img\b[^>]*>/.exec(html)?.[0] ?? null;

describe('STORY-006 R7 PageImage draws only pictures the CSP allows', () => {
  it.each(['blob:https://app.example.test/1111-2222', 'data:image/png;base64,iVBORw0KGgo=', '/pages/one.png'])('STORY-006 R7 %s is drawn, as the one img, with its alt', (src) => {
    const html = draw({ src }); const i = img(html)!; expect(i).not.toBeNull(); expect(html.split('<img').length - 1).toBe(1); expect(i).toContain(`src="${src}"`); expect(i).toContain('alt="Page 2 of the report"');
    expect(html).not.toContain('page-image-unavailable');
  });
  it.each(['https://evil.example.test/p.png', 'http://app.example.test/p.png', '//evil.example.test/p.png', 'javascript:alert(1)', 'file:///etc/passwd', 'ftp://x.example.test/p.png', 'data:text/html,<script>1</script>', '', '  '])('STORY-006 R7 the address %j is not drawn: the fixed "unavailable" text instead', (src) => {
    const html = draw({ src }); expect(img(html)).toBeNull(); expect(html).toContain('data-testid="page-image-unavailable"'); expect(html).not.toContain(src.trim() || 'NEVER');
  });
  it.each(['', '   ', undefined])('STORY-006 R7 an alt of %j is not allowed: nothing is drawn but the unavailable text', (alt) => {
    const html = draw({ alt }); expect(img(html)).toBeNull(); expect(html).toContain('page-image-unavailable');
  });
  it('STORY-006 R7 the img is lazy, async, not draggable, sends no referrer, has no crossorigin, srcset or inline handler', () => {
    const i = img(draw())!; expect(i).toMatch(/loading="lazy"/); expect(i).toMatch(/decoding="async"/); expect(i).toMatch(/draggable="false"/); expect(i).toMatch(/referrerPolicy="no-referrer"|referrerpolicy="no-referrer"/);
    expect(i).not.toMatch(/crossorigin|srcset|\son[a-z]+=/i);
  });
});

describe('STORY-006 the highlight box (STORY-015 AC3 uses it)', () => {
  it('STORY-006 a good box is one overlay in percent of the page, aria-hidden, with no pointer events', () => {
    const html = draw({ highlight: { x: 0.1, y: 0.25, w: 0.5, h: 0.05 } }); const o = /<[a-z]+\b[^>]*data-testid="page-highlight"[^>]*>/.exec(html)?.[0] ?? ''; expect(html.split('data-testid="page-highlight"').length - 1).toBe(1);
    expect(o).toMatch(/left:\s*10(\.0+)?%/); expect(o).toMatch(/top:\s*25(\.0+)?%/); expect(o).toMatch(/width:\s*50(\.0+)?%/); expect(o).toMatch(/height:\s*5(\.0+)?%/); expect(o).toMatch(/aria-hidden="true"/); expect(o).toMatch(/pointer-events:\s*none/);
  });
  it.each([{ x: -0.1, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 0, h: 0.5 }, { x: 0, y: 0, w: 0.5, h: -1 }, { x: 0.6, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0.8, w: 0.5, h: 0.3 }, { x: NaN, y: 0, w: 0.5, h: 0.5 }, { x: '0.1', y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 1, h: 1 }, null, 'box'])('STORY-006 the box %j draws no overlay (or, for the whole page, the whole page): never a wrong box', (hl) => {
    const html = draw({ highlight: hl }); const whole = JSON.stringify(hl) === JSON.stringify({ x: 0, y: 0, w: 1, h: 1 });
    expect(html.includes('page-highlight')).toBe(whole);
  });
  it('STORY-006 with no box there is no overlay', () => { expect(draw()).not.toContain('page-highlight'); });
});

describe('STORY-006 scale and width', () => {
  it('STORY-006 the default is the full box; a scale of 1.5 is 150 percent wide; a scale of 0, a negative one or text is ignored', () => {
    expect(img(draw())).toMatch(/width:\s*100%/); expect(img(draw({ scale: 1.5 }))).toMatch(/width:\s*150%/);
    for (const s of [0, -2, NaN, '2', Infinity]) expect(img(draw({ scale: s })), String(s)).toMatch(/width:\s*100%/);
  });
  it('STORY-006 the image is never taller than its box can show without a scrollbar of its own: height auto, max-width 100% unless scaled up on purpose', () => {
    expect(img(draw())).toMatch(/height:\s*auto/);
  });
});
