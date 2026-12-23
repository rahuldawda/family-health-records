// STORY-058: the person button's room is kept while the people load, so the page does not move under a press, and the live region for its messages is one node before and after.
// The real PersonBar runs; the app has no DOM in tests, so it is called with plain hooks and the elements it returns are compared. Synthetic data only.
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { PersonChoiceController } from '@fhr/core';

vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useState: (v: unknown) => [v, () => {}], useSyncExternalStore: (_s: unknown, get: () => unknown) => get() }));
const { PersonBar } = await import('../src/person/PersonBar.tsx');

const two = [{ id: 'p1', name: 'Asha Synthetic', isYou: true }, { id: 'p2', name: 'Ravi Synthetic', isYou: false }];
const choice = (status: 'loading' | 'ready' | 'error', people: unknown[] = []) => ({
  subscribe: () => () => {}, state: () => ({ status, people, notSaved: false, goneNotice: false, refresh: 'idle' }), resolve: () => ({ personId: 'p1', everyone: false }),
}) as unknown as PersonChoiceController;
type El = ReactElement<Record<string, unknown> & { children?: ReactNode }>;
const bar = (c: PersonChoiceController, part?: 'button' | 'notices') => PersonBar({ choice: c, tab: 'home', part }) as El | null;
const find = (n: ReactNode, test: (e: El) => boolean): El | null => {
  if (Array.isArray(n)) return n.reduce<El | null>((a, x) => a ?? find(x, test), null);
  if (!isValidElement(n)) return null;
  const e = n as El;
  return test(e) ? e : find(e.props.children, test);
};
const space = (n: ReactNode) => find(n, (e) => e.props['data-testid'] === 'whose-space');
const button = (n: ReactNode) => find(n, (e) => (e.type as { name?: string }).name === 'WhoseButton');
const childrenOf = (e: El) => e.props.children as ReactNode[];

describe('STORY-058 the person button\'s room', () => {
  for (const status of ['loading', 'error'] as const) it(`STORY-058 while the people are ${status}: empty room in the shape of the button, hidden from readers, no words`, () => {
    for (const part of [undefined, 'button'] as const) {
      const s = space(bar(choice(status), part));
      expect(s, String(part)).not.toBeNull();
      expect(s!.props['aria-hidden']).toBe('true');
      expect(s!.props.children).toBeUndefined();
      expect(String(s!.props.className).split(' ')).toEqual(expect.arrayContaining(['btn', 'btn-outlined', 'whose-button', 'whose-space']));
      expect(button(bar(choice(status), part))).toBeNull();
    }
  });
  it('STORY-058 two people: the button takes the room', () => {
    for (const part of [undefined, 'button'] as const) {
      expect(button(bar(choice('ready', two), part))).not.toBeNull();
      expect(space(bar(choice('ready', two), part))).toBeNull();
    }
  });
  it('STORY-058 one person: no button, and the room stays so the page does not move up', () => {
    for (const part of [undefined, 'button'] as const) {
      expect(button(bar(choice('ready', two.slice(0, 1)), part))).toBeNull();
      expect(space(bar(choice('ready', two.slice(0, 1)), part))).not.toBeNull();
    }
  });
  it('STORY-058 the live region keeps its place in the tree from loading to loaded, so it is one node', () => {
    const before = bar(choice('loading'))!;
    const after = bar(choice('ready', two))!;
    for (const root of [before, after]) {
      expect([root.type, root.props.className]).toEqual(['div', 'whose-bar']);
      expect(childrenOf(root)).toHaveLength(2);
      expect((childrenOf(root)[1] as El).props).toMatchObject({ className: 'whose-notices', role: 'status', 'aria-live': 'polite' });
    }
    expect((bar(choice('loading'), 'notices') as El).props.className).toBe('whose-notices');
    expect((bar(choice('ready', two), 'notices') as El).props.className).toBe('whose-notices');
  });
});
