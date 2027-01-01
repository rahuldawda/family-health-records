// STORY-114 AC1, Android: a viewer sees no "Correct", neither while the role is still being read nor once it is known. The real Trends page, trend screen, chart, list and point details run together. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartRow } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ role: 'viewer', family: (): Promise<unknown> => new Promise(() => {}) }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', TextInput: 'TextInput', Modal: 'Modal', BackHandler: { addEventListener: () => ({ remove: () => {} }) }, AccessibilityInfo: {}, findNodeHandle: () => null, useWindowDimensions: () => ({ width: 360, height: 640, scale: 2, fontScale: 1 }) }));
vi.mock('react-native-svg', () => ({ default: 'Svg', Svg: 'Svg', Path: 'Path', Rect: 'Rect', G: 'G', Text: 'SvgText', Circle: 'Circle' }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => new Proxy({ calm: false }, { get: (o, k) => (k in o ? o[k as 'calm'] : {}) }), BackButton: 'Pressable', Banner: 'View', Body: 'Text', Button: 'Pressable', Group: 'View', Heading: 'Text', Title: 'Text', RadioRow: 'Pressable' }));
vi.mock('../src/CalmShell.tsx', async () => ({ InShellScroll: (await import('react')).createContext(false), ShellScrollRef: (await import('react')).createContext(null) }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'View', PersonLoadState: 'View' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
vi.mock('../src/corrections/CorrectionSheet.tsx', () => ({ CorrectionSheet: 'View' }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: 'View' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => new Set<string>() } }));
vi.mock('../src/trends/TrendsTab.tsx', () => ({ TrendsTab: 'TrendsTab', TestList: 'View' }));
const row: ChartRow = { id: 'v-1', profile_id: 'p-1', document_id: 'd-1', page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false };
vi.mock('../src/trends/chart-api.ts', () => ({ chartApi: { chartValues: async () => ({ ok: true, rows: [row] }) }, documentApi: { waitingCount: async () => ({ ok: true, reports: 1, waiting: 0 }), documentInfo: async () => ({ ok: true, docs: [] }) } }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: world.role, people: [{ id: 'p-1', isYou: true }] }) }));

const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');
const { clearReviewAccess } = await import('../src/review/access.ts');

const choice = { resolve: () => ({ personId: 'p-1' }) } as never;
const family = { loadFamilyRows: () => world.family() } as never;
const token = async () => 'token';
const page = () => <TrendsPage look="standard" choice={choice} family={family} token={token} online />;
let tree: (Node | string)[] = [];
const draw = async () => { tree = await renderSettled(page()); };
const every = (l: (Node | string)[] = tree): Node[] => l.flatMap((n) => (typeof n === 'string' ? [] : [n, ...every(n.children)]));
const ids = () => every().map((n) => String(n.props.testID ?? ''));
const press = async (id: string) => { (byTestId(tree, id)!.props.onPress as () => void)(); await draw(); };
/** Opens the LDL trend, then the point's details, then the list: every place that could hold "Correct". */
async function everyEntry(): Promise<string[]> {
  await draw();
  (every().find((n) => n.type === 'TrendsTab')!.props.onOpenTest as (c: string) => void)('LDL_C');
  await draw();
  const page = ids(); // the newest result, its point in the chart and the list under it are on one page (STORY-132)
  await press('trend-point-v-1');
  return [...page, ...ids()];
}
const correct = (list: string[]) => list.filter((x) => /^trend-(row-)?change-/.test(x));
const answered = () => { world.family = async () => ({ ok: true }); };

beforeEach(() => { resetRender(); clearReviewAccess(); world.role = 'viewer'; world.family = () => new Promise(() => {}); });

describe('STORY-114 AC1 who sees "Correct" on Android', () => {
  it('STORY-114 AC1 while the role is still being read there is none', async () => {
    const seen = await everyEntry();
    expect(seen).toContain('trend-latest');
    expect(correct(seen)).toEqual([]);
  });
  it('STORY-114 AC1 a viewer, once the role is known, has none', async () => {
    answered();
    const seen = await everyEntry();
    expect(seen).toContain('trend-latest');
    expect(correct(seen)).toEqual([]);
  });
  it('STORY-114 AC1 the owner has it, so the two tests above look in the right places', async () => {
    answered(); world.role = 'owner';
    expect(new Set(correct(await everyEntry()))).toEqual(new Set(['trend-change-v-1']));
  });
});
