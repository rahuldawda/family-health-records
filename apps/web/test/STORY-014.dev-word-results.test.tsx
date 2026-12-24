// STORY-014 (web unit): a result in words beside a printed reference shows no range status, on screen or spoken (design section 125). Synthetic.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import type { ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { ReadBlock } from '../src/review/parts.tsx';
import { byId, text } from './helpers/html.ts';

const value = (o: Record<string, unknown>) => ({ id: 'v1', documentId: 'd1', status: 'pending', markerCode: 'URINE_GLUCOSE', rawText: 'Urine Glucose', valueOriginal: 'Nil', unitOriginal: null, unitNormalised: null, refLow: null, refHigh: null, refRangeText: 'Nil', flag: null, ...o }) as unknown as ReviewValue;
const render = (o: Record<string, unknown>) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ReadBlock value={value(o)} calm={false} /></I18nextProvider>);

describe('STORY-014 the read-as block of a result in words', () => {
  it('STORY-014 no status chip and no status spoken; result, reference and "Unverified" stay', () => {
    const html = render({});
    expect(byId(html, 'review-read-status')).toBeNull();
    expect(text(byId(html, 'review-read-value'))).toBe('Nil');
    expect(text(byId(html, 'review-read-range'))).toBe('Report range Nil');
    expect(text(byId(html, 'review-read-unverified'))).toContain('Unverified');
    expect(byId(html, 'review-read')!.attrs['aria-label']).toMatch(/^.+ Nil ?, report range Nil, unverified$/);
  });
  it('STORY-014 with no reference printed it says "No range on report"; a printed H shows High', () => {
    expect(text(byId(render({ refRangeText: null }), 'review-read-status'))).toBe('No range on report');
    expect(text(byId(render({ valueOriginal: 'Positive', flag: 'H' }), 'review-read-status'))).toBe('High');
  });
});
