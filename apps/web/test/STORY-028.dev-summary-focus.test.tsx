// STORY-028 (developer tests, web): focus does not fall to the page body when the element that had it goes away, after Retry or when a new read moves or removes a card. The region is run with
// plain cells in place of React's hooks and a stand-in for the few DOM calls (no DOM in this repo's unit tests).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SummaryView } from '@fhr/core';
import { content, high } from './helpers/summary-fixtures.ts';

const hooks = vi.hoisted(() => ({ list: [] as unknown[], at: 0, effects: [] as (() => void)[] }));
const memo = <T,>(make: () => T, deps: unknown[]): T => {
  const i = hooks.at++;
  const prev = hooks.list[i] as { v: T; deps: unknown[] } | undefined;
  if (prev && deps.every((d, n) => Object.is(d, prev.deps[n]))) return prev.v;
  const v = make(); hooks.list[i] = { v, deps }; return v;
};
const effect = (fn: () => void, deps: unknown[]) => { let ran = true; memo(() => { ran = false; return 0; }, deps); if (!ran) hooks.effects.push(fn); };
vi.mock('react', async (real) => ({
  ...(await real<typeof import('react')>()),
  useState: (init: unknown) => { const cell = memo(() => ({ v: typeof init === 'function' ? (init as () => unknown)() : init }), []); return [cell.v, (n: unknown) => { cell.v = n; }]; },
  useRef: (init: unknown) => memo(() => ({ current: init }), []),
  useEffect: effect,
  useLayoutEffect: effect,
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');

type El = { props: Record<string, unknown> & { children?: unknown } };
const find = (node: unknown, id: string): El | null => {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) return node.reduce<El | null>((f, n) => f ?? find(n, id), null);
  const el = node as El;
  return el.props?.['data-testid'] === id ? el : find(el.props?.children, id);
};

/** The elements "in the DOM", by selector; focusing one makes it the active element. */
const body = { name: 'body' };
let active: unknown = body;
let nodes: Record<string, { tagName: string; tabIndex?: number; focus: () => void; hasAttribute: () => boolean }> = {};
const dom = (...selectors: string[]) => {
  nodes = Object.fromEntries(selectors.map((s) => { const n = { tagName: s.includes('retry') ? 'BUTTON' : 'DIV', focus: () => { active = n; focused.push(s); }, hasAttribute: () => false }; return [s, n]; }));
  active = body; // what had focus is gone
};
const focused: string[] = [];
const root = { querySelector: (sel: string) => nodes[sel] ?? null };
const onRetry = vi.fn();
function draw(view: SummaryView) {
  hooks.at = 0; hooks.effects = [];
  const tree = SummaryRegion({ view, onRetry }) as unknown as El;
  (tree.props.ref as { current: unknown } | undefined ?? { current: null }).current = root;
  for (const e of hooks.effects.splice(0)) e();
  return tree;
}
const RETRY = '[data-testid="summary-retry"]';
const press = (tree: El) => (find(tree, 'summary-retry')!.props.onClick as () => void)();

beforeEach(() => { hooks.list = []; focused.length = 0; active = body; nodes = {}; vi.stubGlobal('document', { get activeElement() { return active; }, body }); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('STORY-028 Retry by keyboard never leaves focus on the page body (web)', () => {
  it('STORY-028 focus goes to the loading line, then to the heading of the values', () => {
    press(draw({ kind: 'error' }));
    expect(onRetry).toHaveBeenCalled();
    dom('h2, p'); draw({ kind: 'loading' });
    expect(focused).toEqual(['h2, p']);
    dom('h2, p'); draw(content([high('K', '6.1', '2026-03-01', 'mmol/L')]));
    expect(focused).toEqual(['h2, p', 'h2, p']);
  });
  it('STORY-028 when it fails again focus goes back to Try again', () => {
    press(draw({ kind: 'error' }));
    dom('h2, p'); draw({ kind: 'loading' });
    dom(RETRY, 'h2, p'); draw({ kind: 'error' });
    expect(focused.at(-1)).toBe(RETRY);
  });
  it('STORY-028 a person who has moved on while it loaded is left where they are', () => {
    press(draw({ kind: 'error' }));
    dom('h2, p'); draw({ kind: 'loading' });
    dom('h2, p'); active = { name: 'elsewhere' }; focused.length = 0;
    draw({ kind: 'empty' });
    expect(focused).toEqual([]);
  });
  it('STORY-028 a summary that loads with no Retry press takes no focus', () => {
    dom('h2, p'); draw({ kind: 'loading' });
    dom('h2, p'); draw({ kind: 'empty' });
    expect(focused).toEqual([]);
  });
});

describe('STORY-028 a new read keeps focus on the same card (web)', () => {
  const CARD = '[data-testid="summary-card-K"]';
  const views = () => [content([high('K', '6.1', '2026-03-01', 'mmol/L')]), content([high('K', '7.3', '2026-04-01', 'mmol/L')])] as const;
  const events = (tree: El) => tree.props as unknown as { onFocus: (e: unknown) => void; onBlur: (e: unknown) => void };
  const focusCard = (tree: El) => events(tree).onFocus({ target: { getAttribute: () => 'summary-card-K' } });
  it('STORY-028 the card is replaced on screen: the new one is focused', () => {
    const [a, b] = views();
    focusCard(draw(a));
    dom(CARD, 'h2, p'); draw(b);
    expect(focused).toEqual([CARD]);
  });
  it('STORY-028 the card is gone: focus stays in the summary', () => {
    const [a] = views();
    focusCard(draw(a));
    dom('h2, p'); draw({ kind: 'empty' });
    expect(focused).toEqual(['h2, p']);
  });
  it('STORY-028 focus that had already left the summary is not pulled back', () => {
    const [a, b] = views();
    const tree = draw(a);
    focusCard(tree);
    events(tree).onBlur({ currentTarget: { contains: () => false }, relatedTarget: null });
    dom(CARD, 'h2, p'); draw(b);
    expect(focused).toEqual([]);
  });
});
