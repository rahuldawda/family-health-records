// STORY-026 (docs/clinical/range-scale-mismatch.md): the chart page's latest value and point details for a printed range that decides nothing (Android). Synthetic values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSeries, type ChartRow } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf } from './helpers/mini-render.ts';
import { val } from './helpers/summary-fixtures.ts';

const seen: { ranges: (string | null)[] } = { ranges: [] };
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, v?: { range?: string }) => (v?.range === undefined ? k : `${k}[${v.range}]`) }) }));
vi.mock('../src/trends/LookChartView.tsx', () => ({ LookChartView: () => null }));
vi.mock('../src/trends/TrendChart.tsx', () => ({ TrendChart: () => null }));
vi.mock('../src/trends/PointDetails.tsx', () => ({ PointDetails: (p: { cards: { rangeText: string | null }[] }) => { seen.ranges = p.cards.map((c) => c.rangeText); return null; } }));
vi.mock('../src/trends/AddTest.tsx', () => ({ AddTest: () => null }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', Modal: 'Modal', Pressable: 'Pressable', AccessibilityInfo: {}, findNodeHandle: () => null, useWindowDimensions: () => ({ width: 360, height: 640, scale: 1, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ body: {}, label: {} }), BackButton: () => null, Body: 'Text', Button: 'Pressable', Group: 'View', Heading: 'Text', Title: 'Text' }));
vi.mock('../src/trends/words.ts', () => ({ usePointWords: () => ({}), presetLabel: () => '' }));
vi.mock('../src/corrections/CorrectionSheet.tsx', () => ({ CorrectionSheet: () => null }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));

const { TrendScreen } = await import('../src/trends/TrendScreen.tsx');

const unread = { flag: null, ref_low: null, ref_high: null, ref_range_text: 'Desirable < 2.6' };
const row = (o: Partial<ChartRow> = {}): ChartRow => ({ ...val('LDL_C', '182', '2026-03-12', unread), id: 'a', ...o });
const mmol = () => row({ value_original: '3.7', unit_original: 'mmol/L', value_normalised: 143.08 });

async function screen(r: ChartRow) {
  resetRender();
  const el = <TrendScreen plan={{ kind: 'test', code: 'LDL_C' }} series={buildSeries([r])} rows={[r]} personId={r.profile_id} read={async () => ({ ok: true, rows: [r] })}
    person={null} calm={false} online onBack={() => {}} onOpenOwn={() => {}} />;
  (byTestId(await renderSettled(el), 'trend-latest')!.props.onPress as () => void)(); // a press on the newest result opens its details
  return renderSettled(el);
}
beforeEach(resetRender);

describe('STORY-026 the latest value block and point details (Android)', () => {
  it('STORY-026 the latest value has no status pill and shows the printed words', async () => {
    const tree = await screen(row());
    expect(byTestId(tree, 'trend-latest-pill')).toBeNull();
    expect(textOf([byTestId(tree, 'trend-latest')!])).not.toContain('status.noRange');
    expect(textOf([byTestId(tree, 'trend-latest-range')!]).replace(/\s+/g, ' ')).toContain('trends.details.range[Desirable < 2.6]');
    expect(seen.ranges.map((r) => r?.replace(/\s+/g, ' ') ?? r)).toEqual(['trends.details.range[Desirable < 2.6]']);
  });
  it('STORY-026 a converted value says the words are as printed', async () => {
    const tree = await screen(mmol());
    expect(textOf([byTestId(tree, 'trend-latest-range')!]).replace(/\s+/g, ' ')).toContain('trends.details.range[Desirable < 2.6 trends.words.asPrinted]');
    expect(seen.ranges.map((r) => r?.replace(/\s+/g, ' ') ?? r)).toEqual(['trends.details.range[Desirable < 2.6 trends.words.asPrinted]']);
  });
  it('STORY-026 control: no range printed adds no words', async () => {
    const tree = await screen(row({ ref_range_text: null }));
    expect(byTestId(tree, 'trend-latest-range')).toBeNull();
    expect(seen.ranges.map((r) => r?.replace(/\s+/g, ' ') ?? r)).toEqual([null]);
  });
});
