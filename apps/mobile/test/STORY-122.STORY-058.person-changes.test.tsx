// STORY-122 AC13 (STORY-058, STORY-014, STORY-026), Android: when the person changes while a page is open, nothing read for the earlier person is drawn under the new name, not even for one drawing. Made-up people and values.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ person: 'p-a', drawn: [] as { name: string | null; of: string[] }[] }));
const PEOPLE = vi.hoisted(() => [{ id: 'p-a', name: 'Anil', isYou: true }, { id: 'p-b', name: 'Bina' }]);
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', StyleSheet: { create: <T,>(s: T) => s }, BackHandler: { addEventListener: () => ({ remove: () => {} }) }, AccessibilityInfo: {}, findNodeHandle: () => 1, useWindowDimensions: () => ({ width: 360, height: 640, scale: 2, fontScale: 1 }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('react-native-svg', () => ({ default: 'i', Svg: 'i', Path: 'i', Rect: 'i', G: 'i', Text: 'i', Circle: 'i' }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ title: {}, heading: {}, body: {}, label: {} }), BackButton: 'i', Banner: 'i', Body: 'i', Button: 'i', NavRow: 'i', Group: 'i', Heading: 'i', Title: 'i' }));
vi.mock('../src/summary/trend-entry.ts', () => ({ peekTrendEntry: () => null, clearTrendEntry: () => {} }));
vi.mock('../src/review/useReview.ts', async () => {
  const React = await import('react');
  const { createReview } = await import('@fhr/core');
  const { reviewApi } = await import('../src/review/api.ts');
  return {
    useReviewStore: (token: () => Promise<string | null>) => React.useMemo(() => createReview({ api: reviewApi, token, durationMs: () => 15000, startTimer: () => 0, clearTimer: () => {} }), [token]),
    useReviewState: (s: ReturnType<typeof createReview>) => React.useSyncExternalStore(s.subscribe, s.state),
  };
});
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'i' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'i', PersonLoadState: 'i' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: PEOPLE }) }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: 'see-on-report' }));
vi.mock('../src/trends/TrendScreen.tsx', () => ({ TrendScreen: 'trend-screen' }));
vi.mock('../src/trends/TrendsTab.tsx', () => ({ TrendsTab: 'trends-tab', TestList: 'i' }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { correctedIds: async () => new Set<string>() } }));
const reviewValue = vi.hoisted(() => (who: string) => ({ id: `v-${who}`, documentId: `d-${who}`, profileId: who, pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'x', markerCode: 'LDL_C', valueOriginal: '1', unitOriginal: 'mg/dL', valueNormalised: 1, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending' }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { load: async (_t: string, who: string) => ({ ok: true, values: [reviewValue(who)], docs: [{ id: `d-${who}`, status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }] }) } }));
vi.mock('../src/review/access.ts', () => ({ useReviewAccess: () => 'owner', mayAnswer: () => true, openValuesToCheck: () => {}, reviewTarget: () => ({ personId: null, documentId: null }) }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }) }));
vi.mock('../src/review/ReportChecked.tsx', () => ({ ReportChecked: 'i' }));
vi.mock('../src/review/UnreadableRow.tsx', () => ({ UnreadableRow: 'i' }));
vi.mock('../src/review/CheckValue.tsx', () => ({ CheckValue: (p: { personName: string | null; value: { profileId: string } }) => { world.drawn.push({ name: p.personName, of: [p.value.profileId] }); return null; } }));
vi.mock('../src/review/ValuesToCheck.tsx', () => ({ ValuesToCheck: (p: { personName: string | null; state: { visit: { profileId: string }[] }; store: { start: () => void } }) => { world.drawn.push({ name: p.personName, of: p.state.visit.map((v) => v.profileId) }); return <Start onStart={() => p.store.start()} />; } }));
const Start = 'start' as unknown as (p: { onStart: () => void }) => null;
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'acct-1' }));
vi.mock('../src/trends/chart-api.ts', () => ({
  chartApi: { chartValues: async (_t: string, who: string) => ({ ok: true, rows: [{ id: `v-${who}`, profile_id: who, document_id: `d-${who}`, page_no: 1, marker_code: 'LDL_C', value_normalised: 142, unit_normalised: 'mg/dL', value_original: '142', unit_original: 'mg/dL', ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: 'H', taken_on: '2026-06-14', verification_status: 'confirmed', source_deleted: false }] }) },
  documentApi: { waitingCount: async () => ({ ok: true, reports: 1, waiting: 0 }), documentInfo: async () => ({ ok: true, docs: [] }) },
}));

const noop = () => {};
const { ReviewHost } = await import('../src/review/ReviewHost.tsx');
const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');
const choice = { resolve: () => ({ personId: world.person }) } as never;
const token = async () => 'token';
const find = (type: string, l: (Node | string)[]): Node | null => { for (const n of l) { if (typeof n === 'string') continue; if (n.type === type) return n; const f = find(type, n.children); if (f) return f; } return null; };
beforeEach(() => { resetRender(); world.person = 'p-a'; world.drawn = []; });

describe('STORY-122 AC13 the person changes while the page is open', () => {
  const review = () => renderSettled(<ReviewHost onScreen={noop} choice={choice} token={token} online family={{} as never} footer={null} onSeeTrends={noop} onClose={noop} />);
  const nameOf: Record<string, string> = { 'p-a': 'Anil', 'p-b': 'Bina' };
  const mixed = () => world.drawn.filter((d) => d.of.some((who) => nameOf[who] !== d.name));
  it.each(['the list', 'one value'])('STORY-122 AC13 "Values to check", on %s: no drawing has the new name and a value of the earlier person', async (on) => {
    const tree = await review();
    if (on === 'one value') { (find('start', tree)!.props.onStart as () => void)(); await review(); }
    expect(world.drawn.at(-1)).toEqual({ name: 'Anil', of: ['p-a'] });
    world.person = 'p-b';
    await review();
    expect(mixed()).toEqual([]);
    expect(world.drawn.at(-1)).toEqual({ name: 'Bina', of: ['p-b'] });
  });
  it('STORY-122 AC13 a report opened with "See on report" closes: it is the earlier person\'s paper', async () => {
    const trends = () => renderSettled(<TrendsPage look="standard" choice={choice} token={token} online family={{} as never} />);
    (find('trends-tab', await trends())!.props.onOpenTest as (c: string) => void)('LDL_C');
    (find('trend-screen', await trends())!.props.onSee as (p: object) => void)({ id: 'v-p-a', documentId: 'd-p-a', pageNo: 1 });
    expect(find('see-on-report', await trends())!.props.documentId).toBe('d-p-a');
    world.person = 'p-b';
    const tree = await trends();
    expect(find('trend-screen', tree)!.props.personId).toBe('p-b');
    expect(find('see-on-report', tree)).toBeNull();
  });
  it('STORY-132 STORY-058 the person can be changed on the page of a test too, in Standard', async () => {
    const trends = (look: 'standard' | 'calm') => renderSettled(<TrendsPage look={look} choice={choice} token={token} online family={{} as never} />);
    (find('trends-tab', await trends('standard'))!.props.onOpenTest as (c: string) => void)('LDL_C');
    const whose = find('trend-screen', await trends('standard'))!.props.whose as { props: object };
    expect(whose.props).toMatchObject({ choice, tab: 'trends', part: 'button' });
    resetRender();
    (find('trends-tab', await trends('calm'))!.props.onOpenTest as (c: string) => void)('LDL_C');
    expect(find('trend-screen', await trends('calm'))!.props.whose, 'Calm has it in its top bar').toBeUndefined();
  });
});
