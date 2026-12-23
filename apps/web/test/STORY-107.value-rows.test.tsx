// STORY-107 AC7, AC9 (web): a value row reads name, value, pill, range line, range words, change, in that order.
// Home (STORY-028 card) and DF-3 (S5-B10 "Values in this report") are written against those stories' own props and test ids.
// Team lead rulings: change line on Home only; TR-1 gains the range words; Source deleted is one pill. TR-1 and VR-2 are checked in e2e/web/STORY-107-value-rows.spec.ts.
import { describe, expect, it } from 'vitest';
import { all, byId, idsOf } from './helpers/html.ts';
import { load, render } from './helpers/render.tsx';

const noop = () => {};
const card = (o: object = {}) => ({
  code: 'LDL_C', name: 'LDL cholesterol', value: 162, valueText: '162', unit: 'mg/dL', reportedValue: null, reportedUnit: null, reportedText: null, status: 'high',
  unverified: false, sourceDeleted: false, date: '2026-06-14', low: null, high: 100, printedRange: null, change: { kind: 'up', amount: '12', since: '2026-01-10' }, ...o,
});
const home = async (o: object = {}) => {
  const { SummaryCardView } = await load<{ SummaryCardView: (p: { card: object; look: string }) => React.ReactElement }>('../../src/summary/SummaryCard.tsx');
  return render(<SummaryCardView card={card(o)} look="standard" />);
};
const inOrder = (html: string, ids: string[]) => idsOf(html).filter((id) => ids.includes(id));

describe('STORY-107 value rows', () => {
  it('STORY-107 AC7 Home: name, value, pill, line, range words, change', async () => {
    const want = ['summary-name-LDL_C', 'summary-value-LDL_C', 'summary-status-LDL_C', 'summary-rangeline-LDL_C', 'summary-range-LDL_C', 'summary-change-LDL_C'];
    expect(inOrder(await home(), want)).toEqual(want);
  });
  it('STORY-107 AC3 Home with no range: a pill and no line', async () => {
    const html = await home({ status: 'no_range', high: null });
    expect(byId(html, 'summary-rangeline-LDL_C')).toBeNull();
    expect(byId(html, 'summary-status-LDL_C')).not.toBeNull();
  });
  it('STORY-107 AC9 Home, source deleted: one pill with both words, and the line stays', async () => {
    const html = await home({ sourceDeleted: true });
    const pill = byId(html, 'summary-status-LDL_C')!;
    expect(all(pill, (e) => e.attrs['data-testid'] === 'summary-chip-LDL_C-chip-sourceDeleted')).toHaveLength(1);
    expect(byId(html, 'summary-deleted-LDL_C')).not.toBeNull();
    expect(byId(html, 'summary-rangeline-LDL_C')).not.toBeNull();
  });
  it('STORY-107 AC7 DF-3: name, value, pill, line, range words', async () => {
    const { ReportValues } = await load<{ ReportValues: (p: Record<string, unknown>) => React.ReactElement }>('../../src/reports/ReportValues.tsx');
    const v = { id: 'v1', name: 'LDL cholesterol', value: '162', unit: 'mg/dL', range: { kind: 'between', low: '50', high: '100', unit: 'mg/dL' }, state: 'high', unverified: false, waiting: false };
    const html = render(<ReportValues status="ready" values={[v, { ...v, id: 'v2', range: null, state: 'no_range' }]} date="14 Jun 2026" inTrash={false} online calm onSee={noop} onRetry={noop} />);
    const want = ['report-value-name-v1', 'report-value-value-v1', 'report-value-status-v1', 'report-value-rangeline-v1', 'report-value-range-v1'];
    expect(inOrder(html, want)).toEqual(want);
    expect(byId(html, 'report-value-rangeline-v2')).toBeNull();
  });
});
