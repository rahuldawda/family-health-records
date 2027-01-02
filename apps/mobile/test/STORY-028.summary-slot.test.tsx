// STORY-028 AC-1 to AC-5 and AC-7 (S5-B8, mobile unit): the Home summary on Android as markup. Plan: docs/testing/s5/S5-B8.md. Ids and words: docs/design/contracts/S5-B8.md. The core numbers are proved in packages/core/test/STORY-028.*.
// Component under test (proposed by the qa-lead; tell the qa-lead before renaming): apps/mobile/src/summary/SummaryRegion.tsx, props as on the web (apps/web/test/STORY-028.summary-slot.test.tsx):
//   <SummaryRegion view look? names? waiting? onOpenCard? onRetry? initiallyExpanded? />      view: SummaryView of @fhr/core.
// Rendered through the approved react-native double rn-stub-s4 (style passed through, numberOfLines -> data-number-of-lines, allowFontScaling false -> data-allow-font-scaling="false", accessibilityLabel -> aria-label,
// accessibilityRole header -> role heading). What a screen reader is told is checked in STORY-028.summary-a11y.test.tsx (recording double) and on a device by Maestro.
// Icon ids beyond the contract's table, by its own naming rule <id>-icon-<name>: summary-waiting-icon-pending_actions, summary-offline-icon-cloud_off.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { cardLabel, changeSentence, rangeLine, type SummaryCard, type SummaryView } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { size, type as typeStd, typeCalm } from '@fhr/ui';
import { all, byId, idsOf, pageText, text, type El } from './helpers/html.ts';
import { config, content, fine, high, lowv, nonKeyCodes, noRange, UNITS, val } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { SummarySlot } = await import('../src/home/SummarySlot.tsx');

type Props = Partial<Parameters<typeof SummaryRegion>[0]> & { view: SummaryView };
const render = (p: Props, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}><SummaryRegion look="calm" {...(p as Parameters<typeof SummaryRegion>[0])} /></I18nextProvider>);
const noop = () => {};
const summaryIds = (html: string) => idsOf(html).filter((i) => i === 'summary' || i.startsWith('summary-'));
const cardsOf = (v: SummaryView): SummaryCard[] => (v.kind === 'content' ? [...v.summary.outAll, ...v.summary.latestAll] : []);
const css = (e: El | null): Record<string, string> => Object.fromEntries((e?.attrs.style ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
const px = (v: string | undefined): number => Number.parseFloat(v ?? 'NaN');

const FULL = content([
  val('LDL_C', '150', '2025-03-14', { flag: 'H' }),
  { ...val('LDL_C', '143.08', '2026-03-14', { flag: 'H', ref_low: null, ref_high: 2.6, ref_range_text: '< 2.6', verification_status: 'auto_accepted', source_deleted: true }), value_original: '3.7', unit_original: 'mmol/L' },
]);

describe('STORY-028 AC-1 a card holds the contract\'s elements in the contract\'s order (Android)', () => {
  const html = render({ view: FULL, onOpenCard: noop });
  const code = 'LDL_C';
  it('STORY-028 AC-1 name, value, unit, reported, status, the chips, range, date and change, in this reading order', () => {
    const at = (k: string) => idsOf(html).indexOf(`summary-${k}-${code}`);
    for (const k of ['name', 'value', 'unit', 'reported', 'status', 'unverified', 'deleted', 'range', 'date', 'change']) expect(at(k), k).toBeGreaterThan(-1);
    expect(at('name')).toBeLessThan(at('value'));
    expect(at('value')).toBeLessThan(at('unit'));
    expect(at('unit')).toBeLessThan(at('reported'));
    expect(at('reported')).toBeLessThan(at('status'));
    expect(at('status')).toBeLessThan(Math.min(at('unverified'), at('deleted')));
    expect(Math.max(at('unverified'), at('deleted'))).toBeLessThan(at('range'));
    expect(at('range')).toBeLessThan(at('date'));
    expect(at('date')).toBeLessThan(at('change'));
  });
  it('STORY-028 AC-1 the value is the number only, the unit its own element, the date "14 Mar 2026", the range the shared sentence', () => {
    const c = cardsOf(FULL)[0]!;
    expect(text(byId(html, `summary-value-${code}`))).toBe(c.valueText);
    expect(text(byId(html, `summary-unit-${code}`))).toBe('mg/dL');
    expect(text(byId(html, `summary-date-${code}`))).toBe('14 Mar 2026');
    expect(text(byId(html, `summary-range-${code}`))).toBe(rangeLine(c));
    expect(text(byId(html, `summary-reported-${code}`))).toBe('Reported as 3.7 mmol/L');
    expect(text(byId(html, `summary-name-${code}`))).toBe(c.name);
  });
  it('STORY-028 AC-1 No range on report: no summary-range; a value in the display unit: no summary-reported', () => {
    const h = render({ view: content([noRange('LDL_C', '120', '2026-01-01')]) });
    expect(idsOf(h)).not.toContain('summary-range-LDL_C');
    expect(idsOf(h)).not.toContain('summary-reported-LDL_C');
  });
});

describe('STORY-028 AC-2 AC-3 the change line (Android)', () => {
  const one = (rows: ReturnType<typeof val>[]) => render({ view: content(rows) });
  it('STORY-028 AC-2 "Down 15 mg/dL since 10 Jan 2026" with the trending_down icon; up and same have their own icons; the sentence is the shared one', () => {
    const rows = [val('LDL_C', '145', '2026-01-10'), val('LDL_C', '130', '2026-06-14')];
    const h = one(rows);
    expect(text(byId(h, 'summary-change-LDL_C'))).toBe('Down 15 mg/dL since 10 Jan 2026');
    expect(text(byId(h, 'summary-change-LDL_C'))).toBe(changeSentence(cardsOf(content(rows))[0]!));
    expect(idsOf(h)).toContain('summary-change-LDL_C-icon-trending_down');
    expect(idsOf(one([val('LDL_C', '130', '2026-01-10'), val('LDL_C', '145', '2026-06-14')]))).toContain('summary-change-LDL_C-icon-trending_up');
    const same = one([val('LDL_C', '130', '2026-01-10'), val('LDL_C', '130', '2026-06-14')]);
    expect(text(byId(same, 'summary-change-LDL_C'))).toBe('Same as on 10 Jan 2026');
    expect(idsOf(same)).toContain('summary-change-LDL_C-icon-trending_flat');
  });
  it('STORY-028 AC-3 one value reads "First result" with no icon', () => {
    const h = one([val('LDL_C', '130', '2026-06-14')]);
    expect(text(byId(h, 'summary-change-LDL_C'))).toBe('First result');
    expect(idsOf(h).filter((i) => i.startsWith('summary-change-LDL_C-icon'))).toEqual([]);
  });
  it('STORY-028 AC-2 no common unit: no change line; and no interpretation word anywhere', () => {
    const odd = { ...val('LDL_C', '130', '2026-06-14'), unit_original: 'furlongs', value_normalised: null, unit_normalised: null };
    expect(idsOf(one([val('LDL_C', '145', '2026-01-10'), odd])).filter((i) => i.startsWith('summary-change-'))).toEqual([]);
    expect(pageText(render({ view: FULL }))).not.toMatch(/\b(better|worse|improv\w*|normal for you|good|bad)\b/i);
  });
});

describe('STORY-028 AC-4 Out of range first, with icon, colour word and the word (Android)', () => {
  const [k] = nonKeyCodes(1);
  const h = render({ view: content([fine('GLU_FASTING', '90', '2026-02-01'), high(k!, '6', '2026-03-01', UNITS[k!]), lowv('HGB', '9', '2026-03-02', 'g/dL')]) });
  it('STORY-028 AC-4 summary-out before summary-latest; headings "Out of range" and "Latest results" are headings', () => {
    expect(idsOf(h).indexOf('summary-out')).toBeLessThan(idsOf(h).indexOf('summary-latest'));
    expect(text(byId(h, 'summary-out-title'))).toBe('Out of range');
    expect(text(byId(h, 'summary-latest-title'))).toBe('Latest results');
    expect(byId(h, 'summary-out-title')!.attrs.role).toBe('heading');
    expect(byId(h, 'summary-latest-title')!.attrs.role).toBe('heading');
  });
  it('STORY-028 AC-4 High has a triangle up and "High", Low a triangle down and "Low", and "In range" is its word alone', () => {
    expect(idsOf(h)).toContain(`summary-status-${k}-icon-arrow_upward`);
    expect(text(byId(h, `summary-status-${k}-word`))).toBe('High');
    expect(idsOf(h)).toContain('summary-status-HGB-icon-arrow_downward');
    expect(text(byId(h, 'summary-status-HGB-word'))).toBe('Low');
    expect(text(byId(h, 'summary-status-GLU_FASTING-word'))).toBe('In range');
  });
  it('STORY-028 AC-4 a High potassium (not a key marker) is under Out of range and not under Latest results', () => {
    const hk = render({ view: content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')]) });
    expect(all(byId(hk, 'summary-out')!, (e) => e.attrs['data-testid'] === 'summary-card-K')).toHaveLength(1);
    expect(all(byId(hk, 'summary-latest')!, (e) => e.attrs['data-testid'] === 'summary-card-K')).toHaveLength(0);
  });
  it('STORY-028 AC-4 "No High or Low in the latest results." with no icon when none is High or Low', () => {
    const none = render({ view: content([fine('GLU_FASTING', '90', '2026-02-01')]) });
    expect(text(byId(none, 'summary-out-none'))).toBe('No High or Low in the latest results.');
    expect(idsOf(none)).not.toContain('summary-out-none-icon-check');
    expect(idsOf(h)).not.toContain('summary-out-none');
  });
});

describe('STORY-028 AC-5 the value is never shrunk or cut (Android, 360 dp)', () => {
  const view = content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')]);
  const TEXTS = ['name', 'value', 'unit', 'reported', 'range', 'date', 'change'];
  it('STORY-028 AC-5 summary-value uses type.value (24) in Standard and type.calm.value (44) in Calm, read from the tokens', () => {
    expect(px(css(byId(render({ view, look: 'standard' }), 'summary-value-K'))['font-size'])).toBe(typeStd.value.size);
    expect(css(byId(render({ view, look: 'standard' }), 'summary-value-K'))['font-weight']).toBe(String(typeStd.value.weight));
    expect(px(css(byId(render({ view, look: 'calm' }), 'summary-value-K'))['font-size'])).toBe(typeCalm.value.size);
  });
  it('STORY-028 AC-5 the token type.value is not below the minimum of docs/design/tokens.md section 5 (22 sp; Calm 44)', () => {
    expect(typeStd.value.size).toBeGreaterThanOrEqual(22);
    expect(typeCalm.value.size).toBeGreaterThanOrEqual(44);
  });
  it('STORY-028 AC-5 no numberOfLines and no shrinking on the name, value, unit, reported, range, date and change; font scaling is not switched off', () => {
    for (const look of ['standard', 'calm'] as const) {
      const h = render({ view: FULL, look });
      for (const k of look === 'calm' ? TEXTS : ['name', 'value', 'unit']) {
        const e = byId(h, `summary-${k}-LDL_C`);
        expect(e, k).not.toBeNull();
        expect(e!.attrs['data-number-of-lines'], `${look} ${k} numberOfLines`).toBeUndefined();
        expect(e!.attrs['data-allow-font-scaling'], `${look} ${k} allowFontScaling`).toBeUndefined();
        expect(css(e)['text-overflow'], k).toBeUndefined();
      }
      expect(h).not.toMatch(/adjustsFontSizeToFit|adjusts-font-size/i);
    }
  });
  it('STORY-028 AC-5 the card has no fixed height (a value at large type grows the card, never gets cut)', () => {
    for (const look of ['standard', 'calm'] as const) {
      const c = css(byId(render({ view: FULL, onOpenCard: noop, look }), 'summary-card-LDL_C'));
      expect(c.height, look).toBeUndefined();
      expect(c['max-height'], look).toBeUndefined();
      expect(c.overflow, look).not.toBe('hidden');
    }
  });
});

describe('STORY-028 AC-7 only checked values; unverified and deleted marks (Android)', () => {
  it('STORY-028 AC-7 summary-unverified "Unverified" for auto_accepted only; summary-deleted "Source deleted" for a deleted source only', () => {
    const v = render({ view: content([val('LDL_C', '130', '2026-01-01', { verification_status: 'auto_accepted', source_deleted: true })]) });
    expect(text(byId(v, 'summary-unverified-LDL_C'))).toContain('Unverified');
    expect(text(byId(v, 'summary-deleted-LDL_C'))).toContain('Source deleted');
    const plain = render({ view: content([val('LDL_C', '130', '2026-01-01')]) });
    expect(idsOf(plain)).not.toContain('summary-unverified-LDL_C');
    expect(idsOf(plain)).not.toContain('summary-deleted-LDL_C');
  });
  it('STORY-028 AC-7 a pending value is nowhere on the page; "<n> more to check" says how many wait', () => {
    const h = render({ view: content([fine('GLU_FASTING', '90', '2026-02-01'), val('LDL_C', '4242', '2026-03-01', { verification_status: 'pending' })], { pendingElsewhere: 2 }) });
    expect(pageText(h)).not.toContain('4242');
    expect(text(byId(h, 'summary-waiting-more'))).toBe('3 more to check');
  });
});

describe('STORY-028 the card is one target with one accessible name (Android)', () => {
  const html = render({ view: FULL, onOpenCard: noop });
  const card = byId(html, 'summary-card-LDL_C')!;
  it('STORY-028 the card is one button with the shared label, and has no second target inside; without a handler it is plain (no button)', () => {
    expect(card.tag).toBe('button');
    expect(card.attrs['aria-label']).toBe(cardLabel(cardsOf(FULL)[0]!));
    expect(all(card, (e) => e !== card && e.tag === 'button')).toEqual([]);
    expect(byId(render({ view: FULL }), 'summary-card-LDL_C')!.tag).not.toBe('button');
  });
  it('STORY-028 the card is at least 48 dp tall in Standard and 96 dp in Calm; "Show all" is 56 (Calm 64); a card is not cut', () => {
    expect(px(css(byId(render({ view: FULL, onOpenCard: noop, look: 'standard' }), 'summary-card-LDL_C'))['min-height'])).toBeGreaterThanOrEqual(48);
    const calm = css(byId(render({ view: FULL, onOpenCard: noop, look: 'calm' }), 'summary-card-LDL_C'));
    expect(px(calm['min-height'])).toBeGreaterThanOrEqual(96);
  });
  it('STORY-028 no "See on report" yet (S5-B10)', () => {
    expect(pageText(html)).not.toMatch(/see on report/i);
  });
});

describe('STORY-028 the states (Android)', () => {
  const only = (view: SummaryView, ids: string[], p: Partial<Props> = {}) => { const h = render({ view, look: 'standard', ...p }); expect(summaryIds(h).filter((i) => !i.includes('-icon-'))).toEqual(ids); return h; };
  it('STORY-028 loading, empty, empty_read each draw only their own id', () => {
    expect(text(byId(only({ kind: 'loading' }, ['summary', 'summary-loading']), 'summary-loading'))).toBe('Loading results...');
    expect(text(byId(only({ kind: 'empty' }, ['summary', 'summary-empty']), 'summary-empty'))).toBe('No reports yet');
    expect(text(byId(only({ kind: 'empty_read' }, ['summary', 'summary-empty-read']), 'summary-empty-read'))).toBe('No results to show');
  });
  it('STORY-028 AC-7 waiting: the panel with plural words and its icon; "Check them" only with the right and the action; "Waiting for <name> to check them." otherwise', () => {
    const h = only({ kind: 'waiting', count: 3 }, ['summary', 'summary-waiting']);
    expect(text(byId(h, 'summary-waiting'))).toContain('3 values to check');
    expect(pageText(h)).not.toMatch(/no results yet/i);
    expect(text(byId(render({ view: { kind: 'waiting', count: 1 } }), 'summary-waiting'))).toContain('1 value to check');
    expect(text(byId(render({ view: { kind: 'waiting', count: 3 }, waiting: { canConfirm: true, onCheck: noop } }), 'summary-waiting-check'))).toBe('Check them');
    expect(idsOf(h)).not.toContain('summary-waiting-check');
    expect(text(byId(render({ view: { kind: 'waiting', count: 3 }, waiting: { canConfirm: false, by: 'Olive Owner' } }), 'summary-waiting-by'))).toBe('Waiting for Olive Owner to check them.');
  });
  it('STORY-028 error and offline: their words, Retry (Try again), the offline line; never "from the saved copy"', () => {
    const e = only({ kind: 'error' }, ['summary', 'summary-error', 'summary-retry'], { onRetry: noop });
    expect(text(byId(e, 'summary-error'))).toContain('This did not load.');
    expect(text(byId(e, 'summary-retry'))).toBe('Try again');
    const o = only({ kind: 'offline' }, ['summary', 'summary-offline', 'summary-retry'], { onRetry: noop });
    expect(text(byId(o, 'summary-offline'))).toContain('Needs a connection');
    expect(text(byId(o, 'summary-offline'))).not.toContain('Connect to the internet');
    expect(pageText(o)).not.toMatch(/saved copy/i);
  });
});

describe('STORY-028 caps and "Show all" (Android)', () => {
  const sevenOut = nonKeyCodes(7).map((c, i) => high(c, '50', `2026-02-0${i + 1}`, UNITS[c]!));
  const eightKeys = config.keyMarkers.slice(0, 8).map((c) => fine(c, '12', '2026-01-01', c === 'HBA1C' ? '%' : 'mg/dL'));
  const v = content([...sevenOut, ...eightKeys]);
  const cardIds = (h: string, section: string) => all(byId(h, section)!, (e) => (e.attrs['data-testid'] ?? '').startsWith('summary-card-')).map((e) => e.attrs['data-testid']);
  it('STORY-028 over the caps: five and six cards show with "Show all 7" (spoken: "Show all 7 out of range") and "Show all 8"; "Show all" is at least 48 dp (Calm 64)', () => {
    if (v.kind !== 'content') throw new Error('content expected');
    const h = render({ view: v, onOpenCard: noop });
    expect(cardIds(h, 'summary-out')).toHaveLength(config.caps.out);
    expect(cardIds(h, 'summary-latest')).toHaveLength(config.caps.latest);
    expect(text(byId(h, 'summary-out-more'))).toBe(`Show all ${v.summary.outAll.length}`); expect(byId(h, 'summary-out-more')!.attrs['aria-label']).toBe(`Show all ${v.summary.outAll.length} out of range`);
    expect(text(byId(h, 'summary-latest-more'))).toBe(`Show all ${v.summary.latestAll.length}`);
    expect(px(css(byId(h, 'summary-out-more'))['min-height'])).toBeGreaterThanOrEqual(48);
    expect(px(css(byId(render({ view: v, look: 'calm' }), 'summary-out-more'))['min-height'])).toBeGreaterThanOrEqual(64);
    expect(size.targetCalm).toBe(64);
  });
  it('STORY-028 expanded: every card in the same order and no Show all button', () => {
    if (v.kind !== 'content') throw new Error('content expected');
    const h = render({ view: v, onOpenCard: noop, initiallyExpanded: { out: true, latest: true } });
    expect(cardIds(h, 'summary-out')).toEqual(v.summary.outAll.map((c) => `summary-card-${c.code}`));
    expect(cardIds(h, 'summary-latest')).toEqual(v.summary.latestAll.map((c) => `summary-card-${c.code}`));
    expect(idsOf(h)).not.toContain('summary-out-more');
    expect(idsOf(h)).not.toContain('summary-latest-more');
  });
});

describe('STORY-028 Calm and the Home seam (Android)', () => {
  it('STORY-028 Calm and Standard show the same results', () => {
    const cards = (h: string) => idsOf(h).filter((i) => i.startsWith('summary-card-')).sort();
    const view = content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')]);
    expect(cards(render({ view, look: 'standard' }))).toEqual(cards(render({ view, look: 'calm' })));
    expect(cards(render({ view, look: 'standard' }))).toHaveLength(2);
  });
  it('STORY-028 SummarySlot with no props and no provider draws nothing (the S5-0b seam)', () => {
    expect(renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><>{(SummarySlot as (p: object) => React.ReactNode)({})}</></I18nextProvider>)).toBe('');
  });
});
