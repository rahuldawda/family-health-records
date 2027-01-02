// STORY-133, web (developer test): a page whose data did not load says so, with "Try again". It never says that nothing is saved, because only the server's answer can say that. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/Heading.tsx', () => ({ PageTitle: (p: { testId: string }) => <h1 data-testid={p.testId} /> }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'footer' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'div', PersonLoadState: 'div' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: 'div' }));
vi.mock('../src/summary/SummaryProvider.tsx', () => ({ useSummary: () => null }));
vi.mock('../src/trends/useSize.ts', () => ({ useWidth: () => [{ current: null }, 360, 360] }));
vi.mock('../src/trends/TrendScreen.tsx', () => ({ TrendScreen: 'trend-screen' }));
vi.mock('../src/trends/TrendsTab.tsx', () => ({ TrendsTab: 'trends-tab', TestList: 'test-list' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => new Set<string>() } }));
let counted: { ok: boolean; reports?: number; waiting?: number } = { ok: false };
vi.mock('../src/chart-api.ts', () => ({ chartApi: { chartValues: async () => ({ ok: true, rows: [] }) }, documentApi: { waitingCount: async () => counted, documentInfo: async () => ({ ok: true, docs: [] }) } }));
vi.stubGlobal('history', { state: null, pushState: () => {}, replaceState: () => {}, back: () => {} });
vi.stubGlobal('document', { querySelector: () => null });
vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {}, scrollTo: () => {} });

const { CalmTab } = await import('../src/CalmTab.tsx');
const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');

const choice = { resolve: () => ({ personId: 'p-1' }) } as never;
const token = async () => 'token';
const has = (type: string, l: (Node | string)[]): boolean => l.some((n) => typeof n !== 'string' && (n.type === type || has(type, n.children)));

beforeEach(() => { resetRender(); });

describe('STORY-133 web: what did not load is never called empty', () => {
  for (const tab of ['home', 'reports', 'trends'] as const) {
    it(`STORY-133 Calm ${tab}, the family not loaded for want of a connection: it says that it needs one, and "Try again" tries again`, async () => {
      const onRetry = vi.fn();
      const tree = await renderSettled(<CalmTab tab={tab} status="offline" role="owner" onRetry={onRetry} />);
      expect(textOf([byTestId(tree, 'calm-offline')!])).toContain('family.needsConnection');
      expect(JSON.stringify(tree)).not.toMatch(/nothingSaved|noResults|noReports/);
      (byTestId(tree, 'calm-retry')!.props.onClick as () => void)();
      expect(onRetry).toHaveBeenCalledTimes(1);
    });
  }

  for (const look of ['standard', 'calm'] as const) for (const online of [true, false]) {
    it(`STORY-133 Trends (${look}, ${online ? 'with' : 'without'} a connection): no values, and the count of the reports did not load`, async () => {
      counted = { ok: false };
      let tree: (Node | string)[] = [];
      for (let i = 0; i < 6; i++) tree = await renderSettled(<TrendsPage look={look} choice={choice} token={token} online={online} />);
      expect(byTestId(tree, online ? 'trends-error' : 'trends-offline')).toBeTruthy();
      expect(byTestId(tree, 'trends-retry')).toBeTruthy();
      expect(has('trends-tab', tree)).toBe(false);
    });
  }

  it('STORY-133 Trends: when the server did answer with no reports, the tab says so as before', async () => {
    counted = { ok: true, reports: 0, waiting: 0 };
    let tree: (Node | string)[] = [];
    for (let i = 0; i < 6; i++) tree = await renderSettled(<TrendsPage look="standard" choice={choice} token={token} online />);
    expect(has('trends-tab', tree)).toBe(true);
    expect(byTestId(tree, 'trends-retry')).toBeFalsy();
  });
});
