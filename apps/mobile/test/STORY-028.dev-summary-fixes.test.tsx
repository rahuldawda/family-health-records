// STORY-028 (developer tests, Android): the design-review parity fixes.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { type as typeStd, typeCalm } from '@fhr/ui';
import { byId } from './helpers/html.ts';
import { content, high } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const size = (html: string, id: string): number => Number.parseFloat(/font-size:([\d.]+)px/.exec(byId(html, id)?.attrs.style ?? '')?.[1] ?? 'NaN');
const render = (look: 'standard' | 'calm') => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion view={content([high('K', '6.1', '2026-03-01', 'mmol/L')])} look={look} /></I18nextProvider>);

describe('STORY-028 design fixes (Android)', () => {
  it('STORY-028 Calm range and change use type.calm.body, date uses type.calm.bodySmall (the same tokens as the web); Standard likewise', () => {
    for (const [look, t] of [['calm', typeCalm], ['standard', typeStd]] as const) {
      const h = render(look);
      expect(size(h, 'summary-range-K')).toBe(t.body.size);
      expect(size(h, 'summary-change-K')).toBe(t.body.size);
      expect(size(h, 'summary-date-K')).toBe(t.bodySmall.size);
    }
  });
  it('STORY-028 the value keeps tabular figures', () => {
    expect(JSON.stringify(byId(render('standard'), 'summary-value-K')?.attrs)).toMatch(/tabular-nums/);
  });
});
