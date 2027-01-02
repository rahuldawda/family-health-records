// STORY-129 (Android): the kit draws the Standard tokens, a person in Calm keeps every size they had (with and without a Calm design), and no component writes a text size of its own.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { size, type, typeCalm, typeInCalm, type TypeStyle } from '@fhr/ui';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', TouchableWithoutFeedback: 'Pressable', Platform: { OS: 'android' },
  StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 }, AccessibilityInfo: { setAccessibilityFocus: () => {}, announceForAccessibility: () => {} }, findNodeHandle: () => null,
  useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 412, height: 915, scale: 1, fontScale: 1 }),
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 24, left: 0, right: 0 }) }));

const { Body, Button, Chip, Field, NavRow, RadioRow, ScaleProvider, TabBar, Title } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { LookChoiceScreen } = await import('../src/LookChoiceScreen.tsx');

beforeEach(resetRender);
type Style = Record<string, unknown>;
const flat = (s: unknown): Style => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : typeof s === 'function' ? flat((s as (x: object) => unknown)({ pressed: false })) : ((s ?? {}) as Style));
const texts = (n: Node): Style[] => [...(n.type === 'Text' ? [flat(n.props['style'])] : []), ...n.children.flatMap((c) => (typeof c === 'string' ? [] : texts(c)))];
const want = (t: TypeStyle) => ({ fontSize: t.size, lineHeight: t.lineHeight });

const kit = (
  <>
    <Title testID="title">T</Title><Body testID="body">B</Body><Chip testID="chip">C</Chip>
    <Button kind="primary" testID="button" label="Save" onPress={() => {}} />
    <Field label="Name" value="" onChangeText={() => {}} testID="field" />
    <NavRow testID="nav" label="Settings" onPress={() => {}} /><RadioRow testID="radio" title="Owner" meaning="May do all" checked={false} onPress={() => {}} />
  </>
);
async function draw(what: ReactNode) {
  const tree = await renderSettled(<>{what}</>);
  return (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
}
/** The height of the element that is pressed, wherever the test id sits. */
const minHeight = (n: Node): number => Math.max(Number(flat(n.props['style'])['minHeight'] ?? 0), ...n.children.map((c) => (typeof c === 'string' ? 0 : minHeight(c))));

describe('STORY-129 the sizes of the Android app', () => {
  it('STORY-129 AC1 Standard: the tokens of a regular app, every control at least 48 high', async () => {
    const at = await draw(<LookSizes calm={false}>{kit}</LookSizes>);
    expect(flat(at('title').props['style'])).toMatchObject(want(type.headline));
    expect(flat(at('body').props['style'])).toMatchObject(want(type.body));
    expect(flat(at('chip').props['style'])).toMatchObject(want(type.caption));
    expect(texts(at('button'))[0]).toMatchObject(want(type.label));
    for (const id of ['button', 'field', 'nav', 'radio']) expect(minHeight(at(id)), id).toBeGreaterThanOrEqual(size.target);
    expect(minHeight(at('button'))).toBe(size.targetMain);
  });
  it('STORY-129 AC3 a Calm screen', async () => {
    const at = await draw(<LookSizes calm><ScaleProvider scale="calm">{kit}</ScaleProvider></LookSizes>);
    expect(flat(at('title').props['style'])).toMatchObject(want(typeCalm.headline));
    expect(flat(at('body').props['style'])).toMatchObject(want(typeCalm.body));
    expect(texts(at('button'))[0]).toMatchObject(want(typeCalm.label));
    expect([minHeight(at('button')), minHeight(at('field')), minHeight(at('nav')), minHeight(at('radio'))]).toEqual([64, 64, 80, 80]);
  });
  it('STORY-129 AC3 a screen without a Calm design, seen by a person in Calm: the sizes it had', async () => {
    const at = await draw(<LookSizes calm>{kit}</LookSizes>);
    expect(flat(at('title').props['style'])).toMatchObject(want(typeInCalm.headline));
    expect(flat(at('body').props['style'])).toMatchObject(want(typeInCalm.body));
    expect(flat(at('chip').props['style'])).toMatchObject(want(typeInCalm.bodySmall));
    expect(texts(at('button'))[0]).toMatchObject(want(typeInCalm.label));
    expect([minHeight(at('button')), minHeight(at('field')), minHeight(at('nav')), minHeight(at('radio'))]).toEqual([56, 56, 56, 72]);
  });
  it('STORY-129 AC2 the tabs of the bottom bar: the caption, and at least 48 high', async () => {
    const at = await draw(<TabBar current="home" tabs={['home', 'reports'].map((id) => ({ id, label: id, onPress: () => {}, testID: `tab-${id}` }))} />);
    expect(texts(at('tab-home')).at(-1)).toMatchObject(want(type.caption));
    expect(minHeight(at('tab-home'))).toBeGreaterThanOrEqual(size.target);
  });
  it('STORY-129 AC6 where the look is chosen, the Calm card is first and shows the real Calm text, the Standard card its own', async () => {
    const choice = (variant: 'setup' | 'settings', calm = false) => <LookChoiceScreen variant={variant} calm={calm} selected={null} onSelect={() => {}} onSubmit={() => {}} />;
    let at = await draw(choice('setup'));
    expect(texts(at('look-choice-calm')).slice(0, 2)).toMatchObject([want(typeCalm.title), want(typeCalm.body)]);
    expect(texts(at('look-choice-standard')).slice(0, 1)).toMatchObject([want(type.title)]); // no line under the name (STORY-122)
    resetRender();
    at = await draw(<LookSizes calm><ScaleProvider scale="calm">{choice('settings', true)}</ScaleProvider></LookSizes>);
    for (const [id, lines] of [['look-choice-calm', 2], ['look-choice-standard', 1]] as const) expect(texts(at(id)).slice(0, lines), id).toMatchObject(Array.from({ length: lines }, () => want(typeCalm.body)));
  });
  it('STORY-129 AC5 no component writes a text size as a number', () => {
    const src = join(import.meta.dirname, '../src');
    const own = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).flatMap((f) => readFileSync(join(src, f), 'utf8').split('\n')
      // 1 is the text for the screen reader alone, 8 the mark of the end-to-end build
      .filter((l) => /(fontSize|lineHeight): (?!1\b|8\b)[\d.]/.test(l)).map((l) => `${f}: ${l.trim().slice(0, 80)}`));
    expect(own).toEqual([]);
  });
});
