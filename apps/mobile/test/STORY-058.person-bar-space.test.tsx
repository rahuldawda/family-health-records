// STORY-058 (Android): the person button's room is kept while the people load, so Home, Reports and Trends do not move under a press. The real PersonBar runs, called with plain hooks. Synthetic data only.
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { PersonChoiceController } from '@fhr/core';
import { space as gap, type } from '@fhr/ui';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useState: (v: unknown) => [v, () => {}], useRef: (v: unknown) => ({ current: v }), useSyncExternalStore: (_s: unknown, get: () => unknown) => get() }));
const win = vi.hoisted(() => ({ width: 360, fontScale: 1 }));
vi.mock('react-native', async () => {
  const { reactNativeStub } = await import('./helpers/rn-stub.tsx');
  return new Proxy(reactNativeStub, { get: (t, k: string) => (k === 'useWindowDimensions' ? () => win : t[k]) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { PersonBar } = await import('../src/person/PersonBar.tsx');

const two = [{ id: 'p1', name: 'Asha Synthetic', isYou: true }, { id: 'p2', name: 'Ravi Synthetic', isYou: false }];
const choice = (status: 'loading' | 'ready' | 'error', people: unknown[] = []) => ({
  subscribe: () => () => {}, state: () => ({ status, people, notSaved: false, goneNotice: false, refresh: 'idle' }), resolve: () => ({ personId: 'p1', everyone: false }),
}) as unknown as PersonChoiceController;
type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const bar = (c: PersonChoiceController, part?: 'button' | 'notices', calm = false) => PersonBar({ choice: c, tab: 'home', part, calm }) as El | null;
const find = (n: ReactNode, test: (e: El) => boolean): El | null => {
  if (Array.isArray(n)) return n.reduce<El | null>((a, x) => a ?? find(x, test), null);
  if (!isValidElement(n)) return null;
  const e = n as El;
  return test(e) ? e : find(e.props.children, test);
};
const room = (n: ReactNode) => find(n, (e) => e.props.testID === 'whose-space');
const button = (n: ReactNode) => find(n, (e) => (e.type as { name?: string }).name === 'WhoseButton');

describe('STORY-058 the person button\'s room (Android)', () => {
  for (const status of ['loading', 'error'] as const) it(`STORY-058 while the people are ${status}: empty room at least as tall as the button, hidden from TalkBack`, () => {
    for (const calm of [false, true]) {
      for (const part of [undefined, 'button'] as const) {
        const s = room(bar(choice(status), part, calm));
        expect(s, `${part} calm=${calm}`).not.toBeNull();
        expect(s!.props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
        expect((s!.props.style as { minHeight: number }).minHeight).toBe(calm ? 78 : 2 * type.body.lineHeight + 18); // two lines of the name at 360
        expect(((s!.props.children as El).props.style as { lineHeight: number }).lineHeight).toBe(calm ? 30 : type.body.lineHeight);
      }
      expect(bar(choice(status), 'notices', calm)).toBeNull();
    }
  });
  it('STORY-058 the room is two lines where the label runs to two: the Calm bar on a phone, and any phone at large text', () => {
    const lines = (calm: boolean) => String((room(bar(choice('loading'), undefined, calm))!.props.children as El).props.children).split('\n').length;
    expect([lines(false), lines(true)]).toEqual([1, 2]);
    win.fontScale = 2;
    expect([lines(false), lines(true)]).toEqual([2, 2]);
    Object.assign(win, { width: 800, fontScale: 1 });
    expect([lines(false), lines(true)]).toEqual([1, 1]);
    Object.assign(win, { width: 360, fontScale: 1 });
  });
  it('STORY-058 the room has the same margin under it as the loaded bar', () => {
    for (const c of [choice('loading'), choice('ready', two)]) expect((bar(c)!.props.style as { marginBottom: number }).marginBottom).toBe(gap[3]);
  });
  it('STORY-058 two people: the button takes the room; one person: the room stays', () => {
    expect(button(bar(choice('ready', two)))).not.toBeNull();
    expect(room(bar(choice('ready', two)))).toBeNull();
    for (const part of [undefined, 'button'] as const) {
      expect(button(bar(choice('ready', two.slice(0, 1)), part))).toBeNull();
      expect(room(bar(choice('ready', two.slice(0, 1)), part))).not.toBeNull();
    }
  });
});
