// STORY-075 AC-6 (web components are reachable by keyboard): in the shared radio rows the arrow keys walk through every choice and wrap, with one Tab stop for the group (WAI-ARIA radio group). Synthetic data only.
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { RadioRows } from '../src/RadioRows.tsx';
import { RoleSheet } from '../src/RoleSheet.tsx';

vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useRef: (init: unknown) => ({ current: init }), useEffect: () => {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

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

/** The role sheet as drawn, its radio rows drawn too. `onPick` is what sends the request and closes the sheet (FamilyFlow). */
const find = (n: ReactNode, type: unknown): El | null => (Array.isArray(n) ? n.reduce<El | null>((a, x) => a ?? find(x, type), null) : isValidElement(n) ? ((n as El).type === type ? (n as El) : find((n as El).props['children'], type)) : null);

describe('STORY-075 on the role sheet, where a choice applies at once, the arrow keys only move focus', () => {
  function sheet() {
    const sent: string[] = [];
    let focused = 0;
    const nodes = [0, 1, 2].map((i) => ({ tabIndex: i === 0 ? 0 : -1, focus: () => { focused = i; } }));
    const rows = () => radios(RadioRows(find(RoleSheet({ name: 'Asha', current: 'caregiver', onPick: (r) => sent.push(r), onClose() {} }), RadioRows)!.props as never));
    const press = (key: string) => rows()[focused]!.props['onKeyDown']({ key, preventDefault() {}, currentTarget: { parentElement: { querySelectorAll: () => nodes } } });
    return { sent, press, rows, focused: () => focused, stops: () => nodes.map((n) => n.tabIndex) };
  }
  it.each(['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'])('STORY-075 three times %s: round all three roles, nothing sent', (key) => {
    const g = sheet();
    const seen = [0, 1, 2].map(() => { g.press(key); return g.focused(); });
    expect(seen).toEqual(key === 'ArrowDown' || key === 'ArrowRight' ? [1, 2, 0] : [2, 1, 0]);
    expect(g.sent).toEqual([]);
  });
  it.each([' ', 'Enter'])('STORY-075 then "%s" applies the role with focus, once', (key) => {
    const g = sheet();
    g.press('ArrowDown'); g.press(key);
    expect(g.sent).toEqual(['member']);
  });
  it('STORY-075 a press on a row applies it, as before', () => {
    const g = sheet();
    g.rows()[2]!.props['onClick']();
    expect(g.sent).toEqual(['viewer']);
  });
  it('STORY-075 one Tab stop still, and it goes with the focus', () => {
    const g = sheet();
    g.press('ArrowUp');
    expect(g.stops()).toEqual([-1, -1, 0]);
  });
});
