// S5-0b (mobile): Home is a fixed list of five slots, each in its own file, each drawing NOTHING until the PR that owns it (docs/stories/SLICE5_6_PLAN.md, "Home"). Covers the "no visible change" promise
// of the seam (the Home smoke of STORY-093 stays as it is) and the region order of docs/design/NAVIGATION.md: Show Doctor, the emergency card, "Values to check", the values summary, the add-a-report button (STORY-120, OD-046).
// Files: apps/mobile/src/home/{ShowDoctorSlot,SummarySlot,ValuesToCheckSlot,EmergencySlot,AddReportFab}.tsx, each exporting a component of its file name that takes only optional props.
// HomeScreen keeps its props ({ onSignOut?, onOpenSettings? }). Contract: docs/testing/s5/S5-0b.md.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);

const SLOTS = [
  ['ShowDoctorSlot', 'show-doctor'], ['EmergencySlot', 'emergency'], ['ValuesToCheckSlot', 'values-to-check'], ['SummarySlot', 'summary'], ['AddReportFab', 'add-report'],
] as const;
/** "Add" is in the bottom bar of Standard (STORY-132 AC10). */
const ON_HOME = SLOTS.filter(([name]) => name !== 'AddReportFab');
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
afterEach(() => { vi.resetModules(); vi.doUnmock('../src/home/ShowDoctorSlot.tsx'); vi.doUnmock('../src/home/SummarySlot.tsx'); vi.doUnmock('../src/home/ValuesToCheckSlot.tsx'); vi.doUnmock('../src/home/EmergencySlot.tsx'); vi.doUnmock('../src/home/AddReportFab.tsx'); });

describe('S5-0b each slot draws nothing until its own PR', () => {
  it.each(SLOTS)('S5-0b %s renders an empty string, with no props', async (name) => {
    const mod = (await import(`../src/home/${name}.tsx`)) as Record<string, (p: Record<string, unknown>) => React.ReactNode>;
    expect(typeof mod[name]).toBe('function');
    expect(renderToString(<>{mod[name]!({})}</>)).toBe('');
  });
});

describe('STORY-093 Home: the title and the page count, no Settings and no "Sign out" (STORY-120 AC2)', () => {
  it('STORY-093 STORY-120 AC2 Home draws no "Settings" and no "Sign out", even when handed their handlers', async () => {
    const { HomeScreen } = await import('../src/HomeScreen.tsx');
    const Home = HomeScreen as unknown as (p: Record<string, unknown>) => React.ReactNode;
    const html = render(<Home onSignOut={noop} onOpenSettings={noop} />);
    const ids = [...html.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]).sort();
    expect(ids).toEqual(['home-pages', 'home-results', 'home-title']);
  });
  it('STORY-093 Home without handlers still draws the title and the page count, and no button', async () => {
    const { HomeScreen } = await import('../src/HomeScreen.tsx');
    const html = render(<HomeScreen />);
    expect(html).toContain('data-testid="home-title"');
    expect(html).not.toMatch(/<button/);
  });
});

describe('S5-0b the slots sit in the order of NAVIGATION.md, after the heading', () => {
  it('S5-0b a slot that draws something is shown in its place: Show Doctor, emergency card, Values to check, summary', async () => {
    for (const [name, id] of SLOTS) vi.doMock(`../src/home/${name}.tsx`, () => ({ [name]: () => <span data-slot={id} /> }));
    const { HomeScreen } = await import('../src/HomeScreen.tsx');
    const html = render(<HomeScreen onSignOut={noop} onOpenSettings={noop} />);
    const at = (id: string) => html.indexOf(`data-slot="${id}"`);
    for (const [, id] of ON_HOME) expect(at(id), id).toBeGreaterThan(-1);
    const order = ON_HOME.map(([, id]) => at(id));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html.indexOf('data-testid="home-title"')).toBeLessThan(order[0]!);
  });
  it('S5-0b every slot appears exactly once', async () => {
    for (const [name, id] of SLOTS) vi.doMock(`../src/home/${name}.tsx`, () => ({ [name]: () => <span data-slot={id} /> }));
    const { HomeScreen } = await import('../src/HomeScreen.tsx');
    const html = render(<HomeScreen />);
    for (const [, id] of ON_HOME) expect(html.split(`data-slot="${id}"`).length - 1, id).toBe(1);
  });
});
