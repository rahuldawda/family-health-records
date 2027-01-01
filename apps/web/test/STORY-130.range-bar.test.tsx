// STORY-130 (web): the accurate bar as drawn, its sizes, the limits under it, the one explanation on a page, and the pages that have no bar. Made-up numbers only.
import { describe, expect, it } from 'vitest';
import { RANGE_LINE_SIZES, type ListedValue, type SummaryCard, type SummaryView } from '@fhr/core';
import { RangeLine, type RangeLineProps } from '../src/RangeLine.tsx';
import { ReportValues } from '../src/reports/ReportValues.tsx';
import { SummaryRegion } from '../src/summary/SummaryRegion.tsx';
import { declsOf } from './helpers/css-rules.ts';
import { all, byId, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const draw = (p: Partial<RangeLineProps> = {}) => render(<RangeLine valueText="85" unit="mg/dL" low={70} high={100} rangeUnit="mg/dL" refText="70 - 100" status="in_range" width={296} testId="bar" {...p} />);
const NOTE = 'The shaded part is the range on that report. A double arrow means further out than the bar can show. The bar does not show how serious a result is, and bars of different tests or reports cannot be compared.';
const noop = () => {};

describe('STORY-130 the bar (web)', () => {
  it.each([['standard', 'card', '24'], ['calm', 'calm', '28'], ['table', 'table', '18']] as const)('STORY-130 %s: its own height, and the lines of the stylesheet are core\'s', (look, size, height) => {
    expect(byId(draw({ look }), 'bar')!.attrs['height']).toBe(height);
    const of = (part: string) => declsOf(look === 'standard' ? `.range-line__${part}` : `.range-line--${look} .range-line__${part}`)['stroke-width'];
    expect([of('track'), of('segment')]).toEqual([`${RANGE_LINE_SIZES[size].track}px`, `${RANGE_LINE_SIZES[size].track}px`]);
  });
  it.each([['in_range', '85', 'upright'], ['high', '118', 'triangle-up'], ['low', '60', 'triangle-down']] as const)('STORY-130 %s: the shape says the side without colour', (status, valueText, shape) => {
    expect(byId(draw({ status, valueText }), 'bar-marker')!.attrs['data-shape']).toBe(shape);
  });
  it('STORY-130 a double arrow in the mark\'s colour only when the value is further out than the bar', () => {
    expect(byId(draw({ status: 'high', valueText: '118' }), 'bar-beyond')).toBeNull();
    expect(byId(draw({ status: 'high', valueText: '300' }), 'bar-beyond')!.attrs['class']).toContain('range-line__arrow--high');
    expect(declsOf('.range-line__arrow--high')['stroke']).toBe('var(--color-status-high)');
    expect(declsOf('.range-line__arrow--low')['stroke']).toBe('var(--color-status-low)');
  });
  it('STORY-130 cards and Calm have the limits under the band, a table has none', () => {
    for (const look of ['standard', 'calm'] as const) expect([text(byId(draw({ look }), 'bar-limit-low')), text(byId(draw({ look }), 'bar-limit-high'))]).toEqual(['70', '100']);
    expect(byId(draw({ look: 'table', width: 232 }), 'bar-limits')).toBeNull();
  });
  it('STORY-130 hidden from screen readers, limits too, with no style attribute (CSP)', () => {
    const html = draw({ status: 'high', valueText: '300' });
    expect(all(html, (e) => e.tag === 'svg').every((e) => e.attrs['aria-hidden'] === 'true' && e.attrs['focusable'] === 'false')).toBe(true);
    expect(all(html, (e) => 'style' in e.attrs || 'tabindex' in e.attrs)).toEqual([]);
  });
});

describe('STORY-130 the pages (web)', () => {
  const card = (o: object = {}) => ({ code: 'LDL_C', name: 'LDL cholesterol', value: 162, valueText: '162', unit: 'mg/dL', reportedValue: null, reportedUnit: null, reportedText: null, status: 'high', unverified: false, sourceDeleted: false, date: '2026-06-14', low: null, high: 100, printedRange: null, change: null, ...o }) as unknown as SummaryCard;
  const home = (cards: SummaryCard[], look: 'standard' | 'calm' = 'standard') => render(<SummaryRegion look={look} view={{ kind: 'content', summary: { out: cards, outAll: cards, outHidden: 0, latest: [], latestAll: [], latestHidden: 0, waiting: 0, unclear: 0, notShownFlagged: 0 } } as unknown as SummaryView} />);
  const value = (o: object = {}) => ({ id: 'v1', name: 'LDL cholesterol', value: '162', unit: 'mg/dL', range: { kind: 'between', low: 50, high: 100, unit: 'mg/dL' }, state: 'high', unverified: false, waiting: false, ...o }) as unknown as ListedValue;
  const report = (values: ListedValue[]) => render(<ReportValues status="ready" values={values} date="14 Jun 2026" inTrash={false} online calm={false} onSee={noop} onRetry={noop} />);

  it.each(['standard', 'calm'] as const)('STORY-130 Home, %s: the explanation stands once however many bars there are, and not at all without one', (look) => {
    expect(all(home([card(), card({ code: 'HDL_C' })], look), (e) => e.attrs['data-testid'] === 'summary-bar-note').map((e) => text(e))).toEqual([NOTE]);
    expect(byId(home([card({ status: 'no_range', high: null })], look), 'summary-bar-note')).toBeNull();
  });
  it('STORY-130 a report: the explanation once; a value that waits for a person has no bar', () => {
    const html = report([value(), value({ id: 'v2' }), value({ id: 'v3', waiting: true, state: null })]);
    expect(all(html, (e) => e.attrs['data-testid'] === 'report-values-bar-note').map((e) => text(e))).toEqual([NOTE]);
    expect(byId(html, 'report-value-rangeline-v1')).not.toBeNull();
    expect(byId(html, 'report-value-rangeline-v3')).toBeNull();
    expect(byId(report([value({ waiting: true, state: null })]), 'report-values-bar-note')).toBeNull();
  });
});
