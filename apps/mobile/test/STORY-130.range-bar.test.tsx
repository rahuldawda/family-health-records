// STORY-130 (Android): the accurate bar as drawn, its sizes, the limits under it and the one explanation on a page. Made-up numbers only.
import { describe, expect, it, vi } from 'vitest';
import { color } from '@fhr/ui';
import type { ListedValue, SummaryCard, SummaryView } from '@fhr/core';
import { all, byId, text } from './helpers/html.ts';
import { load, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', async () => (await import('./helpers/svg-stub-s5b7.tsx')).svgStub);

const draw = async (p: object = {}) => {
  const { RangeLine } = await load<typeof import('../src/RangeLine.tsx')>('../../src/RangeLine.tsx');
  return render(<RangeLine valueText="85" unit="mg/dL" low={70} high={100} rangeUnit="mg/dL" refText="70 - 100" status="in_range" width={296} testId="bar" {...p} />);
};
const c = color.light as Record<string, string>;
const NOTE = 'The shaded part is the range on that report. A double arrow means further out than the bar can show. The bar does not show how serious a result is, and bars of different tests or reports cannot be compared.';

describe('STORY-130 the bar (Android)', () => {
  it.each([['standard', '18'], ['calm', '28']] as const)('STORY-130 %s: %s dp high, with the limits under the band', async (look, height) => {
    const html = await draw({ look });
    expect(byId(html, 'bar')!.attrs['height']).toBe(height);
    expect([text(byId(html, 'bar-limit-low')), text(byId(html, 'bar-limit-high'))]).toEqual(['70', '100']);
  });
  it('STORY-130 a double arrow in the mark\'s colour only when the value is further out than the bar', async () => {
    expect(byId(await draw({ status: 'high', valueText: '118' }), 'bar-beyond')).toBeNull();
    expect(byId(await draw({ status: 'high', valueText: '300' }), 'bar-beyond')!.attrs['stroke']).toBe(c['statusHigh']);
    expect(byId(await draw({ status: 'low', valueText: '1' }), 'bar-beyond')!.attrs['stroke']).toBe(c['statusLow']);
  });
  it('STORY-130 Calm Home: the explanation stands once, and not at all without a bar (in Standard it is behind the "?": STORY-132)', async () => {
    const { SummaryRegion } = await load<typeof import('../src/summary/SummaryRegion.tsx')>('../../src/summary/SummaryRegion.tsx');
    const card = (o: object = {}) => ({ code: 'LDL_C', name: 'LDL cholesterol', value: 162, valueText: '162', unit: 'mg/dL', reportedValue: null, reportedUnit: null, reportedText: null, status: 'high', unverified: false, sourceDeleted: false, date: '2026-06-14', low: null, high: 100, printedRange: null, change: null, ...o }) as unknown as SummaryCard;
    const home = (cards: SummaryCard[]) => render(<SummaryRegion look="calm" view={{ kind: 'content', summary: { out: cards, outAll: cards, outHidden: 0, latest: [], latestAll: [], latestHidden: 0, waiting: 0, unclear: 0, notShownFlagged: 0 } } as unknown as SummaryView} />);
    expect(all(home([card(), card({ code: 'HDL_C' })]), (e) => e.attrs['data-testid'] === 'summary-bar-note').map((e) => text(e))).toEqual([NOTE]);
    expect(byId(home([card({ status: 'no_range', high: null })]), 'summary-bar-note')).toBeNull();
  });
  it('STORY-130 a report: the explanation once, in Standard behind the "?" (STORY-132); a value that waits for a person has no bar', async () => {
    const { ReportValues } = await load<typeof import('../src/reports/ReportValues.tsx')>('../../src/reports/ReportValues.tsx');
    const v = { id: 'v1', name: 'LDL cholesterol', value: '162', unit: 'mg/dL', range: { kind: 'between', low: 50, high: 100, unit: 'mg/dL' }, state: 'high', unverified: false, waiting: false };
    const { LookSizes } = await load<typeof import('../src/regular-sizes.tsx')>('../../src/regular-sizes.tsx');
    const page = <ReportValues status="ready" values={[v, { ...v, id: 'v2' }, { ...v, id: 'v3', waiting: true, state: null }] as unknown as ListedValue[]} date="14 Jun 2026" inTrash={false} onSee={() => {}} onRetry={() => {}} />;
    const standard = render(page);
    expect(byId(standard, 'report-values-bar-note')).toBeNull();
    expect(all(standard, (e) => e.attrs['data-testid'] === 'report-bars-help')).toHaveLength(1);
    expect([byId(standard, 'report-value-rangeline-v1') !== null, byId(standard, 'report-value-rangeline-v3')]).toEqual([true, null]);
    const html = render(<LookSizes calm>{page}</LookSizes>);
    expect(all(html, (e) => e.attrs['data-testid'] === 'report-values-bar-note').map((e) => text(e))).toEqual([NOTE]);
    expect(byId(html, 'report-value-rangeline-v1')).not.toBeNull();
    expect(byId(html, 'report-value-rangeline-v3')).toBeNull();
  });
});
