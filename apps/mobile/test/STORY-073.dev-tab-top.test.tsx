// STORY-073 (developer test, design section 148): at large text the Calm tabs are rows above the page, so pressing one opens that page at its own top, as the web does.
// Plain Node: the shell is run with plain hook cells, its layouts are given and its scrolls recorded.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mounter } from './helpers/mount.ts';

const m = mounter();
vi.mock('react', async (real) => ({
  ...(await real<Record<string, unknown>>()),
  useState: (v: unknown) => m.hooks.useState(v),
  useRef: (v: unknown) => m.hooks.useRef(v),
  useEffect: (fn: () => unknown, deps?: unknown[]) => m.hooks.useEffect(fn, deps),
}));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable' }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), Banner: 'View' }));
vi.mock('../src/CalmIcons.tsx', () => ({ CalmIcon: 'View' }));
vi.mock('../src/large-text.ts', () => ({ useLargeText: () => true, largeTextFor: () => true }));
const { CalmShell } = await import('../src/CalmShell.tsx');

type Tab = 'home' | 'reports' | 'trends';
type El = { type: unknown; props: Record<string, any> };
const find = (n: unknown, p: (e: El) => boolean): El | null => {
  if (Array.isArray(n)) { for (const x of n) { const hit = find(x, p); if (hit) return hit; } return null; }
  if (n === null || typeof n !== 'object') return null;
  const el = n as El;
  return p(el) ? el : find(el.props?.children, p);
};
const scrolls: number[] = [];
const scroller = { scrollTo: (o: { y: number }) => { scrolls.push(o.y); } };
let tree: unknown;
/** Draws the shell on `tab` and hands the scroll area its handle, as React does. */
async function draw(tab: Tab) {
  tree = await m.settle(CalmShell, { tab, onTab: () => {}, onSettings: () => {}, children: 'page' });
  (find(tree, (e) => e.type === 'ScrollView') as unknown as { ref?: unknown; props: Record<string, any> }).props['ref']?.(scroller);
}
const area = () => find(tree, (e) => e.type === 'ScrollView')!.props;
const press = (tab: Tab) => find(tree, (e) => e.props?.testID === `calm-tab-${tab}`)!.props.onPress();
const START = 388; const VIEW = 600;
async function open(tab: Tab) {
  await draw(tab);
  find(tree, (e) => e.props?.testID === 'calm-above-page')!.props.onLayout({ nativeEvent: { layout: { y: 0, height: START } } });
  area().onLayout({ nativeEvent: { layout: { y: 0, height: VIEW } } });
  await draw(tab);
}

beforeEach(() => { m.reset(); scrolls.length = 0; });

describe('STORY-073 AC3 pressing a Calm tab at large text', () => {
  it('STORY-073 AC3 the page just opened is at its own top, under the tab rows', async () => {
    await open('home');
    expect(scrolls).toEqual([]);
    press('trends');
    await draw('trends');
    expect(scrolls).toEqual([START]);
  });
  it('STORY-073 AC3 there is always a screen of room under that top, so a short or still loading page can go there', async () => {
    await open('home');
    expect(area().contentContainerStyle.minHeight).toBe(START + VIEW);
  });
  it('STORY-073 AC3 a tab the person did not press (Back, a page that leaves) keeps the place', async () => {
    await open('trends');
    await draw('home');
    expect(scrolls).toEqual([]);
  });
  it('STORY-073 AC3 pressing the tab already shown moves nothing, then or at the next change', async () => {
    await open('home');
    press('home');
    await draw('home');
    await draw('reports');
    expect(scrolls).toEqual([]);
  });
});
