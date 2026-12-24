// STORY-026, web (developer test): the steps inside Trends live in memory only, so after a reload (or on coming back to a step from another screen) the page shows the Trends tab while the browser's history still
// stands on the step. Back, in the page or the browser's, must then agree with what is shown and never leave the person where nothing happens (NAVIGATION.md: levels, and Back goes one level up). Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartRow } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/Heading.tsx', () => ({ PageTitle: (p: { testId: string }) => <h1 data-testid={p.testId} /> }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'footer' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'div', PersonLoadState: 'div' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: 'div' }));
vi.mock('../src/trends/useSize.ts', () => ({ useWidth: () => [{ current: null }, 360, 360] }));
vi.mock('../src/trends/TrendScreen.tsx', () => ({ TrendScreen: 'trend-screen' }));
vi.mock('../src/trends/TrendsTab.tsx', () => ({ TrendsTab: 'trends-tab', TestList: 'test-list' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => new Set<string>() } }));
const row: ChartRow = { id: 'v-1', profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false };
vi.mock('../src/chart-api.ts', () => ({ chartApi: { chartValues: async () => ({ ok: true, rows: [row] }) }, documentApi: { waitingCount: async () => ({ ok: true, reports: 1, waiting: 0 }), documentInfo: async () => ({ ok: true, docs: [] }) } }));

const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');

/** The browser's history: entries and the one shown. Traversal is later, as in a browser, and tells the page with `popstate`. */
let entries: unknown[] = [];
let at = 0;
const listeners = new Set<() => void>();
const go = (n: number) => { setTimeout(() => { const to = at + n; if (to < 0 || to >= entries.length || n === 0) return; at = to; for (const f of [...listeners]) f(); }, 0); };
vi.stubGlobal('history', {
  get state() { return entries[at]; },
  pushState: (s: unknown) => { entries = [...entries.slice(0, at + 1), s]; at += 1; },
  replaceState: (s: unknown) => { entries[at] = s; },
  back: () => go(-1), forward: () => go(1), go,
});
/** What the page focuses by test id; `gone` is not on the page. */
let focused: string[] = [];
let gone = '';
vi.stubGlobal('document', { querySelector: (q: string) => { const id = /data-testid="([^"]+)"/.exec(q)?.[1] ?? ''; return id === gone ? null : { focus: (o?: { preventScroll?: boolean }) => { focused.push(o?.preventScroll ? id : `${id} (scrolls)`); } }; } });
vi.stubGlobal('window', { addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f), scrollTo: () => {} });

const HOME = 0; // the entry before Trends
const TAB = 1; // the Trends tab's own entry
const choice = { resolve: () => ({ personId: 'p-1' }) } as never;
const token = async () => 'token';
let look: 'standard' | 'calm' = 'standard';
let tree: (Node | string)[] = [];
const draw = async () => { for (let i = 0; i < 6; i++) tree = await renderSettled(<TrendsPage look={look} choice={choice} token={token} online />); };
const find = (type: string, l: (Node | string)[] = tree): Node | null => { for (const n of l) { if (typeof n === 'string') continue; if (n.type === type) return n; const f = find(type, n.children); if (f) return f; } return null; };
const shown = () => (find('trend-screen') ? 'trend' : find('test-list') ? 'more' : find('trends-tab') ? 'tab' : 'nothing');
/** Loads the page on history as a reload finds it: standing on the last of `states`. */
async function reload(as: 'standard' | 'calm', ...states: unknown[]) { look = as; entries = [null, null, ...states]; at = entries.length - 1; await draw(); }
const openTrend = async () => { if (find('test-list')) (find('test-list')!.props.onOpenTest as (c: string) => void)('LDL_C'); else (find('trends-tab')!.props.onOpenTest as (c: string) => void)('LDL_C'); await draw(); };
const openMore = async () => { (find('trends-tab')!.props.onMore as () => void)(); await draw(); };
const backInPage = async () => { if (find('trend-screen')) (find('trend-screen')!.props.onBack as () => void)(); else (byTestId(tree, 'trends-back')!.props.onClick as () => void)(); await draw(); };
const backOfBrowser = async () => { history.back(); await draw(); };

beforeEach(() => { resetRender(); listeners.clear(); entries = []; at = 0; focused = []; gone = ''; });

describe('STORY-026 web: after a reload on a step, the Trends tab is shown and history agrees with it', () => {
  for (const [name, as, states] of [
    ['Standard, on a trend', 'standard', [{ fhrTrends: 1 }]],
    ['Calm, on More tests', 'calm', [{ fhrTrends: 1 }]],
    ['Calm, on a trend behind More tests', 'calm', [{ fhrTrends: 1 }, { fhrTrends: 2 }]],
    ['Standard, on a trend with "See on report" open', 'standard', [{ fhrTrends: 1 }, { fhrTrends: 1, fhrSee: true }]],
    ['Standard, on a trend with a value open', 'standard', [{ fhrTrends: 1 }, { fhrTrends: 1, fhrValue: true }]],
  ] as const) {
    it(`STORY-026 ${name}: the browser's Back leaves Trends at the first press`, async () => {
      await reload(as, ...states);
      expect(shown()).toBe('tab');
      expect(at).toBe(TAB);
      await backOfBrowser();
      expect(at).toBe(HOME);
    });
    it(`STORY-026 ${name}: a step opened afterwards is left by one in-page Back`, async () => {
      await reload(as, ...states);
      if (as === 'calm') await openMore(); else await openTrend();
      await backInPage();
      expect(shown()).toBe('tab');
      expect(at).toBe(TAB);
    });
  }
  it('STORY-026 Calm: More tests, then a trend, after a reload: each Back goes one level up', async () => {
    await reload('calm', { fhrTrends: 1 }, { fhrTrends: 2 });
    await openMore(); await openTrend();
    expect(shown()).toBe('trend');
    await backInPage();
    expect(shown()).toBe('more');
    await backOfBrowser();
    expect(shown()).toBe('tab');
    expect(at).toBe(TAB);
  });
  it('STORY-026 Forward to a step that is no longer known does not strand the next Back', async () => {
    await reload('standard');
    await openTrend(); await backInPage();
    history.forward(); await draw();
    expect(shown()).toBe('tab');
    await openTrend(); await backInPage();
    expect(shown()).toBe('tab');
    expect(at).toBe(TAB);
  });
  it('STORY-026 without a reload nothing moves: the steps and their Back are as they were', async () => {
    await reload('calm');
    await openMore(); await openTrend();
    expect([shown(), at]).toEqual(['trend', TAB + 2]);
    await backInPage();
    expect([shown(), at]).toEqual(['more', TAB + 1]);
    await backInPage();
    expect([shown(), at]).toEqual(['tab', TAB]);
  });
});

describe('STORY-026 web: Back puts keyboard focus on what was pressed, without moving the list', () => {
  for (const [name, back] of [['the Back button', backInPage], ["the browser's Back", backOfBrowser]] as const) {
    it(`STORY-026 Standard, ${name}: the pressed row`, async () => {
      await reload('standard'); await openTrend();
      expect(focused).toEqual([]);
      await back();
      expect(focused).toEqual(['trends-row-LDL_C']);
    });
    it(`STORY-026 Calm, ${name}: the pressed row in More tests, then "More tests"`, async () => {
      await reload('calm'); await openMore(); await openTrend();
      await back();
      expect(focused).toEqual(['trends-row-LDL_C']);
      await back();
      expect(focused).toEqual(['trends-row-LDL_C', 'trends-more']);
    });
  }
  it('STORY-026 a preset is returned to', async () => {
    await reload('standard');
    (find('trends-tab')!.props.onOpenPreset as (k: string) => void)('cholesterol'); await draw();
    await backInPage();
    expect(focused).toEqual(['trends-preset-cholesterol']);
  });
  it('STORY-026 a row that is gone leaves the focus on the title', async () => {
    await reload('standard'); await openTrend();
    gone = 'trends-row-LDL_C';
    await backInPage();
    expect(focused).toEqual([]); // the title has taken it as it appeared
  });
});
