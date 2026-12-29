// STORY-114 AC6, Android: after a saved correction the chart point says the new number and "corrected" also when the read of the marks fails, and the old number never stays without a word when the values
// cannot be read again (job 162249735477, 29 Dec 2026). The real page, screen, store and mark rule run together; only the drawing is replaced. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartRow, Series } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const world = vi.hoisted(() => ({ value: '48', chart: true, marks: 'ok' as 'ok' | 'fail', history: new Set<string>(), drawn: [] as string[], correct: undefined as ((id: string) => void) | undefined }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', Modal: 'Modal', ScrollView: 'ScrollView', BackHandler: { addEventListener: () => ({ remove: () => {} }) }, useWindowDimensions: () => ({ width: 360, height: 640, scale: 1, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), BackButton: () => null, Body: 'Text', Button: 'Pressable', Group: 'View', Heading: 'Text', Title: 'Text', Icon: () => null }));
vi.mock('../src/trends/TrendChart.tsx', () => ({ TrendChart: (p: { series: Series[]; onCorrect?: (id: string) => void }) => {
  const pt = p.series[0]!.points[0] as { value: number; corrected?: boolean };
  world.drawn.push(`${pt.value}${pt.corrected ? ' corrected' : ''}`); world.correct = p.onCorrect; return 'the chart';
} }));
vi.mock('../src/trends/PointDetails.tsx', () => ({ PointDetails: () => null }));
vi.mock('../src/trends/AddTest.tsx', () => ({ AddTest: () => null }));
vi.mock('../src/trends/TrendsTab.tsx', () => ({ TrendsTab: 'TrendsTab', TestList: 'TestList' }));
vi.mock('../src/trends/words.ts', () => ({ usePointWords: () => ({}), presetLabel: () => '' }));
vi.mock('../src/trends/scroll.ts', () => ({ useTrendsScroll: () => ({ inShell: true, opened: () => {}, closed: () => {}, onPageLayout: () => {}, keep: () => () => {} }) }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: () => null, PersonLoadState: () => null }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: () => null }));
vi.mock('../src/review/access.ts', () => ({ mayAnswer: () => true, useReviewAccess: () => 'owner', openValuesToCheck: () => {} }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));
vi.mock('../src/corrections/CorrectionSheet.tsx', () => ({ CorrectionSheet: 'CorrectionSheet' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => { if (world.marks === 'fail') throw new Error('corrected_ids_not_read'); return world.history; } } }));
const row = (): ChartRow => ({ id: ID, profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'HDL_C', value_normalised: Number(world.value), unit_normalised: 'mg/dL', value_original: world.value, unit_original: 'mg/dL', ref_low: 40, ref_high: null, ref_range_text: '> 40', flag: null, taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false } as unknown as ChartRow);
vi.mock('../src/trends/chart-api.ts', () => ({
  chartApi: { chartValues: async () => (world.chart ? { ok: true, rows: [row()] } : { ok: false, status: 503, code: 'failed', messageKey: 'chart.loadFailed' }) },
  documentApi: { waitingCount: async () => ({ ok: true, reports: 1, waiting: 0 }), documentInfo: async () => ({ ok: true, docs: [] }) },
}));

// the pauses between two tries take no time here
const real = globalThis.setTimeout;
vi.stubGlobal('setTimeout', (f: () => void, ms?: number) => real(f, ms && ms >= 1000 ? 0 : ms));

const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');
const choice = { resolve: () => ({ personId: 'p-1' }) } as never;
const token = async () => 'token';
let tree: (Node | string)[] = [];
const draw = async (times = 6) => { for (let i = 0; i < times; i++) tree = await renderSettled(<TrendsPage look="standard" choice={choice} token={token} online />); };
const find = (type: string, l: (Node | string)[] = tree): Node | null => { for (const n of l) { if (typeof n === 'string') continue; if (n.type === type) return n; const f = find(type, n.children); if (f) return f; } return null; };
const has = (id: string) => byTestId(tree, id) !== null;
const latest = () => textOf([byTestId(tree, 'trend-latest')!]);
/** Opens HDL and the sheet of its one value, then saves 38: the server has it, and what it answers next is the test's. */
async function correctTo38(after: { chart?: boolean; marks?: 'ok' | 'fail' }) {
  await draw();
  (find('TrendsTab')!.props.onOpenTest as (c: string) => void)('HDL_C'); await draw();
  expect(world.drawn.at(-1)).toBe('48');
  world.correct!(ID); await draw();
  expect(find('CorrectionSheet')!.props.valueId).toBe(ID);
  Object.assign(world, { value: '38', history: new Set([ID]), drawn: [] }, after);
  (find('CorrectionSheet')!.props.onSaved as () => void)(); await draw();
}
beforeEach(() => { resetRender(); Object.assign(world, { value: '48', chart: true, marks: 'ok', history: new Set(), drawn: [], correct: undefined }); });

describe('STORY-114 AC6 the chart after a saved correction (Android)', () => {
  it.each(['ok', 'fail'] as const)('STORY-114 the point says 38 and "corrected"; the read of the marks: %s', async (marks) => {
    await correctTo38({ marks });
    expect(world.drawn.at(-1)).toBe('38 corrected');
    expect(world.drawn).not.toContain('48 corrected');
    expect(latest()).toContain('38');
  });
  it('STORY-114 the new values cannot be read: the screen says so, the old number is gone, and "Try again" brings 38 with its mark', async () => {
    await correctTo38({ chart: false });
    expect(has('trend-error')).toBe(true);
    expect(has('trend-latest')).toBe(false);
    expect(find('CorrectionSheet')).not.toBeNull(); // the sheet over it stays: it shows the saved value
    world.chart = true;
    (byTestId(tree, 'trend-retry')!.props.onPress as () => void)(); await draw();
    expect(world.drawn.at(-1)).toBe('38 corrected');
    expect(world.drawn).not.toContain('48 corrected');
  });
});
