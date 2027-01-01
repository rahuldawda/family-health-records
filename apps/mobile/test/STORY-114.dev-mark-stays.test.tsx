// STORY-114 AC6, Android: after a saved correction the chart point says the new number and "corrected" also when the read of the marks fails, and the old number never stays without a word when the values
// cannot be read again (job 162249735477, 29 Dec 2026). The real page, screen, store and mark rule run together; only the drawing is replaced. Made-up values only.
import { createElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartRow, Series } from '@fhr/core';
import { renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const world = vi.hoisted(() => ({ value: '48', chart: 'ok' as 'ok' | 'fail' | 'hold', held: [] as (() => void)[], marks: 'ok' as 'ok' | 'fail', history: new Set<string>(), rows: undefined as (() => unknown[]) | undefined, drawn: [] as string[], openPoint: undefined as (() => void) | undefined, correct: undefined as ((id: string) => void) | undefined }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', Modal: 'Modal', Pressable: 'Pressable', AccessibilityInfo: {}, findNodeHandle: () => null, ScrollView: 'ScrollView', BackHandler: { addEventListener: () => ({ remove: () => {} }) }, useWindowDimensions: () => ({ width: 360, height: 640, scale: 1, fontScale: 1 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ body: { fontSize: 18, lineHeight: 26 } }), BackButton: 'BackButton', Body: 'Text', Button: 'Pressable', Group: 'View', Heading: 'Text', Title: 'Text', Icon: () => null }));
// one test has its own page (STORY-132); "Correct" is in the details that a press on a result opens
vi.mock('../src/trends/TrendChart.tsx', () => ({ TrendChart: () => null }));
vi.mock('../src/trends/LookTest.tsx', () => ({ LookTest: (p: { series: Series; onOpen: (id: string) => void }) => {
  const s = p.series; const r = s.points[0] ?? s.signed?.[0];
  if (!r) return null;
  const pt = { id: r.id, value: 'value' in r ? r.value : r.text, corrected: (r as { corrected?: boolean }).corrected };
  world.drawn.push(`${pt.value}${pt.corrected ? ' corrected' : ''}`); world.openPoint = () => p.onOpen(r.id); return createElement('View', { testID: 'trend-latest' } as never, createElement('Text', { testID: 'point' } as never, world.drawn.at(-1)));
} }));
vi.mock('../src/trends/PointDetails.tsx', () => ({ PointDetails: (p: { onCorrect?: (id: string) => void }) => { world.correct = p.onCorrect; return null; } }));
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
const other = { ...row(), id: '22222222-2222-4222-8222-222222222222', marker_code: 'LDL_C', value_original: '99', value_normalised: 99 } as ChartRow;
vi.mock('../src/trends/chart-api.ts', () => ({
  chartApi: { chartValues: async () => {
    if (world.chart === 'hold') await new Promise<void>((done) => { world.held.push(done); });
    return world.chart === 'fail' ? { ok: false, status: 503, code: 'failed', messageKey: 'chart.loadFailed' } : { ok: true, rows: world.rows?.() ?? [row(), other] };
  } },
  documentApi: { waitingCount: async () => ({ ok: true, reports: 1, waiting: 0 }), documentInfo: async () => ({ ok: true, docs: [] }) },
}));

// the pauses between two tries take no time here
const real = globalThis.setTimeout;
vi.stubGlobal('setTimeout', (f: () => void, ms?: number) => real(f, ms && ms >= 1000 ? 0 : ms));

const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');
const choice = { resolve: () => ({ personId: 'p-1' }) } as never;
const token = async () => 'token';
let tree: (Node | string)[] = [];
let online = true;
const draw = async (times = 6) => { for (let i = 0; i < times; i++) tree = await renderSettled(<TrendsPage look="standard" choice={choice} token={token} online={online} />); };
const find = (type: string, l: (Node | string)[] = tree): Node | null => { for (const n of l) { if (typeof n === 'string') continue; if (n.type === type) return n; const f = find(type, n.children); if (f) return f; } return null; };
/** What a person sees: nothing inside a hidden box. */
const seen = (id: string, l: (Node | string)[] = tree): Node | null => { for (const n of l) { if (typeof n === 'string' || (n.props.style as { display?: string } | undefined)?.display === 'none') continue; if (n.props.testID === id) return n; const f = seen(id, n.children); if (f) return f; } return null; };
const latest = () => textOf([seen('trend-latest')!]);
const point = () => { const n = seen('point'); return n ? textOf([n]) : null; };
const closeSheet = async () => { (find('CorrectionSheet')!.props.onClose as () => void)(); await draw(); };
const tryAgain = async (id: string) => { (seen(id)!.props.onPress as () => void)(); await draw(); };
/** Opens HDL and the sheet of its one value, then saves 38: the server has it, and what it answers next is the test's. */
async function correctTo38(after: { chart?: 'ok' | 'fail' | 'hold'; marks?: 'ok' | 'fail' }) {
  await draw();
  (find('TrendsTab')!.props.onOpenTest as (c: string) => void)('HDL_C'); await draw();
  expect(world.drawn.at(-1)).toBe('48');
  world.openPoint!(); await draw();
  world.correct!(ID); await draw();
  expect(find('CorrectionSheet')!.props.valueId).toBe(ID);
  Object.assign(world, { value: '38', history: new Set([ID]), drawn: [] }, after);
  (find('CorrectionSheet')!.props.onSaved as () => void)(); await draw();
}
beforeEach(() => { resetRender(); online = true; Object.assign(world, { value: '48', chart: 'ok', held: [], marks: 'ok', history: new Set(), rows: undefined, drawn: [], correct: undefined }); });

describe('STORY-114 AC6 the chart after a saved correction (Android)', () => {
  it.each(['ok', 'fail'] as const)('STORY-114 the point says 38 and "corrected"; the read of the marks: %s', async (marks) => {
    await correctTo38({ marks });
    expect(world.drawn.at(-1)).toBe('38 corrected');
    expect(world.drawn).not.toContain('48 corrected');
    expect(latest()).toContain('38');
  });
  it('STORY-114 the new values cannot be read: the screen says so, the old number is not shown, and "Try again" brings 38 with its mark', async () => {
    await correctTo38({ chart: 'fail' });
    expect(seen('trend-error')).not.toBeNull();
    expect(seen('trend-latest')).toBeNull();
    expect(find('CorrectionSheet')).not.toBeNull(); // the sheet over it stays: it shows the saved value
    await closeSheet();
    expect(point()).toBeNull();
    expect(seen('trend-title')!.props.focusKey).toBe(0); // the words take TalkBack's focus, not the title before them
    world.chart = 'hold'; await tryAgain('trend-retry');
    expect(seen('trend-title')!.props.focusKey).toBeGreaterThan(0); // the button is gone
    expect(seen('trend-loading')).not.toBeNull();
    expect(point()).toBeNull(); // not the old number with the mark either
    world.chart = 'ok'; world.held.splice(0).forEach((go) => go()); await draw();
    expect(seen('trend-error')).toBeNull();
    expect(latest()).toContain('38');
    expect(point()).toBe('38 corrected');
  });
  it('STORY-114 the sheet is closed before the new number is there: "Loading", never the old number', async () => {
    await correctTo38({ chart: 'hold' });
    expect(seen('trend-latest')).not.toBeNull(); // under the open sheet nothing moves
    await closeSheet();
    expect(seen('trend-loading')).not.toBeNull();
    expect(seen('trend-latest')).toBeNull();
    world.held.splice(0).forEach((go) => go()); await draw();
    expect(seen('trend-loading')).toBeNull();
    expect(latest()).toContain('38');
    expect(world.drawn).not.toContain('48 corrected');
  });
  it('STORY-114 Back to the list before the new number is there: the list waits for it, and says so when it cannot be read', async () => {
    await correctTo38({ chart: 'hold' });
    await closeSheet();
    (find('BackButton')!.props.onPress as () => void)(); await draw();
    expect(find('TrendsTab')).toBeNull();
    expect(seen('trends-loading')).not.toBeNull();
    world.chart = 'fail'; world.held.splice(0).forEach((go) => go()); await draw();
    expect(find('TrendsTab')).toBeNull();
    expect(seen('trends-error')).not.toBeNull();
    online = false; await draw(); world.chart = 'hold'; online = true; await draw(); // the connection comes back: read again, and still not the old number
    expect(seen('trends-loading')).not.toBeNull();
    world.chart = 'fail'; world.held.splice(0).forEach((go) => go()); await draw();
    expect(seen('trends-error')).not.toBeNull();
    world.chart = 'ok'; await tryAgain('trends-retry');
    expect((find('TrendsTab')!.props.rows as ChartRow[])[0]!.value_original).toBe('38');
  });
  it('STORY-114 the connection was lost and comes back: the values are read again without a press', async () => {
    await correctTo38({ chart: 'fail' });
    await closeSheet();
    online = false; await draw();
    expect(seen('trend-offline')).not.toBeNull();
    world.chart = 'ok'; online = true; await draw();
    expect(seen('trend-offline')).toBeNull();
    expect(point()).toBe('38 corrected');
  });
  it.each(['the connection comes back', 'a second save'])('STORY-114 the values could not be read, the sheet is still open, and they are read again (%s): the old number does not come back behind it', async (how) => {
    await correctTo38({ chart: 'fail' });
    expect(point()).toBeNull();
    if (how === 'a second save') { world.chart = 'hold'; (find('CorrectionSheet')!.props.onSaved as () => void)(); await draw(); }
    else { online = false; await draw(); world.chart = 'hold'; online = true; await draw(); }
    expect(find('CorrectionSheet')).not.toBeNull();
    expect(point()).toBeNull();
    expect(seen('trend-latest')).toBeNull();
    world.chart = 'ok'; world.held.splice(0).forEach((go) => go()); await draw();
    expect(point()).toBe('38 corrected');
  });
  it('STORY-114 another chart opened after a correction shows what it read itself, not the values from the correction', async () => {
    await correctTo38({});
    await closeSheet();
    (find('BackButton')!.props.onPress as () => void)(); await draw();
    world.rows = () => [row(), { ...other, value_original: '101', value_normalised: 101 }]; // changed on another phone
    (find('TrendsTab')!.props.onOpenTest as (c: string) => void)('LDL_C'); await draw();
    expect(point()).toBe('101');
    expect(latest()).toContain('101');
  });
  it('STORY-114 the only result of a test, "<5", is corrected to another test: it is gone from this chart', async () => {
    world.rows = () => [{ ...row(), value_original: '<5', value_normalised: null, unit_normalised: null }, other];
    await draw();
    (find('TrendsTab')!.props.onOpenTest as (c: string) => void)('HDL_C'); await draw();
    expect(point()).toContain('5');
    world.openPoint!(); await draw();
  world.correct!(ID); await draw();
    world.rows = () => [{ ...row(), marker_code: 'TG', value_original: '150', value_normalised: 150 }, other]; world.history = new Set([ID]);
    (find('CorrectionSheet')!.props.onSaved as () => void)(); await draw(); await closeSheet();
    expect(point()).toBeNull();
  });
});
