// STORY-103 AC9, AC10 (web): the QR code is dark on white in every set, and no page image is tinted. These guard: they pass while nothing themes them.
import { describe, expect, it } from 'vitest';
import { QrCode } from '../src/QrCode.tsx';
import { appRules } from './helpers/css-rules.ts';
import { all } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

describe('STORY-103 QR code and page images', () => {
  it('STORY-103 AC9 modules are black on a white square, from fixed values', () => {
    const html = render(<QrCode value="https://example.invalid/join#t=synthetic" />);
    expect(all(html, (e) => e.tag === 'rect')[0]!.attrs['fill']).toMatch(/^#(fff|ffffff)$/i);
    expect(all(html, (e) => e.tag === 'path')[0]!.attrs['fill']).toMatch(/^#(000|000000)$/i);
    expect(appRules().filter((r) => r.selectors.some((s) => s.includes('.qr-svg')) && ('filter' in r.decls || 'fill' in r.decls || 'mix-blend-mode' in r.decls))).toEqual([]);
  });
  it('STORY-103 AC10 no stylesheet filters or blends an image', () => {
    const bad = appRules().filter((r) => r.selectors.some((s) => /\bimg\b|page-image|thumb|review-picture|\.qr/.test(s)) && ['filter', 'mix-blend-mode', 'backdrop-filter'].some((p) => r.decls[p] && r.decls[p] !== 'none'));
    expect(bad.map((r) => r.selectors.join(', '))).toEqual([]);
  });
});
