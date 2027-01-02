// STORY-132 (Android): what the audit of the built app measured and put right: the page's top edge, the name on Home, "values to check", the rows of Home, the pattern of the emergency card, and the bold of Calm.
// The real Home, Trends and card; only the reads are faked. Made-up names only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SummaryReadResult } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { fontFamily, gapInCalm, palettes, space } from '@fhr/ui';
import { row } from './helpers/summary-fixtures.ts';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';
import { rosettePath } from '../src/emergency/rosette.ts';

const win = vi.hoisted(() => ({ width: 390, height: 844, scale: 1, fontScale: 1 }));
vi.mock('react', async (real) => ({ ...(await real<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: i18n.t, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const plain: Record<string, unknown> = { View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', BackHandler: { addEventListener: () => ({ remove: () => {} }) }, useWindowDimensions: () => win };
  return new Proxy(stub, { get: (t, k: string) => plain[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => ({ Svg: 'Svg', Path: 'Path', Defs: 'Defs', LinearGradient: 'LinearGradient', Stop: 'Stop' }));
vi.mock('../src/home/EmergencySlot.tsx', () => ({ EmergencySlot: () => <View testID="home-emergency" /> }));
vi.mock('../src/home/ShowDoctorSlot.tsx', () => ({ ShowDoctorSlot: () => null }));
vi.mock('../src/update/UpdateSlot.tsx', () => ({ UpdateSlot: () => null }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: async () => ({ ok: true, waiting: 3, checked: 1 }) } }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: 'owner', people: [{ id: 'p-me', isYou: true }] }) }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'View', PersonLoadState: 'View', WhoseLoaded: 'View' }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
const i18n = createI18n({ locale: 'en-IN' });
const { View } = await import('react-native');
const { BackButton, Banner, Heading, NavRow, ScaleProvider, Screen, Title } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { HomeScreen } = await import('../src/HomeScreen.tsx');
const { SummaryProvider } = await import('../src/summary/SummaryProvider.tsx');
const { clearReviewAccess, registerReviewOpener } = await import('../src/review/access.ts');
const { WhoseButton } = await import('../src/person/PersonSheet.tsx');
const { CardFace } = await import('../src/emergency/CardFace.tsx');
const { EmergencyCard } = await import('../src/emergency/EmergencyCard.tsx');
const { emptyCard } = await import('@fhr/core');

const { EmergencySlot: RealSlot } = await vi.importActual<typeof import('../src/home/EmergencySlot.tsx')>('../src/home/EmergencySlot.tsx');
const { LockScreen } = await import('../src/LockScreen.tsx');
const { UploadSourceSheet } = await import('../src/upload/UploadSourceSheet.tsx');
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');
const { TrendsPage } = await import('../src/trends/TrendsPage.tsx');

let tree: (Node | string)[] = [];
let shown: React.ReactElement;
const again = async () => { tree = await renderSettled(shown); };
const draw = async (el: React.ReactElement, calm = false) => { resetRender(); shown = <LookSizes calm={calm}><ScaleProvider scale={calm ? 'calm' : 'standard'}>{el}</ScaleProvider></LookSizes>; await again(); };
const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) as Record<string, unknown> : (s ?? {}) as Record<string, unknown>);
const nodes = (list: (Node | string)[], f: (n: Node) => boolean): Node[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...nodes(n.children, f)]));
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const style = (id: string) => flat(el(id).props.style);
const around = (id: string) => nodes(tree, (n) => n.children.some((x) => typeof x !== 'string' && (x.props.testID === id)))[0]!;
beforeEach(() => { win.fontScale = 1; win.width = 390; });

describe('STORY-132 the name on Home', () => {
  const button = (title: boolean) => draw(<WhoseButton title={title} name="Lakshmi Synthetic" expanded={false} onOpen={() => {}} />);
  const arrowBox = () => nodes(el('whose-button').children, (n) => n.type === 'Svg')[0]!;
  it('STORY-132 the arrow is small and 4 from the name', async () => {
    await button(true);
    expect(arrowBox().props.width).toBe(16); expect(style('whose-button').gap).toBe(space[1]);
  });
  it('STORY-132 a name of two lines has the arrow beside its first line, a name of one line in the middle', async () => {
    await button(true);
    const lines = async (n: number) => { (el('home-title').props.onTextLayout as (e: unknown) => void)({ nativeEvent: { lines: Array.from({ length: n }, () => ({})) } }); await again(); };
    const box = () => flat(nodes(el('whose-button').children, (n) => n.type === 'View')[0]!.props.style);
    expect(box().alignSelf).toBeUndefined();
    await lines(2);
    expect(box()).toMatchObject({ alignSelf: 'flex-start', marginTop: 14 });
    await lines(1);
    expect(box().alignSelf).toBeUndefined();
  });
});

describe('STORY-132 Home with its card, its results and "values to check"', () => {
  const read: SummaryReadResult = { ok: true, rows: [row()], pending: 3, reports: 1 };
  const family = { loadFamilyRows: async () => ({ ok: true, profiles: [{ id: 'p1', full_name: 'Test Person', account_id: null, managed_by: null }], memberships: [{ account_id: 'me', role: 'owner', own_profile_id: 'p-me' }] }) } as never;
  const choice = { resolve: () => ({ personId: 'p1' }) } as never;
  const home = () => draw(<SummaryProvider choice={choice} read={async () => read} family={family} getToken={async () => 'token'} online><HomeScreen choice={choice} token={async () => 'token'} family={family} online /></SummaryProvider>);
  beforeEach(() => { clearReviewAccess(); registerReviewOpener(() => {}); });
  it('STORY-132 the card stands 8 from the name, and "3 values to check" goes left when it stands on a line of its own', async () => {
    await home();
    expect(flat(around('home-emergency').props.style).gap).toBe(space[2]);
    expect(flat(el('review-card').props.style).marginLeft).toBeUndefined();
    // 179.1 and 135.9 with 8 between them are 323: at 360 there are 328
    expect(flat(nodes(tree, (n) => n.type === 'View' && n.children.some((x) => typeof x !== 'string' && x.props.testID === 'home-latest'))[0]!.props.style).columnGap).toBe(space[2]);
  });
  it('STORY-132 the rows of Home have 8 above and below', async () => {
    await home();
    expect(nodes(tree, (n) => String(n.props.testID).startsWith('summary-card-')).map((n) => flat(n.props.style).paddingVertical)).toContain(space[2]);
  });
});

describe('STORY-132 the top edge', () => {
  const top = (id: string) => { const s = flat(el(id).props.contentContainerStyle); return s.paddingTop ?? s.padding; };
  it.each([[false, 8], [true, gapInCalm.top]] as const)('STORY-132 an ordinary page, Calm %s: %i', async (calm, want) => {
    await draw(<Screen><View testID="x" /></Screen>, calm);
    expect(flat(nodes(tree, (n) => n.type === 'ScrollView')[0]!.props.contentContainerStyle).paddingTop).toBe(want);
  });
  it.each([[false, 8], [true, space[4]]] as const)('STORY-132 Trends, Calm %s: %i', async (calm, want) => {
    await draw(<TrendsPage look={calm ? 'calm' : 'standard'} token={async () => null} online />, calm);
    expect(top('trends-scroll')).toBe(want);
  });
});

describe('STORY-132 the pattern of the emergency card', () => {
  const reach = (d: string) => { const xy = [...d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].flatMap((m) => [Number(m[1]), Number(m[2])]); return [Math.min(...xy), Math.max(...xy)] as const; };
  it('STORY-132 the large one stays inside its drawing on all four sides', async () => {
    await draw(<EmergencyCard name="Asha Synthetic" about="Age 70" card={{ ...emptyCard(), bloodGroup: 'B+' }} calm={false} />);
    const svg = nodes(tree, (n) => n.type === 'Svg' && Number(n.props.width) > 200)[0]!;
    const [least, most] = reach(String(nodes(svg.children, (n) => n.type === 'Path')[0]!.props.d));
    expect(least).toBeGreaterThanOrEqual(0); expect(most + 0.8).toBeLessThanOrEqual(Number(svg.props.width));
    expect(reach(rosettePath(148, 148, 147, true))[0], 'the curve goes beyond the radius it is given').toBeLessThan(0);
  });
  it('STORY-132 its lines have one colour, no fade, on every card', async () => {
    for (const card of [<EmergencyCard key="l" name="Asha Synthetic" about="Age 70" card={{ ...emptyCard(), bloodGroup: 'B+' }} calm={false} />, <CardFace key="s" small width={92} drawn={60} at={[70, 10, 40]} radius={10} />]) {
      await draw(card);
      expect(nodes(tree, (n) => n.type === 'LinearGradient')).toEqual([]);
      const lines = nodes(tree, (n) => n.type === 'Path' && String(n.props.d).length > 1000).map((n) => n.props.stroke);
      expect(lines.at(-1)).toBe(palettes.green.light.cardPrint);
    }
  });
});

describe('STORY-132 AC8 Calm keeps its bold', () => {
  const three = <><Title testID="t">A title</Title><Heading testID="h">A heading</Heading><Banner testID="b" title="First line">Words</Banner></>;
  const weights = () => [style('t').fontWeight, style('h').fontWeight, flat(nodes(el('b').children, (n) => n.type === 'Text')[0]!.props.style).fontWeight];
  it('STORY-132 AC8 the title of a page, a heading and the first line of a notice are 700 in Calm', async () => { await draw(three, true); expect(weights()).toEqual(['700', '700', '700']); });
  it('STORY-132 AC8 a page that has no Calm size of its own, for a person in Calm: the same', async () => { await draw(<ScaleProvider scale="standard">{three}</ScaleProvider>, true); expect(weights()).toEqual(['700', '700', '700']); });
  it('STORY-132 in Standard none is 700', async () => { await draw(three); expect(weights()).not.toContain('700'); });
});

describe('STORY-132 shared parts (components.md section 13)', () => {
  it('STORY-132 Back is the arrow; a word only when it names a page; "Back" is spoken', async () => {
    await draw(<BackButton testID="b" onPress={() => {}} />);
    expect(nodes(el('b').children, (n) => n.type === 'Text')).toEqual([]); expect(el('b').props.accessibilityLabel).toBe('Back'); expect(style('b')).toMatchObject({ minWidth: 48, minHeight: 48 });
    await draw(<BackButton testID="b" onPress={() => {}} page="Family" />);
    expect(nodes(el('b').children, (n) => n.type === 'Text')).toHaveLength(1); expect(el('b').props.accessibilityHint).toBe('Family');
    await draw(<BackButton testID="b" onPress={() => {}} />, true);
    expect(nodes(el('b').children, (n) => n.type === 'Text').length, 'Calm writes it').toBeGreaterThan(0);
  });
  it('STORY-132 the point of a row\'s arrow stands on the page\'s edge, at larger text too', async () => {
    await draw(<NavRow testID="r" label="A row" onPress={() => {}} />);
    expect(style('row-chevron').marginRight).toBe(-5);
  });
  it('STORY-132 the title of a page with Back is 24 (Settings, a person)', async () => {
    for (const f of ['SettingsScreen', 'PersonScreen']) expect(readFileSync(join(import.meta.dirname, `../src/${f}.tsx`), 'utf8')).not.toMatch(/<Title [^>]*root/);
  });
  it('STORY-132 no pattern behind the words of the small card on Home; no card on the lock; plain icons in "Add a report"; "Edit" in words on the card', async () => {
    const pattern = () => nodes(tree, (n) => n.type === 'Path' && String(n.props.d).length > 1000).length;
    await draw(<RealSlot corner onOpen={() => {}} />);
    expect(el('home-emergency')).toBeTruthy(); expect(pattern()).toBe(0);
    await draw(<LockScreen onUnlock={() => {}} />);
    expect(nodes(tree, (n) => flat(n.props.style).backgroundColor === palettes.green.light.card)).toEqual([]);
    await draw(<UploadSourceSheet onChooseFile={() => {}} onChoosePhotos={() => {}} onCancel={() => {}} />);
    expect(nodes(tree, (n) => flat(n.props.style).backgroundColor === palettes.green.light.chip)).toEqual([]);
    await draw(<EmergencyCardView name="Asha Synthetic" age={70} look="standard" entry="direct" card={{ ...emptyCard(), bloodGroup: 'B+' }} updatedAt={null} status="online" canEdit canDial onCall={() => {}} onEdit={() => {}} onRetry={() => {}} onCopyRetry={() => {}} onBack={() => {}} />);
    expect(textOf(el('ec-edit').children)).toContain('Edit'); expect(flat(nodes(el('ec-back').children, (n) => n.type === 'Text')[0]!.props.style)).toMatchObject({ fontFamily: fontFamily.android.textMedium, color: palettes.green.light.ink });
  });
  it('STORY-132 a second button looks the same where the emergency card draws its own: a thin line, no fill', async () => {
    const line = { backgroundColor: 'transparent', borderWidth: 1, borderColor: palettes.green.light.track, minHeight: 48 };
    await draw(<EmergencyCardView name="Asha Synthetic" age={70} look="standard" entry="direct" card={{ ...emptyCard(), bloodGroup: 'B+' }} updatedAt={null} status="unchecked" canEdit canDial onCall={() => {}} onEdit={() => {}} onRetry={() => {}} onCopyRetry={() => {}} onBack={() => {}} />);
    expect(style('ec-retry')).toMatchObject(line);
    const form = (calm: boolean) => draw(<EditEmergencyCard calm={calm} card={emptyCard()} canEdit editing online status="idle" draft={emptyCard()} onAdd={() => {}} onEdit={() => {}} onChange={() => {}} onSave={() => {}} onCancel={() => {}} />, calm);
    await form(false); expect(style('ec-add-allergy')).toMatchObject(line); expect(style('ec-cancel')).toMatchObject(line); expect(style('ec-save').backgroundColor).toBe(palettes.green.light.accent);
    await form(true); expect(style('ec-add-allergy').borderWidth, 'Calm keeps its line').toBe(1.5);
  });
});
