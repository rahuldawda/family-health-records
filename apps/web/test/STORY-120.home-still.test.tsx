// STORY-120 AC3 to AC8 (web): nothing on Home moves when an awaited answer is held back and then arrives. The results are drawn together, once; the emergency card waits for nothing.
// The summary slot and the "Values to check" card are the real ones. What counts is what the person can see and press: parts under a hidden element are left out. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SummaryView } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => {
  const target = new EventTarget();
  Object.assign(globalThis, { window: target, document: { title: '' } });
  return { target, people: 'ready', summary: null as unknown, counts: (() => new Promise(() => {})) as () => Promise<unknown> };
});
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/home/title-focus.ts', () => ({ takeHomeTitleFocus: () => false }));
vi.mock('../src/home/ShowDoctorSlot.tsx', () => ({ ShowDoctorSlot: () => null }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: () => <div data-testid="emergency" /> }));
vi.mock('../src/summary/SummaryRegion.tsx', () => ({ SummaryRegion: (p: { view: SummaryView }) => <div data-testid="summary">{p.view.kind}</div> }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: () => world.counts() } }));
vi.mock('../src/review/access.ts', () => ({ useReviewAccess: () => 'owner', mayAnswer: () => true, openValuesToCheck: () => {}, cachedCounts: () => undefined, cacheCounts: () => {} }));
vi.mock('../src/home/AddReportFab.tsx', () => ({ AddReportFab: () => null }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: () => null, PersonLoadState: () => null }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: world.people }) }));
vi.mock('../src/summary/SummaryProvider.tsx', () => ({ useSummary: () => world.summary }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));
vi.mock('../src/Heading.tsx', () => ({ PageTitle: () => null }));
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { CalmTab } = await import('../src/CalmTab.tsx');
const { ValuesToCheckSlot } = await import('../src/home/ValuesToCheckSlot.tsx');

const view = (kind: string) => ({ personId: 'A', view: { kind }, online: true, waiting: { by: null, canConfirm: false }, retry: () => {}, refresh: () => {} });
const token = async () => 'token';
const counted = async () => ({ ok: true, waiting: 2, checked: 1 });
const press = (type: string) => world.target.dispatchEvent(new Event(type));
const later = () => new Promise((r) => setTimeout(r, 5));
/** The test ids a person can see: nothing under a hidden element. */
const seen = (nodes: (Node | string)[]): string[] => nodes.flatMap((n) => (typeof n === 'string' || n.props.hidden === true ? [] : [...(n.props['data-testid'] ? [String(n.props['data-testid'])] : []), ...seen(n.children)]));
const RESULTS = ['review-card', 'summary', 'drop'];
const found = (visible: string[]) => RESULTS.filter((id) => visible.includes(id));
type Held = 'people' | 'summary' | 'count' | 'add';

/** Home in `look` with `held` not answered yet; `answer()` lets it arrive. */
function home(look: 'standard' | 'calm', held: Held | null, o: { online?: boolean; counts?: () => Promise<unknown> } = {}) {
  const online = o.online ?? true;
  const choice = { resolve: () => ({ personId: world.people === 'ready' ? 'A' : null }) } as never;
  let added = held !== 'add';
  world.people = held === 'people' ? 'loading' : 'ready';
  world.summary = view(held === 'summary' ? 'loading' : 'empty');
  let release = () => {};
  const late = new Promise((r) => { release = () => r({ ok: true, waiting: 2, checked: 1 }); });
  world.counts = o.counts ?? (held === 'count' ? () => late : counted);
  const draw = () => renderSettled(look === 'standard'
    ? <HomeScreen choice={choice} token={token} online={online} uploadAnswered={added} upload={<div data-testid="drop" />} />
    : <CalmTab tab="home" status="empty" role="owner" choice={choice} addAnswered={added} review={(onCounts) => <ValuesToCheckSlot look="calm" choice={choice} token={token} online={online} onAnswered={onCounts} />} addReport={<div data-testid="drop" />} />);
  const answer = () => { world.people = 'ready'; world.summary = view('empty'); added = true; release(); };
  const state = async () => {
    const tree = await draw();
    const visible = seen(tree);
    return { loading: visible.includes('home-results-loading'), emergency: visible.includes('emergency'), results: found(visible), summary: byTestId(tree, 'summary') ? textOf([byTestId(tree, 'summary')!]) : null, visible };
  };
  return { state, answer };
}
beforeEach(async () => { press('pointercancel'); await later(); resetRender(); });

describe.each(['standard', 'calm'] as const)('STORY-120 Home holds still (web, %s)', (look) => {
  it.each(['people', 'summary', 'count', 'add'] as const)('STORY-120 AC3 AC4 AC6 while %s has not answered: the emergency card, one "Loading results" line, no result and no drop area; then all together', async (held) => {
    const h = home(look, held);
    expect(await h.state()).toMatchObject({ loading: true, emergency: true, results: [] });
    h.answer();
    expect(await h.state()).toMatchObject({ loading: false, emergency: true, results: RESULTS });
  });
  it('STORY-120 AC7 a summary that failed does not hold the others back', async () => {
    const h = home(look, null);
    world.summary = view('error');
    expect(await h.state()).toMatchObject({ loading: false, results: RESULTS });
  });
  it.each<[string, () => Promise<unknown>]>([['answers with a failure', async () => ({ ok: false, code: 'failed' })], ['cannot be made', async () => { throw new TypeError('no network'); }]])('STORY-120 AC7 a count that %s is shown in its place and holds nothing back', async (_, counts) => {
    const s = await home(look, null, { counts }).state();
    expect(s).toMatchObject({ loading: false, results: RESULTS });
    expect(s.visible).toContain('review-card-error');
  });
  it('STORY-120 AC7 offline, where no count is read, Home does not stay on "Loading results"', async () => {
    const s = await home(look, null, { online: false, counts: () => new Promise(() => {}) }).state();
    expect(s).toMatchObject({ loading: false, results: ['summary', 'drop'] });
  });
  it('STORY-120 AC8 a new answer that arrives during a press is drawn only after the release', async () => {
    const h = home(look, null);
    expect((await h.state()).summary).toBe('empty');
    press('pointerdown');
    world.summary = view('not_shown');
    expect((await h.state()).summary).toBe('empty');
    press('pointerup'); await later();
    expect((await h.state()).summary).toBe('not_shown');
  });
  it('STORY-120 AC6 once drawn, a later reload does not take the results off again', async () => {
    const h = home(look, null);
    await h.state();
    world.summary = view('loading');
    expect(await h.state()).toMatchObject({ loading: false, results: RESULTS });
  });
});
