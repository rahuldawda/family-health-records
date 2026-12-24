// STORY-026 and STORY-107 (design section 142, item 5): TR-2 says the latest value's status beside it (Android), outside the value's own box so TalkBack reads it once. Synthetic values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSeries, type ChartRow } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';
import { val } from './helpers/summary-fixtures.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', Modal: 'Modal', useWindowDimensions: () => ({ width: 360, height: 640, scale: 1, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), BackButton: () => null, Body: 'Text', Button: 'Pressable', Group: 'View', Heading: 'Text', Title: 'Text' }));
vi.mock('../src/trends/TrendChart.tsx', () => ({ TrendChart: () => null }));
vi.mock('../src/trends/PointDetails.tsx', () => ({ PointDetails: () => null }));
vi.mock('../src/trends/AddTest.tsx', () => ({ AddTest: () => null }));
vi.mock('../src/trends/words.ts', () => ({ usePointWords: () => ({}), presetLabel: () => '' }));
vi.mock('../src/corrections/CorrectionSheet.tsx', () => ({ CorrectionSheet: () => null }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));

const { TrendScreen } = await import('../src/trends/TrendScreen.tsx');

const range = { flag: null, ref_low: null, ref_high: 100, ref_range_text: '< 100' };
const row = (id: string, v: string, o: Partial<ChartRow> = {}): ChartRow => ({ ...val('LDL_C', v, '2026-01-10', range), id, ...o });
const older = row('old', '150', { taken_on: '2020-01-10' });

async function screen(latest: ChartRow, tab: ChartRow[] = [older, latest]) {
  resetRender();
  return renderSettled(<TrendScreen plan={{ kind: 'test', code: 'LDL_C' }} series={buildSeries(tab)} rows={tab} personId={latest.profile_id} read={async () => ({ ok: true, rows: [older, latest] })}
    person={null} calm={false} online onBack={() => {}} onOpenOwn={() => {}} />);
}
const ids = (nodes: (Node | string)[]): string[] => nodes.flatMap((n) => (typeof n === 'string' ? [] : [...(typeof n.props.testID === 'string' ? [n.props.testID as string] : []), ...ids(n.children)]));
const status = (tree: (Node | string)[]) => { const n = byTestId(tree, 'trend-latest-status'); expect(n, 'trend-latest-status').not.toBeNull(); return n!; };
/** the status words drawn in the pills ("Unverified" and "Source deleted" left out) */
const said = (n: Node): string[] => textOf([n]).split(' ').filter((w) => /^status\.(high|low|inRange|noRange|unclear)$/.test(w));

beforeEach(resetRender);

describe('STORY-026 STORY-107 the status beside the latest value (TR-2, Android)', () => {
  it.each([
    ['High', row('a', '150'), 'high', 'status.high'],
    ['Low', row('a', '35', { ref_low: 40, ref_high: null, ref_range_text: '> 40' }), 'low', 'status.low'],
    ['In range', row('a', '90'), 'in_range', 'status.inRange'],
    ['no range', row('a', '90', { ref_high: null, ref_range_text: null }), 'no_range', 'status.noRange'],
  ] as const)('STORY-026 %s: the pill says it in words, inside the latest line', async (_n, latest, _state, word) => {
    const tree = await screen(latest);
    expect(said(status(tree))).toEqual([word]);
    // the value box is one TalkBack stop: the pill is not inside it, so it is read once, on its own
    const value = byTestId(tree, 'trend-latest')!;
    expect(value.props.accessible).toBe(true);
    expect(byTestId(value.children, 'trend-latest-status')).toBeNull();
    expect(String(value.props.accessibilityLabel)).not.toContain('status.');
    expect(textOf([status(tree)])).not.toContain('status.unverified');
  });
  it('STORY-107 an unverified value says "Unverified" beside its status', async () => {
    const tree = await screen(row('a', '150', { verification_status: 'auto_accepted' }));
    expect(said(status(tree))).toEqual(['status.high']);
    expect(byTestId(tree, 'trend-latest-chip-unverified')).not.toBeNull();
  });
  it('STORY-107 a value whose report was removed says "Source deleted" in the pill', async () => {
    const tree = await screen(row('a', '150', { source_deleted: true, document_id: null }));
    expect(textOf([status(tree)])).toContain('status.sourceDeleted');
  });
  it('STORY-026 a corrected value: the pill follows the value as read now, not the one the list still holds', async () => {
    const tree = await screen(row('a', '90'), [older, row('a', '150')]);
    expect(said(status(tree))).toEqual(['status.inRange']);
  });
  it('STORY-026 no test id twice', async () => {
    const all = ids(await screen(row('a', '150', { verification_status: 'auto_accepted', source_deleted: true, document_id: null })));
    expect(all.filter((x, i) => all.indexOf(x) !== i)).toEqual([]);
  });
});
