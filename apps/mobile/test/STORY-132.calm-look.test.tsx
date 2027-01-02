// STORY-132 AC8 (OD-068, the owner on 2 January 2027: "calm can retain font sizes of today"), Android: Calm in the colours of the look, with its status marks, bar and icons, and in the sizes of words it had.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { palettes, typeCalm } from '@fhr/ui';
import { all, byId, text, type El } from './helpers/html.ts';
import { content, fine, high, lowv } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => Object.assign((await import('./helpers/rn-stub-s4.tsx')).makeReactNativeStub(), { useWindowDimensions: () => ({ width: 412, height: 915, scale: 1, fontScale: 1 }) }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');
const { CalmIcon } = await import('../src/CalmIcons.tsx');
const i18n = createI18n({ locale: 'en-IN' }).instance;
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={i18n}><LookSizes calm><ScaleProvider scale="calm">{el}</ScaleProvider></LookSizes></I18nextProvider>);
const css = (e: El | null): Record<string, string> => Object.fromEntries((e?.attrs['style'] ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
const c = palettes.green.light;
const html = render(<SummaryRegion look="calm" view={content([lowv('HGB', '11.6', '2026-12-12', 'g/dL'), high('LDL_C', '142', '2026-12-12', 'mg/dL', { verification_status: 'auto_accepted' }), { ...fine('GLU_FASTING', '90', '2026-12-12', 'mg/dL') }])} onOpenCard={() => {}} />);
const pathOf = (id: string) => all(byId(html, id)!, (e) => e.tag === 'path')[0]!.attrs;

describe('STORY-132 AC8 Calm in the look', () => {
  it('STORY-132 AC8 High and Low are a triangle and a coloured word, without a pill; hollow where nobody checked it, with the word "Unverified"', () => {
    for (const [code, word, ink] of [['HGB', 'Low', c.low], ['LDL_C', 'High', c.high]] as const) {
      const w = byId(html, `summary-status-${code}-word`)!;
      expect(text(w)).toBe(word); expect(css(w)).toMatchObject({ color: ink, 'font-size': `${typeCalm.bodySmall.size}px` });
      expect(css(byId(html, `summary-status-${code}`))['background-color']).toBeUndefined();
    }
    expect(pathOf('summary-status-HGB-icon-arrow_downward')['fill']).toBe(c.low); expect(pathOf('summary-status-LDL_C-icon-arrow_upward')['fill']).toBe('none');
    expect(text(byId(html, 'summary-unverified-LDL_C'))).toBe('Unverified'); expect(text(byId(html, 'summary-status-GLU_FASTING-word'))).toBe('In range');
  });
  it('STORY-132 AC8 the bar is the grey band on a fine line, as in Standard; numbers and words keep Calm\'s sizes', () => {
    expect(byId(html, 'summary-rangeline-HGB-segment')!.attrs['fill']).toBe(c.band); expect(byId(html, 'summary-rangeline-HGB-track')!.attrs['stroke']).toBe(c.track);
    expect(css(byId(html, 'summary-value-HGB'))['font-size']).toBe(`${typeCalm.value.size}px`); expect(css(byId(html, 'summary-name-HGB'))['font-size']).toBe(`${typeCalm.title.size}px`);
  });
  it('STORY-132 AC8 the icons are those of the look, 32 wide', () => {
    for (const name of ['home', 'reports', 'trends', 'settings'] as const) { const h = render(<CalmIcon name={name} />); expect(all(h, (e) => e.tag === 'svg').map((e) => e.attrs['width'])).toEqual(['32']); }
  });
});
