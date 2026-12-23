// STORY-120 AC3 to AC8 (web): nothing on Home moves when an awaited answer is held back and then arrives. The results are drawn together, once; the emergency card waits for nothing. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender } from './helpers/mini-render.ts';

const world = vi.hoisted(() => {
  (globalThis as { document?: unknown }).document = { title: '' };
  return { people: 'ready', summary: null as unknown, counted: null as ((id: string) => void) | null };
});
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/home/title-focus.ts', () => ({ takeHomeTitleFocus: () => false }));
vi.mock('../src/home/ShowDoctorSlot.tsx', () => ({ ShowDoctorSlot: () => null }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: () => <div data-testid="emergency" /> }));
vi.mock('../src/home/SummarySlot.tsx', () => ({ SummarySlot: () => null }));
vi.mock('../src/home/ValuesToCheckSlot.tsx', () => ({ ValuesToCheckSlot: (p: { onAnswered?: (id: string) => void }) => { world.counted = p.onAnswered ?? null; return null; } }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: () => null }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: () => null, PersonLoadState: () => null }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: world.people }) }));
vi.mock('../src/summary/SummaryProvider.tsx', () => ({ useSummary: () => world.summary }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));
vi.mock('../src/Heading.tsx', () => ({ PageTitle: () => null }));
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');

const view = (kind: string, personId = 'A') => ({ personId, view: { kind } });
const token = async () => 'token';
type Held = 'people' | 'summary' | 'count' | 'add';

/** Home in `look` with `held` not answered yet; `answer()` lets it arrive. */
function home(look: 'standard' | 'calm', held: Held | null) {
  const choice = { resolve: () => ({ personId: world.people === 'ready' ? 'A' : null }) } as never;
  let added = held !== 'add';
  world.people = held === 'people' ? 'loading' : 'ready';
  world.summary = view(held === 'summary' ? 'loading' : 'empty');
  let count = held !== 'count';
  const draw = async () => {
    const el = look === 'standard'
      ? <HomeScreen choice={choice} token={token} uploadAnswered={added} upload={<div data-testid="drop" />} />
      : <CalmTab tab="home" status="empty" role="owner" choice={choice} addAnswered={added} review={(onCounts) => { world.counted = onCounts; return null; }} addReport={<div data-testid="drop" />} />;
    await renderSettled(el);
    if (count) world.counted?.('A');
    return renderSettled(el);
  };
  const answer = () => { world.people = 'ready'; world.summary = view('empty'); added = true; count = true; };
  const state = async () => {
    const tree = await draw();
    const results = findClass(tree, 'home-results');
    return { loading: byTestId(tree, 'home-results-loading') !== null, shown: results !== null && results.props.hidden !== true, emergency: byTestId(tree, 'emergency') !== null, drop: byTestId(tree, 'drop') };
  };
  return { state, answer };
}
function findClass(nodes: Awaited<ReturnType<typeof renderSettled>>, name: string): { props: Record<string, unknown> } | null {
  for (const n of nodes) { if (typeof n === 'string') continue; if (n.props.className === name) return n; const f = findClass(n.children, name); if (f) return f; }
  return null;
}
beforeEach(() => { resetRender(); world.counted = null; });

describe.each(['standard', 'calm'] as const)('STORY-120 Home holds still (web, %s)', (look) => {
  it.each(['people', 'summary', 'count', 'add'] as const)('STORY-120 AC3 AC4 AC6 while %s has not answered: the emergency card, one "Loading results" line, nothing else; then all together', async (held) => {
    const h = home(look, held);
    expect(await h.state()).toMatchObject({ loading: true, shown: false, emergency: true });
    h.answer();
    expect(await h.state()).toMatchObject({ loading: false, shown: true, emergency: true });
  });
  it('STORY-120 AC7 a part that failed does not hold the others back', async () => {
    const h = home(look, null);
    world.summary = view('error');
    expect(await h.state()).toMatchObject({ loading: false, shown: true });
  });
  it('STORY-120 AC6 once drawn, a later reload does not take the results off again', async () => {
    const h = home(look, null);
    await h.state();
    world.summary = view('loading');
    expect(await h.state()).toMatchObject({ loading: false, shown: true });
  });
});
