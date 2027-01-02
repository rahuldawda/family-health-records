// STORY-132 (docs/design/look/components.md section 13), Android: what a page shows instead of its content is drawn the same everywhere: one line with an icon, one "Try again" with a line, no box, nothing said twice. Calm keeps what it had.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { palettes } from '@fhr/ui';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const win = vi.hoisted(() => ({ width: 390, height: 844, scale: 1, fontScale: 1 }));
vi.mock('react', async (real) => ({ ...(await real<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: i18n.t, i18n: { language: 'en-IN' } }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const plain: Record<string, unknown> = { View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', AccessibilityInfo: { isScreenReaderEnabled: async () => false, announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, BackHandler: { addEventListener: () => ({ remove: () => {} }) }, useWindowDimensions: () => win };
  return new Proxy(stub, { get: (t, k: string) => plain[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => ({ Svg: 'Svg', Path: 'Path' }));
const i18n = createI18n({ locale: 'en-IN' });
const { ScaleProvider } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { AddEntryProvider, CheckLine, EmptyPage, LoadingRows, LoadState } = await import('../src/LoadState.tsx');
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { PersonLoadState } = await import('../src/person/PersonBar.tsx');
const { WithTabs } = await import('../src/WithTabs.tsx');

const { PersonSheet } = await import('../src/person/PersonSheet.tsx');
const { WhoseCard } = await import('../src/emergency/WhoseCard.tsx');
const { FamilyScreen } = await import('../src/FamilyScreen.tsx');

const c = palettes.green.light;
const no = () => {};
let tree: (Node | string)[] = [];
const draw = async (el: React.ReactElement, calm = false) => { resetRender(); tree = await renderSettled(<LookSizes calm={calm}><ScaleProvider scale={calm ? 'calm' : 'standard'}>{el}</ScaleProvider></LookSizes>); };
const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) as Record<string, unknown> : (s ?? {}) as Record<string, unknown>);
const nodes = (list: (Node | string)[], f: (n: Node) => boolean): Node[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...nodes(n.children, f)]));
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const style = (id: string) => flat(el(id).props.style);
const words = (list = tree) => textOf(list).replace(/\s+/g, ' ').trim();
const icons = () => nodes(tree, (n) => n.type === 'Path').map((n) => n.props.stroke);

describe('STORY-132 a read that failed, and no connection', () => {
  it('STORY-132 an error: a red icon and the words, "Try again" with a thin line and no fill, as wide as its words; no box', async () => {
    await draw(<LoadState testID="e" retryTestID="r" onRetry={no} />);
    expect(words()).toBe('This did not load. Try again'); expect(icons()).toEqual([c.error]);
    expect(style('e')).not.toHaveProperty('backgroundColor'); expect(el('e').props.accessibilityRole).toBe('alert');
    expect(style('r')).toMatchObject({ backgroundColor: 'transparent', borderWidth: 1, borderColor: c.track, minHeight: 48 });
    expect(nodes(tree, (n) => n.children.some((x) => typeof x !== 'string' && x.props.testID === 'r')).map((n) => flat(n.props.style).alignItems)).toContain('flex-start');
  });
  it('STORY-132 offline is said once: with the notice at the top of the page only "Try again" stands below', async () => {
    await draw(<LoadState offline noticeAbove testID="o" retryTestID="r" onRetry={no} />); expect(words()).toBe('Try again'); expect(icons()).toEqual([]);
    await draw(<LoadState offline testID="o" retryTestID="r" onRetry={no} />); expect(words()).toBe('Needs a connection Try again'); expect(icons()).toEqual([c.ink]);
  });
  it('STORY-132 Calm draws what the page had', async () => {
    const old = <LoadState testID="e" onRetry={no}><LoadState on testID="inner" onRetry={no} /></LoadState>;
    await draw(old, true); expect(byTestId(tree, 'inner')).not.toBeNull(); expect(byTestId(tree, 'e')).toBeNull();
    await draw(old); expect(byTestId(tree, 'inner')).toBeNull();
  });
  it('STORY-132 Home offline inside its tabs says it in the notice and nowhere else; when people do not load there is no pill', async () => {
    await draw(<WithTabs current="home" go={no} online={false}><SummaryRegion view={{ kind: 'offline' }} onRetry={no} online={false} /></WithTabs>);
    expect(words(el('summary').children)).toBe('Try again'); expect(words()).toContain('Offline. This page needs a connection.');
    const choice = { subscribe: () => no, state: () => ({ status: 'error' }), load: async () => {} } as never;
    await draw(<PersonLoadState choice={choice} online />);
    expect(Number(style('whose-load-retry').borderRadius)).toBeLessThanOrEqual(10); expect(words()).toBe('This did not load. Try again');
  });
  it('STORY-132 no typed cloud in the look: a cloud of the font stands only in what Calm draws', () => {
    for (const f of readdirSync(join(import.meta.dirname, '../src/reports'))) expect(readFileSync(join(import.meta.dirname, '../src/reports', f), 'utf8').split('{CLOUD}').length - 1, f).toBeLessThanOrEqual(f === 'ReportsTab.tsx' ? 2 : 1);
  });
});

describe('STORY-132 loading, nothing there yet, and values to check', () => {
  it('STORY-132 loading: the words are heard, the grey lines are not', async () => {
    await draw(<LoadingRows testID="l" words="Loading results..." />);
    expect(el('l').props.accessibilityLiveRegion).toBe('polite'); expect(words()).toBe('Loading results...');
    expect(nodes(tree, (n) => flat(n.props.style).backgroundColor === c.line)).toHaveLength(6);
    expect(nodes(tree, (n) => n.props.importantForAccessibility === 'no-hide-descendants')).toHaveLength(1);
    await draw(<LoadingRows testID="l" words="x"><LoadingRows on testID="inner" words="y" /></LoadingRows>, true); expect(byTestId(tree, 'l')).toBeNull();
  });
  const add = (canAdd: boolean) => ({ canAdd, onOpen: no, focusKey: 0 });
  it('STORY-132 an empty page: the title in 24 and one filled "Add a report" without a plus; who may not add sees no button', async () => {
    await draw(<AddEntryProvider value={add(true)}><EmptyPage testID="none" title="No reports yet" /></AddEntryProvider>);
    expect(flat(el('none').props.style).fontSize).toBe(24); expect(words()).toBe('No reports yet Add a report'); expect(style('none-add').backgroundColor).toBe(c.accent);
    await draw(<AddEntryProvider value={add(false)}><EmptyPage testID="none" title="No reports yet" /></AddEntryProvider>); expect(words()).toBe('No reports yet');
    await draw(<WithTabs current="home" go={no} add={add(true)}><SummaryRegion view={{ kind: 'empty' }} /></WithTabs>); expect(byTestId(tree, 'summary-empty-add')).not.toBeNull();
  });
  it('STORY-132 "3 values to check" is one button of 48 with an arrow that is not heard', async () => {
    await draw(<CheckLine count={3} testID="k" countTestID="n" onPress={no} />);
    expect(el('k').props).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: '3 values to check' }); expect(style('k').minHeight).toBe(48); expect(words()).toBe('3 values to check'); expect(icons()).toHaveLength(1);
  });
});

describe('STORY-132 a person is the same row on Family, in the choice of a person and in the list of cards', () => {
  const people = [{ id: 'a', name: 'Asha Synthetic', age: 70, isYou: true, hasSignIn: true }, { id: 'b', name: 'Ravi Synthetic', age: 40, hasSignIn: false }];
  it('STORY-132 64 high, in line with the page, the age under the name; the chosen one has a tick and no word, and is heard as selected', async () => {
    await draw(<PersonSheet people={people as never} selectedId="b" onPick={no} onClose={no} />);
    expect(style('whose-row-b')).toMatchObject({ minHeight: 64 }); expect(style('whose-row-b')).not.toHaveProperty('paddingHorizontal');
    expect(words(el('whose-row-b').children)).toBe('RS Ravi Synthetic Age 40'); expect(byTestId(tree, 'whose-selected-b')).not.toBeNull(); expect(byTestId(tree, 'whose-selected-a')).toBeNull();
    expect(el('whose-row-b').props.accessibilityLabel).toContain('Selected'); expect(words(el('whose-row-a').children)).toBe('AS Asha Synthetic (you) Age 70');
    const row = (id: string) => [style(id).minHeight, style(id).borderWidth, nodes(el(id).children, (n) => n.type === 'Text').map((n) => flat(n.props.style).fontSize)];
    const same = row('whose-row-b');
    await draw(<WhoseCard look="standard" rows={[{ profileId: 'b', name: 'Ravi Synthetic', age: 40, isYou: false, available: true }] as never} onOpen={no} onBack={no} />);
    expect(row('ec-person-b')).toEqual(same); expect(style('ec-whose')).not.toHaveProperty('backgroundColor');
    await draw(<FamilyScreen people={people} role="owner" online onAdd={no} onOpenPerson={no} onApprove={no} onInvite={no} onRoles={no} onLeave={no} onRequests={no} {...({} as object)} />);
    expect(row('family-person-b').slice(0, 2)).toEqual(same.slice(0, 2)); expect(words(el('family-person-b').children)).toBe('RS Ravi Synthetic Age 40 No phone');
  });
});
