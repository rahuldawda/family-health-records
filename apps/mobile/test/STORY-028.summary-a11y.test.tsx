// STORY-028 edge "card read once" and AC-4 (S5-B8, mobile unit): what TalkBack is told, read from the props the screen gives React Native (recording double). Plan: docs/testing/s5/S5-B8.md (SC-17).
// Component under test (proposed by the qa-lead): apps/mobile/src/summary/SummaryRegion.tsx (props as in STORY-028.summary-slot.test.tsx).
// Rule (contract section 3 and 7): a card is ONE focus stop, role button, with the accessible name of the contract; the texts inside it are hidden from TalkBack (importantForAccessibility "no-hide-descendants" on the content
// wrapper INSIDE the card, never on the card itself, which would hide the card); icons are hidden; headings are headings; Retry and Show all are buttons; loading and error are live regions.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { cardLabel, type SummaryView } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { by, elements } from './helpers/recording-rn.tsx';
import { content, fine, high, val } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');

type Props = Partial<Parameters<typeof SummaryRegion>[0]> & { view: SummaryView };
const render = (p: Props) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion look="calm" {...(p as Parameters<typeof SummaryRegion>[0])} /></I18nextProvider>);
const noop = () => {};
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
const FULL = content([val('LDL_C', '145', '2026-01-10'), val('LDL_C', '130', '2026-06-14', { verification_status: 'auto_accepted', source_deleted: true })]);
const card = FULL.kind === 'content' ? FULL.summary.outAll[0]! : (undefined as never);

describe('STORY-028 the card is one accessible stop that is read once', () => {
  const html = render({ view: FULL, onOpenCard: noop });
  it('STORY-028 the card is accessible, a button, with the shared label (test, value, unit in words, status word, range, date, change, unverified, source deleted)', () => {
    const c = by(html, 'summary-card-LDL_C')!;
    expect(c.props.accessible).toBe(true);
    expect(c.props.accessibilityRole).toBe('button');
    expect(c.props.accessibilityLabel).toBe(cardLabel(card));
    expect(c.props.accessibilityLabel).toContain('milligrams per decilitre');
  });
  it('STORY-028 inside the card the content is hidden from TalkBack by a wrapper, and the card itself is not hidden', () => {
    const c = by(html, 'summary-card-LDL_C')!;
    expect(c.props.importantForAccessibility).not.toBe('no-hide-descendants');
    expect(c.props.importantForAccessibility).not.toBe('no');
    const start = html.indexOf('data-testid="summary-card-LDL_C"');
    const end = html.indexOf('</button>', start);
    expect(unescape(html.slice(start, end))).toContain('"importantForAccessibility":"no-hide-descendants"');
  });
  it('STORY-028 no element inside the card is accessible on its own (one stop): the inner texts and the change icon carry no accessible flag, no label and no role', () => {
    for (const id of ['summary-name-LDL_C', 'summary-value-LDL_C', 'summary-unit-LDL_C', 'summary-range-LDL_C', 'summary-date-LDL_C', 'summary-change-LDL_C']) {
      const e = by(html, id);
      expect(e, id).toBeDefined();
      expect(e!.props.accessibilityLabel, id).toBeUndefined();
      expect(e!.props.accessibilityRole, id).toBeUndefined();
    }
    expect(by(html, 'summary-change-LDL_C-icon-trending_down')).toBeDefined();
  });
  it('STORY-028 without an open handler the card is still one accessible element with the label, with no button role (it does nothing)', () => {
    const c = by(render({ view: FULL }), 'summary-card-LDL_C')!;
    expect(c.props.accessibilityLabel).toBe(cardLabel(card));
    expect(c.props.accessibilityRole).not.toBe('button');
  });
});

describe('STORY-028 headings, buttons and live regions', () => {
  it('STORY-028 "Out of range" and "Latest results" are accessibility headings', () => {
    const h = render({ view: content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')]) });
    expect(by(h, 'summary-out-title')!.props.accessibilityRole).toBe('header');
    expect(by(h, 'summary-latest-title')!.props.accessibilityRole).toBe('header');
  });
  it('STORY-028 "Show all" and Retry are buttons; "Show all 7" is spoken "Show all 7 out of range"', () => {
    const many = content([...['K', 'NA', 'CL', 'RBC', 'WBC', 'PLT', 'HCT'].map((c, i) => high(c, '50', `2026-02-0${i + 1}`, c === 'RBC' ? 'million/uL' : c === 'WBC' || c === 'PLT' ? '/uL' : c === 'HCT' ? '%' : 'mmol/L'))]);
    const h = render({ view: many, onOpenCard: noop });
    expect(by(h, 'summary-out-more')!.props.accessibilityRole).toBe('button');
    expect(by(h, 'summary-out-more')!.text).toMatch(/^Show all \d+$/); expect(by(h, 'summary-out-more')!.props.accessibilityLabel).toBe(`${by(h, 'summary-out-more')!.text} out of range`);
    const e = render({ view: { kind: 'error' }, onRetry: noop });
    expect(by(e, 'summary-retry')!.props.accessibilityRole).toBe('button');
    expect(by(e, 'summary-retry')!.text).toBe('Try again');
  });
  it('STORY-028 loading is announced (a polite live region) and the error is announced as an alert; the cards are not live', () => {
    expect(by(render({ view: { kind: 'loading' } }), 'summary-loading')!.props.accessibilityLiveRegion).toBe('polite');
    const e = by(render({ view: { kind: 'error' }, onRetry: noop }), 'summary-error')!;
    expect(e.props.accessibilityRole === 'alert' || e.props.accessibilityLiveRegion === 'assertive').toBe(true);
    for (const el of elements(render({ view: FULL, onOpenCard: noop })).filter((x) => (x.id ?? '').startsWith('summary-card-'))) expect(el.props.accessibilityLiveRegion).toBeUndefined();
  });
  it('STORY-028 the status and change icons are hidden from TalkBack (the word and the label carry the meaning)', () => {
    const h = render({ view: FULL, onOpenCard: noop });
    expect(h.indexOf('summary-status-LDL_C-icon-arrow_upward')).toBeGreaterThan(h.indexOf('data-testid="summary-card-LDL_C"'));
    for (const id of ['summary-change-LDL_C-icon-trending_down']) {
      const e = by(h, id)!;
      expect(e, id).toBeDefined();
      expect(e.props.accessibilityElementsHidden === true || e.props.importantForAccessibility === 'no' || e.props.importantForAccessibility === 'no-hide-descendants', id).toBe(true);
    }
  });
});
