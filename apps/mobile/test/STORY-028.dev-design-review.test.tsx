// STORY-028 (developer tests, Android): the findings of the design review of 23 Dec 2026 (docs/design/reviews/s5-b8-summary.md). The qa-lead's acceptance tests are separate, protected files.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import type { SummaryView } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { idsOf, byId, text } from './helpers/html.ts';
import { content, fine, high, noRange, row } from './helpers/summary-fixtures.ts';
import type { SummaryRegionProps } from '../src/summary/SummaryRegion.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { scrollHomeTo, setHomeScroller } = await import('../src/home/home-scroll.ts');

const draw = (p: SummaryRegionProps) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion {...p} /></I18nextProvider>);
const waitingRow = row({ marker_code: 'K', verification_status: 'pending' });

describe('STORY-028 AC-4 nothing High or Low is not "all is well" (Android)', () => {
  const view = content([noRange('GLU_FASTING', '90', '2026-02-01'), waitingRow, waitingRow]);
  for (const look of ['standard', 'calm'] as const) {
    it(`STORY-028 (${look}) the new words with no tick, and the waiting line directly under them, once`, () => {
      const html = draw({ view, look });
      expect(text(byId(html, 'summary-out-none'))).toBe('No High or Low in the latest results.');
      const ids = idsOf(html);
      expect(ids).not.toContain('summary-out-none-icon-check');
      expect(ids.indexOf('summary-waiting-more')).toBe(ids.indexOf('summary-out-none') + 1);
      expect(ids.indexOf('summary-waiting-more')).toBeLessThan(ids.indexOf(look === 'calm' ? 'summary-latest' : 'summary-other'));
      expect(ids.filter((i) => i === 'summary-waiting-more')).toHaveLength(1);
    });
  }
  it('STORY-028 with something out of range the waiting line stays under the last section', () => {
    const ids = idsOf(draw({ view: content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01'), waitingRow]) }));
    expect(ids.indexOf('summary-waiting-more')).toBeGreaterThan(ids.indexOf('summary-card-GLU_FASTING'));
  });
});

describe('STORY-028 Calm after a failed read (Android)', () => {
  const offline: SummaryView = { kind: 'offline' };
  it('STORY-028 "Try again" (64 high) when the phone says it is online, none when it says offline', () => {
    const on = draw({ view: offline, look: 'calm', online: true });
    expect(text(byId(on, 'summary-retry'))).toBe('Try again');
    expect(byId(on, 'summary-retry')!.attrs.style).toContain('min-height:64px');
    expect(idsOf(draw({ view: offline, look: 'calm', online: false }))).not.toContain('summary-retry');
  });
});

describe('STORY-028 a card whose value Trends cannot draw (Android)', () => {
  it('STORY-028 is not a button; the card beside it is', () => {
    const html = draw({ view: content([high('K', '6.1', '2026-03-01', 'mmol/L', { value_normalised: null, unit_normalised: null }), fine('GLU_FASTING', '90', '2026-02-01')]), onOpenCard: () => {} });
    expect(byId(html, 'summary-card-K')!.attrs.role).toBeUndefined();
    expect(byId(html, 'summary-card-GLU_FASTING')!.attrs.role).toBe('button');
  });
});

describe('STORY-028 back from a trend the card is scrolled into view, then focused (Android)', () => {
  const content_ = {};
  const card = (y: number) => ({ measureLayout: (rel: unknown, ok: (x: number, y: number) => void) => { expect(rel).toBe(content_); ok(0, y); } }) as never;
  const run = (c: never) => {
    const calls: string[] = [];
    setHomeScroller({ getInnerViewRef: () => content_, scrollTo: (o: { y: number }) => calls.push(`scroll ${o.y}`) } as never);
    scrollHomeTo(c, 16, () => calls.push('focus'));
    setHomeScroller(null);
    return calls;
  };
  it('STORY-028 scrolls to just above the card and only then calls the focus step', () => {
    expect(run(card(900))).toEqual(['scroll 884', 'focus']);
    expect(run(card(4))).toEqual(['scroll 0', 'focus']);
  });
  it('STORY-028 with no scroll view, or a card that cannot be measured, focus is still set', () => {
    const calls: string[] = [];
    setHomeScroller(null);
    scrollHomeTo(card(900), 16, () => calls.push('focus'));
    setHomeScroller({ getInnerViewRef: () => content_, scrollTo: () => calls.push('scroll') } as never);
    scrollHomeTo({ measureLayout: (_r: unknown, _ok: unknown, fail: () => void) => fail() } as never, 16, () => calls.push('focus'));
    setHomeScroller(null);
    expect(calls).toEqual(['focus', 'focus']);
  });
});
