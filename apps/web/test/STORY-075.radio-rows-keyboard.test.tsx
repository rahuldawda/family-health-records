// STORY-075 AC-6 (web components are reachable by keyboard): in the shared radio rows the arrow keys walk through every choice and wrap, with one Tab stop for the group (WAI-ARIA radio group). Synthetic data only.
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { RadioRows } from '../src/RadioRows.tsx';

type El = ReactElement<Record<string, any>>;
const radios = (n: ReactNode): El[] => (Array.isArray(n) ? n.flatMap(radios) : isValidElement(n) ? ((n as El).props['role'] === 'radio' ? [n as El] : radios((n as El).props['children'])) : []);

/** The group as a browser holds it: the focused row gets the key, `onPick` changes which row is checked, and the group is drawn again. */
function group(checked: string | null) {
  const ids = ['caregiver', 'member', 'viewer'];
  const picked: string[] = [];
  let now = checked;
  let focused = 0;
  const draw = () => radios(RadioRows({ label: 'Role', rows: ids.map((id) => ({ id, testId: id, checked: id === now, children: id })), onPick: (id) => { picked.push(id); now = id; } }));
  const nodes = ids.map((_, i) => ({ focus: () => { focused = i; } }));
  const parentElement = { querySelectorAll: (sel: string) => (sel === '[role="radio"]' ? nodes : []) };
  focused = Math.max(0, ids.indexOf(now ?? ''));
  return {
    picked,
    focused: () => ids[focused],
    checked: () => now,
    tabStops: () => draw().filter((r) => r.props['tabIndex'] === 0).map((r) => r.props['data-testid']),
    press: (key: string) => draw()[focused]!.props['onKeyDown']({ key, preventDefault() {}, currentTarget: { parentElement } }),
  };
}

describe('STORY-075 the arrow keys walk through every choice', () => {
  it.each(['ArrowDown', 'ArrowRight'])('STORY-075 %s: each next choice takes focus and is chosen, and after the last comes the first', (key) => {
    const g = group('caregiver');
    for (const next of ['member', 'viewer', 'caregiver']) {
      g.press(key);
      expect([g.focused(), g.checked()]).toEqual([next, next]);
      expect(g.tabStops()).toEqual([next]);
    }
  });
  it.each(['ArrowUp', 'ArrowLeft'])('STORY-075 %s goes the other way, from the first to the last', (key) => {
    const g = group('caregiver');
    for (const next of ['viewer', 'member', 'caregiver']) {
      g.press(key);
      expect([g.focused(), g.checked()]).toEqual([next, next]);
    }
  });
  it('STORY-075 nothing chosen: one Tab stop, on the first', () => {
    const g = group(null);
    expect(g.tabStops()).toEqual(['caregiver']);
    g.press('ArrowDown');
    expect([g.focused(), g.picked]).toEqual(['member', ['member']]);
  });
});
