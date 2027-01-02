// STORY-134, Android: the host of the page that checks a report and "Add a missing value", with their state. The real core store and forms run against a fake server; React's hooks are those of helpers/mini-render.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewReading, ReviewValue, RowAnswer } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, unmount, type Node } from './helpers/mini-render.ts';

const h = vi.hoisted(() => ({ values: [] as unknown[], reads: 0, sent: [] as unknown[][], added: [] as { at: { valueId: string }; reading: unknown }[], answers: [] as unknown[], addAnswers: [] as unknown[], may: true, mayChange: true, trash: null as null | number, online: true, logs: [] as unknown[], ids: 0, fontScale: 1 }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks, memo: (c: unknown) => c }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'count' in o ? `${k} ${String(o.count)}` : k) }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', Modal: 'Modal', ScrollView: 'ScrollView', Pressable: 'Pressable', Image: 'Image', AccessibilityInfo: { setAccessibilityFocus: () => {} }, findNodeHandle: () => null, useWindowDimensions: () => ({ width: 360, height: 640, fontScale: h.fontScale }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/text.tsx', () => ({ Text: 'Text', TextInput: 'TextInput' }));
vi.mock('../src/look.ts', () => ({ useSide: () => 16, useStacked: () => false }));
vi.mock('../src/kit.tsx', () => {
  const Box = (p: { children?: unknown; header?: unknown; footer?: unknown }) => [p.header, p.children, p.footer];
  return { useColors: () => ({}), useScale: () => ({ calm: false, body: {}, small: {}, label: {}, gap: { section: 32 }, buttonMin: 48, regular: { value: { size: 24, lineHeight: 30 } } }), Body: 'Text', Banner: 'Text', Title: 'Text', Heading: 'Text', Button: 'Pressable', BackButton: 'Pressable', RadioRow: 'Pressable', ChoiceMark: 'View', Screen: Box, Sheet: Box };
});
vi.mock('../src/FullScreen.tsx', () => ({ FullScreen: (p: { children: unknown }) => p.children }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: 'SeeOnReport' }));
vi.mock('../src/review/check/PagePicture.tsx', () => ({ PagePicture: 'PagePicture' }));
vi.mock('../src/review/check/StripPicture.tsx', () => ({ StripPicture: 'StripPicture' }));
vi.mock('../src/review/check/useStrips.ts', () => ({ useStrips: (_p: unknown, _d: unknown, rows: { id: string }[]) => ({ strips: new Map(rows.map((r) => [r.id, {}])), retry: () => {} }) }));
vi.mock('../src/review/fields.tsx', () => ({ ChoiceRow: 'Pressable', ErrorLine: 'Text', ReviewField: 'ReviewField' }));
vi.mock('../src/new-id.ts', () => ({ newId: () => `new-${++h.ids}` }));
vi.mock('../src/trends/chart-api.ts', () => ({ chartApi: { chartValues: async () => ({ ok: true, rows: [] }) } }));
vi.mock('../src/reports/hooks.ts', async () => {
  const view = () => ({ report: { id: 'd1', profileId: 'p1', unknownVersion: false }, trashDays: h.trash, mayChange: h.mayChange });
  const ctl = { subscribe: () => () => {}, state: () => STATE, load: async () => {} };
  const STATE = { status: 'ready', get view() { return VIEW; } }; const VIEW = view();
  return { useReportScreen: () => ctl };
});
vi.mock('../src/review/access.ts', () => ({ mayAnswer: () => h.may, useReviewAccess: () => 'owner', countAnswered: () => {} }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: {
  ofReport: async () => { h.reads++; return { ok: true, values: h.values }; },
  answerMany: async (_t: string, _d: string, a: RowAnswer[]) => { h.sent.push(a); return (h.answers.shift() as unknown[]) ?? a.map((x) => ({ id: x.id, ok: true })); },
  addReading: async (_t: string, at: { valueId: string }, reading: NewReading) => { h.added.push({ at, reading }); return h.addAnswers.shift() ?? { ok: true }; },
} }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), log: (...a: unknown[]) => { h.logs.push(a); }, reportScreenData: () => ({ documentDate: '2026-12-12', personName: 'Asha', pages: 2 }) }));

const { CheckHost } = await import('../src/review/check/CheckHost.tsx');
const { MissingValue } = await import('../src/review/check/MissingValue.tsx');
const { dropHeld, heldReport } = await import('../src/review/check/held.ts');

const val = (n: number, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: `v${n}`, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, n / 20, 0.8, n / 20 + 0.02], rawText: 'HAEMOGLOBIN 13.8 g/dL 13 - 17', markerCode: 'HGB', printedName: 'HAEMOGLOBIN', printedHeading: null, printedSample: 'blood', waitReason: 'not_digital', version: 1, digital: true,
  valueOriginal: '13.8', unitOriginal: 'g/dL', valueNormalised: 13.8, unitNormalised: 'g/dL', refRangeText: '13 - 17', refLow: 13, refHigh: 17, flag: null, origin: 'parser', status: 'pending', ...o,
} as ReviewValue);
const pictures = {} as never; const token = async () => 'tok'; const family = {} as never;
const back = { current: null as (() => boolean) | null };
const closed = vi.fn(); const oneByOne = vi.fn(); const openReport = vi.fn();
let tree: (Node | string)[] = [];
let screen: () => React.ReactElement;
const host = () => <CheckHost documentId="d1" pictures={pictures} token={token} online={h.online} family={family} footer={null} onClose={closed} onOneByOne={oneByOne} onReport={openReport} backRef={back} />;
const draw = async () => { tree = await renderSettled(screen()); };
const has = (id: string) => byTestId(tree, id) !== null;
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const press = async (id: string) => { const p = el(id).props; if (!p.disabled) { const on = (p.onPress ?? p.onPressOut) as (e?: unknown) => void; on({ nativeEvent: {} }); } await draw(); };
const type = async (id: string, x: string) => { (el(id).props.onChangeText as (s: string) => void)(x); await draw(); };
const all = (nodes: (Node | string)[], f: (n: Node) => boolean): Node[] => nodes.flatMap((n) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...all(n.children, f)]));
const layout = async (n: number, height: number) => { // the phone tells where each row stands
  const scroll = all(tree, (x) => x.type === 'ScrollView')[0]!;
  (scroll.props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { height: 600 } } });
  for (let i = 1; i <= n; i++) (el(`check-row-v${i}`).props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { y: (i - 1) * height, height } } });
  await draw();
  return (top: number) => { (scroll.props.onScroll as (e: unknown) => void)({ nativeEvent: { contentOffset: { y: top } } }); return draw(); };
};
beforeEach(async () => {
  dropHeld(); resetRender(); vi.clearAllMocks();
  Object.assign(h, { values: [1, 2, 3, 4, 5].map((n) => val(n)), reads: 0, sent: [], added: [], answers: [], addAnswers: [], may: true, mayChange: true, online: true, logs: [], ids: 0, fontScale: 1 });
  screen = host;
});

describe('STORY-134 (STORY-127 AC5, AC8) ticking and saving on the phone', () => {
  it('STORY-134 a group can be ticked only after every row of it was on the screen; then one press ticks it and one press saves all in one go', async () => {
    await draw();
    const scrollTo = await layout(5, 200);
    expect(el('check-group-button-1').props).toMatchObject({ disabled: true, label: 'checkAll.groupLook 5' });
    await scrollTo(200); expect(el('check-group-button-1').props.disabled).toBe(true);
    await scrollTo(400);
    expect(el('check-group-button-1').props).toMatchObject({ disabled: false, label: 'checkAll.groupAll 5' });
    await press('check-group-button-1');
    expect(el('check-save').props.label).toBe('checkAll.save 5');
    await press('check-save');
    expect(h.sent).toHaveLength(1); expect(h.sent[0]!.map((a) => (a as { id: string }).id)).toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
    expect(has('check-done')).toBe(true); await press('check-see-report'); expect(openReport).toHaveBeenCalled();
  });
  it('STORY-134 the save bar stays in its place, and is part of the scrolled page when it takes more than a fifth of the window', async () => {
    await draw();
    const inScroll = () => byTestId(all(tree, (x) => x.type === 'ScrollView')[0]!.children, 'check-bar') !== null;
    const tall = async (height: number) => { (el('check-bar').props.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { height } } }); await draw(); };
    expect(inScroll()).toBe(false); await tall(100); expect(inScroll()).toBe(false); await tall(200); expect(inScroll()).toBe(true);
  });
  it('STORY-134 offline nothing is sent and the ticks stay', async () => {
    await draw(); await press('check-tick-v1'); h.online = false; await draw(); await press('check-save');
    expect(h.sent).toEqual([]); expect(el('check-tick-v1').props.accessibilityState).toMatchObject({ checked: true }); expect(has('check-offline')).toBe(true);
  });
  it('STORY-134 "Fix": what was put right is shown on the row, ticked, and nothing is sent before Save; the page of the row opens over the form and what was typed stays', async () => {
    await draw(); await press('check-fix-v2'); await type('row-form-value', '14.1');
    (all(tree, (x) => x.type === 'StripPicture').at(-1)!.props.onOpen as (id: string) => void)('v2'); await draw();
    const over = all(tree, (x) => x.type === 'SeeOnReport')[0]!; expect(over.props).toMatchObject({ valueId: 'v2', pageNo: 1 });
    (over.props.onClose as () => void)(); await draw();
    expect(el('row-form-value').props.value).toBe('14.1');
    await press('row-form-done');
    expect(has('row-form-done')).toBe(false); expect(textOf(el('check-value-v2').children)).toContain('14.1'); expect(el('check-tick-v2').props.accessibilityState).toMatchObject({ checked: true }); expect(h.sent).toEqual([]);
  });
});

describe('STORY-134 (STORY-127 AC8) leaving, and the app lock', () => {
  it('STORY-134 with nothing ticked Back leaves at once; with ticks it asks, and staying loses nothing', async () => {
    await draw(); back.current!(); expect(closed).toHaveBeenCalledTimes(1);
    closed.mockClear(); resetRender(); await draw(); await press('check-tick-v1');
    expect(back.current!()).toBe(true); await draw();
    expect(closed).not.toHaveBeenCalled(); expect(has('check-leave-title')).toBe(true);
    await press('check-leave-stay'); expect(has('check-leave-title')).toBe(false); expect(el('check-save').props.label).toBe('checkAll.save 1');
  });
  it('STORY-134 "Leave" sends nothing and forgets the ticks; "Save" saves and then leaves; a save that fails stays', async () => {
    await draw(); await press('check-tick-v1'); back.current!(); await draw();
    h.answers = [[{ id: 'v1', ok: false, kind: 'failed' }]];
    await press('check-leave-save'); expect(closed).not.toHaveBeenCalled(); expect(has('check-problem')).toBe(true);
    back.current!(); await draw(); await press('check-leave-save'); expect(closed).toHaveBeenCalledTimes(1);
    closed.mockClear(); resetRender(); h.sent = []; await draw(); await press('check-tick-v2'); back.current!(); await draw(); await press('check-leave-go');
    expect(h.sent).toEqual([]); expect(closed).toHaveBeenCalledTimes(1); expect(heldReport()).toBeNull();
  });
  it('STORY-134 "Check one at a time" asks the same question first', async () => {
    await draw(); await press('check-tick-v1'); await press('check-one-by-one');
    expect(oneByOne).not.toHaveBeenCalled(); await press('check-leave-go'); expect(oneByOne).toHaveBeenCalled();
  });
  it('STORY-134 the app lock takes the page away: after unlocking the ticks and what was put right are there, and the report was read again', async () => {
    await draw(); await press('check-tick-v1'); await press('check-fix-v2'); await type('row-form-value', '14.1'); await press('row-form-done');
    const reads = h.reads;
    unmount('CheckHost'); // the lock draws its own screen in its place
    expect(heldReport()).toBe('d1');
    await draw();
    expect(el('check-tick-v1').props.accessibilityState).toMatchObject({ checked: true }); expect(textOf(el('check-value-v2').children)).toContain('14.1'); expect(h.reads).toBe(reads + 1);
  });
  it('STORY-134 a row somebody else answered behind the lock has lost its tick', async () => {
    await draw(); await press('check-tick-v1'); unmount('CheckHost');
    h.values = h.values.map((v) => ((v as ReviewValue).id === 'v1' ? { ...(v as ReviewValue), status: 'confirmed', version: 2 } : v));
    await draw();
    expect(el('check-save').props.disabled).toBe(true);
  });
  it('STORY-134 sign-out forgets the ticks', async () => { await draw(); await press('check-tick-v1'); dropHeld(); expect(heldReport()).toBeNull(); });
  it('STORY-134 who may not check this person\'s values sees no value', async () => { h.may = false; await draw(); expect(has('check-not-allowed')).toBe(true); expect(has('check-row-v1')).toBe(false); expect(h.reads).toBe(0); });
});

describe('STORY-134 (STORY-127 AC10, AC11) "Add a missing value"', () => {
  const saved = vi.fn();
  beforeEach(() => { saved.mockClear(); screen = () => <MissingValue pictures={pictures} documentId="d1" pages={2} values={h.values as ReviewValue[]} personId="p1" token={token} online={h.online} page="Report" onBack={closed} onSaved={saved} />; });
  const fill = async (name: string, value: string) => { await type('missing-test', name); await type('missing-value', value); await type('missing-unit', 'mg/dL'); await type('missing-range', '1 - 3'); };
  it('STORY-134 a name that is not in the list is kept, saved at once with a new id, and nothing that was typed is logged', async () => {
    await draw(); await fill('Example protein', '2.1'); expect(has('missing-test-line')).toBe(true); await press('missing-save');
    expect(h.added).toEqual([{ at: expect.objectContaining({ valueId: 'new-1', documentId: 'd1', pageNo: 1 }), reading: expect.objectContaining({ p_own_test_name: 'Example protein', p_value_original: '2.1' }) }]);
    expect(has('missing-saved')).toBe(true); expect(saved).toHaveBeenCalledTimes(1); expect(JSON.stringify(h.logs)).not.toMatch(/Example protein|2\.1/);
  });
  it('STORY-134 an answer that was lost: the same value sent again has the same id', async () => {
    h.addAnswers = [{ ok: false, kind: 'no_answer' }];
    await draw(); await fill('Example protein', '2.1'); await press('missing-save'); expect(has('missing-failed')).toBe(true); await press('missing-save');
    expect(h.added.map((a) => a.at.valueId)).toEqual(['new-1', 'new-1']); expect(has('missing-saved')).toBe(true);
  });
  it('STORY-134 a name that is in the list word for word: the person is asked to choose it, and it is never chosen for them', async () => {
    await draw(); await fill('Hemoglobin', '13'); await press('missing-save'); expect(h.added).toEqual([]); expect(el('missing-test').props.invalid).toBe(true);
  });
  it('STORY-134 a test that is on the report already is asked about first; "Save both" adds it', async () => {
    await draw(); await type('missing-test', 'hemoglobin'); await press('missing-test-option-HGB'); await type('missing-value', '13.8'); await press('missing-unit-g/dL'); await press('missing-save');
    expect(h.added).toEqual([]); expect(has('missing-twice')).toBe(true); await press('missing-save-both'); expect(h.added).toHaveLength(1);
  });
  it('STORY-134 offline nothing is sent, and another page takes the frame away', async () => {
    h.online = false; await draw(); await fill('Example protein', '2.1'); await press('missing-save'); expect(h.added).toEqual([]); expect(has('missing-offline')).toBe(true);
    const pic = () => all(tree, (x) => x.type === 'PagePicture')[0]!.props;
    expect((pic().inApp as unknown[]).length).toBe(5);
    (pic().onRow as (b: unknown) => void)({ x: 0.1, y: 0.9, w: 0.5, h: 0.02 }); await draw(); expect(pic().row).not.toBeNull();
    (pic().onPage as (n: number) => void)(2); await draw(); expect(pic()).toMatchObject({ pageNo: 2, row: null, inApp: [] });
  });
});
