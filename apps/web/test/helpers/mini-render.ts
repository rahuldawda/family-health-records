// A small renderer for tests without a DOM (the repo has no jsdom): runs a whole component tree with its state, effects and context, so what one component tells another can be checked after async work.
// The test file replaces React's hooks with `hooks` (vi.mock('react')). The same file is in apps/web/test/helpers and apps/mobile/test/helpers.
import type { ReactElement, ReactNode } from 'react';

type Cell = { v?: unknown; deps?: unknown[] | undefined };
const cells = new Map<string, Cell[]>();
const ctx = new Map<unknown, unknown>();
const effects: (() => void)[] = [];
let path = '';
let at = 0;
let dirty = false;
const cell = (init: () => Cell): Cell => { const list = cells.get(path) ?? []; cells.set(path, list); return (list[at++] ??= init()); };
const changed = (a: unknown[] | undefined, b: unknown[] | undefined) => !a || !b || a.some((x, i) => !Object.is(x, b[i]));

export const hooks = {
  useState: (init: unknown) => {
    const c = cell(() => ({ v: typeof init === 'function' ? (init as () => unknown)() : init }));
    return [c.v, (n: unknown) => { const next = typeof n === 'function' ? (n as (x: unknown) => unknown)(c.v) : n; if (!Object.is(next, c.v)) { c.v = next; dirty = true; } }];
  },
  useRef: (init: unknown) => cell(() => ({ v: { current: init } })).v,
  useMemo: (make: () => unknown, deps?: unknown[]) => { const c = cell(() => ({})); if (changed(c.deps, deps)) { c.v = make(); c.deps = deps; } return c.v; },
  useCallback: (fn: unknown, deps?: unknown[]) => hooks.useMemo(() => fn, deps),
  useContext: (c: { _currentValue: unknown }) => (ctx.has(c) ? ctx.get(c) : c._currentValue),
  useSyncExternalStore: (subscribe: (on: () => void) => unknown, get: () => unknown) => { cell(() => ({ v: subscribe(() => { dirty = true; }) })); return get(); },
  useEffect: (fn: () => void, deps?: unknown[]) => { const c = cell(() => ({})); if (changed(c.deps, deps)) effects.push(fn); c.deps = deps; },
};

export interface Node { type: string; props: Record<string, unknown>; children: (Node | string)[] }
function walk(el: ReactNode, at_: string): (Node | string)[] {
  if (typeof el === 'string' || typeof el === 'number') return [String(el)];
  if (el === null || typeof el !== 'object') return [];
  if (Array.isArray(el)) return el.flatMap((x, i) => walk(x, `${at_}.${(x as ReactElement | null)?.key ?? i}`));
  const { type, props } = el as ReactElement<Record<string, any>>;
  const t = type as any;
  // the type is part of the place, as in React: another element in the same place starts everything inside it anew
  if (typeof t === 'string') return [{ type: t, props, children: walk(props.children as ReactNode, `${at_}<${t}>`) }];
  if (typeof t === 'symbol') return walk(props.children as ReactNode, `${at_}>`);
  if (t.$$typeof === Symbol.for('react.context')) {
    const had = ctx.has(t); const old = ctx.get(t); ctx.set(t, props.value);
    const out = walk(props.children as ReactNode, `${at_}>`);
    if (had) ctx.set(t, old); else ctx.delete(t);
    return out;
  }
  const mine = `${at_}/${t.displayName ?? t.name}`;
  path = mine; at = 0;
  const out = typeof t === 'function' ? t(props) : t.render(props, props.ref ?? null);
  return walk(out as ReactNode, mine);
}

/** Renders `root` until nothing changes any more, letting promises (the fake server) answer in between. */
export async function renderSettled(root: ReactElement): Promise<(Node | string)[]> {
  let tree: (Node | string)[] = [];
  for (let i = 0; i < 20; i++) {
    dirty = false; tree = walk(root, 'root');
    for (const f of effects.splice(0)) f();
    await new Promise((done) => setTimeout(done, 0));
    if (!dirty && !effects.length) return tree;
  }
  return tree;
}
export const resetRender = (): void => { cells.clear(); ctx.clear(); effects.length = 0; };
/** Forgets every component under `name`, as React does when it takes them off the screen: their effects run again when they are next drawn. */
export const unmount = (name: string): void => { for (const k of [...cells.keys()]) if (k.includes(`/${name}`)) cells.delete(k); };
export function byTestId(nodes: (Node | string)[], id: string): Node | null {
  for (const n of nodes) { if (typeof n === 'string') continue; if (n.props['data-testid'] === id || n.props.testID === id) return n; const f = byTestId(n.children, id); if (f) return f; }
  return null;
}
export const textOf = (nodes: (Node | string)[]): string => nodes.map((n) => (typeof n === 'string' ? n : textOf(n.children))).join(' ');
