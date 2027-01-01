// STORY-073, STORY-114 (design review): in Calm the tabs move when the phone's text size passes a limit while the app is open. An open chart, and a correction being typed over it, must stay: the page has to be the same element in
// the same place at every text size. The real CalmShell, TrendsPage and CalmTab; the trend screen stands in with a typed value of its own. Plain Node, no device; made-up values.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const phone = vi.hoisted(() => ({ fontScale: 1, scrolled: [] as string[] }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', TextInput: 'TextInput', Modal: 'Modal', StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 }, useColorScheme: () => 'light',
  BackHandler: { addEventListener: () => ({ remove: () => {} }) }, AccessibilityInfo: { setAccessibilityFocus: () => {} }, findNodeHandle: () => null,
  useWindowDimensions: () => ({ width: 360, height: 640, scale: 2, fontScale: phone.fontScale }),
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: true, title: {}, heading: {}, body: {}, label: {} }), Banner: 'View', Body: 'Text', Button: 'Pressable', NavRow: 'Pressable', Group: 'View', Heading: 'Text', Title: 'Text', BackButton: 'Pressable' }));
vi.mock('../src/CalmIcons.tsx', () => ({ CalmIcon: 'View' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'View', PersonLoadState: 'View' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/review/access.ts', () => ({ useReviewAccess: () => 'owner', mayAnswer: () => true }));
vi.mock('../src/trends/chart-api.ts', () => ({ chartApi: {}, documentApi: { waitingCount: async () => ({ ok: true, reports: 1, waiting: 0 }) } }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: 'View' }));
vi.mock('../src/summary/trend-entry.ts', () => ({ peekTrendEntry: () => ({ code: 'LDL_C' }), clearTrendEntry: () => {} }));
vi.mock('../src/corrections/useCorrected.ts', () => ({ useCorrectedIds: () => ({ ids: new Set(), load: () => {} }) }));
vi.mock('@fhr/core', async (load) => {
  const state = { status: 'ready', personId: 'p-1', series: [{ markerCode: 'LDL_C' }], rows: [] };
  return { ...(await load<typeof import('@fhr/core')>()), createTrends: () => ({ load: async () => {}, clear: () => {}, refresh: async () => {}, subscribe: () => () => {}, state: () => state }) };
});
vi.mock('../src/trends/TrendScreen.tsx', async () => {
  const { hooks } = await import('./helpers/mini-render.ts');
  return { TrendScreen: () => { const [typed, setTyped] = hooks.useState('') as [string, (s: string) => void]; return <TextInput testID="typed" value={typed} onChangeText={setTyped} />; } };
});
const TextInput = 'TextInput' as unknown as (p: { testID: string; value: string; onChangeText: (s: string) => void }) => ReactNode;
const { CalmShell } = await import('../src/CalmShell.tsx');
const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');
const { useTopWhenStopped } = await import('../src/top-on-change.ts');

const choice = { resolve: () => ({ personId: 'p-1' }) } as never;
const app = <CalmShell tab="trends" onTab={() => {}} onSettings={() => {}}><TrendsPage look="calm" choice={choice} token={async () => 'token'} online /></CalmShell>;
let tree: (Node | string)[] = [];
const draw = async (fontScale: number) => { phone.fontScale = fontScale; tree = await renderSettled(app); };
const el = (id: string) => byTestId(tree, id)!;

beforeEach(() => { resetRender(); phone.scrolled = []; });

describe('STORY-073 Calm: the text size changes while a page is open', () => {
  it('STORY-073 STORY-114 the open chart and what is typed over it stay, to 200% text and back', async () => {
    await draw(1);
    (el('typed').props.onChangeText as (s: string) => void)('124');
    for (const scale of [2, 1, 2]) {
      await draw(scale);
      expect(el('typed').props.value, `at ${scale}`).toBe('124');
    }
  });
  it('STORY-073 one of the two scroll areas scrolls: the shell at large text, the page at normal text', async () => {
    const scrolling = () => ['calm-page-area', 'trends-scroll'].filter((id) => el(id).props.scrollEnabled !== false);
    await draw(1);
    expect(scrolling()).toEqual(['trends-scroll']);
    expect(el('calm-page-area').props.contentContainerStyle).toEqual({ height: '100%' }); // no higher than the window, so the page inside can scroll
    await draw(2);
    expect(scrolling()).toEqual(['calm-page-area']);
    expect(el('trends-scroll').props.style).toEqual({ flexShrink: 0 }); // as high as what it holds
  });
  it('STORY-073 the area that stops scrolling is put at its top, so nothing is out of reach; the one that starts is left alone', async () => {
    const area = { current: { scrollTo: (o: { y: number }) => { phone.scrolled.push(`y ${o.y}`); } } } as never;
    const Probe = ({ scrolls }: { scrolls: boolean }) => { useTopWhenStopped(area, scrolls); return null; };
    await renderSettled(<Probe scrolls />);
    expect(phone.scrolled).toEqual([]);
    await renderSettled(<Probe scrolls={false} />);
    expect(phone.scrolled).toEqual(['y 0']);
    await renderSettled(<Probe scrolls />);
    expect(phone.scrolled).toEqual(['y 0']);
  });
});
