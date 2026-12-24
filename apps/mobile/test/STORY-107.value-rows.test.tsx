// STORY-107 AC7, AC9 (Android): the Home card reads name, value, pill, line, range words, change. Written against the STORY-028 card's props and test ids.
// DF-3 waits for feat/s5-b10-android (team lead ruling). TR-1 and VR-2 are in e2e/mobile/STORY-107-value-rows.yaml.
import { describe, expect, it, vi } from 'vitest';
import { all, byId, idsOf } from './helpers/html.ts';
import { load, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', async () => (await import('./helpers/svg-stub-s5b7.tsx')).svgStub);

const card = (o: object = {}) => ({
  code: 'LDL_C', name: 'LDL cholesterol', value: 162, valueText: '162', unit: 'mg/dL', reportedValue: null, reportedUnit: null, reportedText: null, status: 'high',
  unverified: false, sourceDeleted: false, date: '2026-06-14', low: null, high: 100, printedRange: null, change: { kind: 'up', amount: '12', since: '2026-01-10' }, ...o,
});
const home = async (o: object = {}) => {
  const { SummaryCardView } = await load<{ SummaryCardView: (p: { card: object; look: string }) => React.ReactElement }>('../../src/summary/SummaryCard.tsx');
  return render(<SummaryCardView card={card(o)} look="standard" />);
};

describe('STORY-107 Home value card (Android)', () => {
  it('STORY-107 AC7 name, value, pill, line, range words, change', async () => {
    const want = ['summary-name-LDL_C', 'summary-value-LDL_C', 'summary-status-LDL_C', 'summary-rangeline-LDL_C', 'summary-range-LDL_C', 'summary-change-LDL_C'];
    expect(idsOf(await home()).filter((id) => want.includes(id))).toEqual(want);
  });
  it('STORY-107 AC3 no range: a pill and no line', async () => {
    const html = await home({ status: 'no_range', high: null });
    expect(byId(html, 'summary-rangeline-LDL_C')).toBeNull();
    expect(byId(html, 'summary-status-LDL_C')).not.toBeNull();
  });
  it('STORY-107 AC9 source deleted: one pill with both words, and the line stays', async () => {
    const html = await home({ sourceDeleted: true });
    expect(all(byId(html, 'summary-status-LDL_C')!, (e) => e.attrs['data-testid'] === 'summary-chip-LDL_C-chip-sourceDeleted')).toHaveLength(1);
    expect(byId(html, 'summary-deleted-LDL_C')).not.toBeNull();
    expect(byId(html, 'summary-rangeline-LDL_C')).not.toBeNull();
  });
});
