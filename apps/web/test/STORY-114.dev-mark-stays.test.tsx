// STORY-114 AC6, web: after a saved correction the chart point says the new number and "corrected" also when the read of the marks fails (the Android job 162249735477, 29 Dec 2026, showed the fault; both apps
// had it). The real page, screen, store and mark rule run together; only the drawing is replaced. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartRow, Series } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const world = vi.hoisted(() => ({ value: '48', chart: true, marks: 'ok' as 'ok' | 'fail', history: new Set<string>(), drawn: [] as string[], correct: undefined as ((id: string) => void) | undefined }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/Heading.tsx', () => ({ PageTitle: (p: { testId: string }) => <h1 data-testid={p.testId} />, Heading: 'h2' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'div', PersonLoadState: 'div' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: () => null }));
vi.mock('../src/review/access.ts', () => ({ mayAnswer: () => true, useReviewAccess: () => 'owner', openValuesToCheck: () => {} }));
vi.mock('../src/trends/useSize.ts', () => ({ useWidth: () => [{ current: null }, 360, 360] }));
vi.mock('../src/trends/TrendChart.tsx', () => ({ TrendChart: (p: { series: Series[]; corrected?: ReadonlySet<string>; onCorrect?: (id: string) => void }) => {
  const pt = p.series[0]!.points[0]!;
  world.drawn.push(`${pt.value}${p.corrected?.has(pt.id) ? ' corrected' : ''}`); world.correct = p.onCorrect; return 'the chart';
} }));
vi.mock('../src/trends/PointDetails.tsx', () => ({ PointDetails: () => null }));
vi.mock('../src/trends/AddTest.tsx', () => ({ AddTest: () => null }));
vi.mock('../src/trends/TrendsTab.tsx', () => ({ TrendsTab: 'trends-tab', TestList: 'test-list' }));
vi.mock('../src/corrections/ValueSheet.tsx', () => ({ ValueSheet: 'value-sheet' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => { if (world.marks === 'fail') throw new Error('corrected_ids_not_read'); return world.history; } } }));
const row = (): ChartRow => ({ id: ID, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'HDL_C', value_normalised: Number(world.value), unit_normalised: 'mg/dL', value_original: world.value, unit_original: 'mg/dL', ref_low: 40, ref_high: null, ref_range_text: '> 40', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false } as unknown as ChartRow);
vi.mock('../src/chart-api.ts', () => ({
  chartApi: { chartValues: async () => (world.chart ? { ok: true, rows: [row()] } : { ok: false, status: 503, code: 'failed', messageKey: 'chart.loadFailed' }) },
  documentApi: { waitingCount: async () => ({ ok: true, reports: 1, waiting: 0 }), documentInfo: async () => ({ ok: true, docs: [] }) },
}));
// the pauses between two tries take no time here
const real = globalThis.setTimeout;
vi.stubGlobal('setTimeout', (f: () => void, ms?: number) => real(f, ms && ms >= 1000 ? 0 : ms));
vi.stubGlobal('CSS', { escape: (s: string) => s });
let entry: unknown = null;
vi.stubGlobal('history', { get state() { return entry; }, pushState: (s: unknown) => { entry = s; }, replaceState: (s: unknown) => { entry = s; }, back: () => {}, go: () => {} });
vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {}, scrollTo: () => {} });
vi.stubGlobal('document', { querySelector: () => null });

const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');
const choice = { resolve: () => ({ personId: 'p-1' }) } as never;
const token = async () => 'token';
const family = {} as never;
let tree: (Node | string)[] = [];
const draw = async (times = 6) => { for (let i = 0; i < times; i++) tree = await renderSettled(<TrendsPage look="standard" choice={choice} token={token} family={family} online />); };
const find = (type: string, l: (Node | string)[] = tree): Node | null => { for (const n of l) { if (typeof n === 'string') continue; if (n.type === type) return n; const f = find(type, n.children); if (f) return f; } return null; };
/** Opens HDL and the sheet of its one value, then saves 38: the server has it, and what it answers next is the test's. */
async function correctTo38(after: { chart?: boolean; marks?: 'ok' | 'fail' }) {
  await draw();
  (find('trends-tab')!.props.onOpenTest as (c: string) => void)('HDL_C'); await draw();
  expect(world.drawn.at(-1)).toBe('48');
  world.correct!(ID); await draw();
  expect(find('value-sheet')!.props.valueId).toBe(ID);
  Object.assign(world, { value: '38', history: new Set([ID]), drawn: [] }, after);
  (find('value-sheet')!.props.onSaved as (id: string) => void)(ID); await draw();
}
beforeEach(() => { resetRender(); entry = null; Object.assign(world, { value: '48', chart: true, marks: 'ok', history: new Set(), drawn: [], correct: undefined }); });

describe('STORY-114 AC6 the chart after a saved correction (web)', () => {
  it.each(['ok', 'fail'] as const)('STORY-114 the point says 38 and "corrected"; the read of the marks: %s', async (marks) => {
    await correctTo38({ marks });
    expect(world.drawn.at(-1)).toBe('38 corrected');
    expect(world.drawn).not.toContain('48 corrected');
  });
  it('STORY-114 the new values cannot be read: the screen says so, and "Try again" brings 38 with its mark', async () => {
    await correctTo38({ chart: false });
    expect(byTestId(tree, 'trend-error')).not.toBeNull();
    expect(byTestId(tree, 'trend-latest')).toBeNull();
    expect(find('value-sheet')).not.toBeNull(); // the sheet over it stays: it shows the saved value
    world.chart = true;
    (byTestId(tree, 'trend-retry')!.props.onClick as () => void)(); await draw();
    expect(world.drawn.at(-1)).toBe('38 corrected');
    expect(world.drawn).not.toContain('48 corrected');
  });
});
