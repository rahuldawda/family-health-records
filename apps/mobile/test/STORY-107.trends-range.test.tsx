// STORY-107 AC7 as changed on 2 January 2027 (clinical specialist and team lead), Android: in the look the Trends list has no range in numbers; its limits are the lines of the small chart, TalkBack says it, and it
// stands on the page of the test. Calm prints it. Under one test's chart an older result has its own range where that is another than the newest one's. Synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { buildSeries, rowsById, seriesInfo, type ChartRow } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { palettes } from '@fhr/ui';
import { all, byId, text } from './helpers/html.ts';
import { val } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => Object.assign((await import('./helpers/rn-stub-s4.tsx')).makeReactNativeStub(), { useWindowDimensions: () => ({ width: 412, height: 915, scale: 1, fontScale: 1 }) }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { TestList, TrendsTab } = await import('../src/trends/TrendsTab.tsx');
const { LookTest } = await import('../src/trends/LookTest.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');

const i18n = createI18n({ locale: 'en-IN' }).instance;
const noop = () => {};
const render = (el: React.ReactElement, calm = false) => renderToString(<I18nextProvider i18n={i18n}><LookSizes calm={calm}>{calm ? <ScaleProvider scale="calm">{el}</ScaleProvider> : el}</LookSizes></I18nextProvider>);
const flat = (s: string) => s.replace(/[\u200b\u2060]/g, '').replace(/\s+/g, ' ').trim();
const ldl = (id: string, on: string, v: string, high: number | null, o: Partial<ChartRow> = {}): ChartRow => ({ ...val('LDL_C', v, on, { unit: 'mg/dL', flag: null, ref_low: null, ref_high: high, ref_range_text: high === null ? null : `< ${high}` }), id, ...o });
const list = (rows: ChartRow[]) => render(<TrendsTab {...({ calm: false, series: buildSeries(rows), rows, query: '', onQuery: noop, onOpenTest: noop, onOpenPreset: noop, onMore: noop, emptyKind: 'none' } as Parameters<typeof TrendsTab>[0])} />);
/** Calm has the list on a page of its own, "More". */
const calmList = (rows: ChartRow[]) => render(<TestList series={buildSeries(rows)} rows={rows} query="" calm onOpenTest={noop} />, true);
const page = (rows: ChartRow[]) => { const s = buildSeries(rows)[0]!; const by = rowsById(rows); return render(<LookTest series={s} info={seriesInfo(s, by)} rows={by} onOpen={noop} />); };
const TWO = [ldl('a', '2025-06-15', '90', 100), ldl('b', '2026-03-14', '141', 100)];

describe('STORY-107 AC7 the range in the Trends list (Android)', () => {
  it('STORY-107 AC7 Standard: no range in numbers on the row; TalkBack says it', () => {
    const row = byId(list(TWO), 'trends-row-LDL_C')!;
    expect(byId(list(TWO), 'trends-row-range-LDL_C')).toBeNull();
    expect(flat(text(row))).not.toMatch(/range|under|\b100\b/i);
    expect(flat(row.attrs['aria-label']!)).toContain('Report range under 100 mg/dL');
  });
  it.each([['one limit', null, 1], ['two limits', 70, 2]] as const)('STORY-107 AC7 STORY-132 AC1 Standard: %s: the small chart draws each limit as a line, in the colour that reaches 3 to 1', (_n, low, lines) => {
    const row = byId(list(TWO.map((r) => ({ ...r, ref_low: low, ref_range_text: low === null ? '< 100' : '70 - 100' }))), 'trends-row-LDL_C')!;
    const strokes = all(row, (e) => e.tag === 'path' && /^M[\d.]+ [\d.]+H[\d.]+$/.test(e.attrs['d'] ?? '')).map((e) => e.attrs['stroke']);
    expect(strokes).toEqual(Array.from({ length: lines }, () => palettes.green.light.band));
  });
  it('STORY-107 AC7 Calm: the range stands on the row in numbers', () => {
    expect(flat(text(byId(calmList(TWO), 'trends-row-range-LDL_C')))).toBe('Report range under 100 mg/dL');
  });
  it('STORY-107 AC7 no range printed: the row says "No range on report", seen and heard', () => {
    const html = list([ldl('b', '2026-03-14', '141', null)]);
    expect(flat(text(byId(html, 'trends-row-status-LDL_C')))).toBe('No range on report'); expect(byId(html, 'trends-row-LDL_C')!.attrs['aria-label']).toContain('No range on report');
  });
});

describe('STORY-107 AC7 the range on the page of one test (Android)', () => {
  it('STORY-107 AC7 the newest result has its range in numbers', () => { expect(flat(text(byId(page(TWO), 'trend-latest-range')))).toBe('under 100'); });
  it('STORY-107 AC7 an older result has its own range where it is another than the newest one\'s, and only there', () => {
    const html = page([ldl('x', '2022-06-15', '122', 130), ldl('n', '2023-06-15', '118', null), ...TWO]);
    expect(flat(text(byId(html, 'trend-row-range-x')))).toBe('under 130');
    expect(byId(html, 'trend-row-range-a')).toBeNull(); expect(byId(html, 'trend-row-range-n')).toBeNull();
    expect(flat(text(byId(html, 'trend-row-n')))).toContain('No range on report');
    expect(flat(byId(html, 'trend-row-x')!.attrs['aria-label']!).match(/report range under 130/gi), 'said once').toHaveLength(1);
  });
  it('STORY-107 AC7 the newest has no range: an older one that has one shows it', () => {
    const html = page([ldl('a', '2025-06-15', '90', 100), ldl('b', '2026-03-14', '141', null)]);
    expect(byId(html, 'trend-latest-range')).toBeNull(); expect(flat(text(byId(html, 'trend-row-range-a')))).toBe('under 100');
  });
  it('STORY-107 AC7 TalkBack hears the range of every older result that has one, also where it is not shown', () => {
    expect(flat(byId(page(TWO), 'trend-row-a')!.attrs['aria-label']!)).toMatch(/report range under 100/i);
  });
});
