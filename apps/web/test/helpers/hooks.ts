// A tiny hook runner for tests without a DOM (the repo has no jsdom): `react`'s hooks are replaced by plain cells, the component function is called directly, and the element
// tree it returns is searched by test id so handlers can be called as the browser would. Effects run after each render when their inputs changed. Only for components that use
// useState, useRef and useEffect and nothing else from react. The same file is in apps/mobile/test/helpers/hooks.ts.
type Cell = { v: unknown; deps?: unknown[] };
const cells: Cell[] = [];
let at = 0;
let pending: (() => void)[] = [];
export const fakeRoot = { calls: [] as string[], focused: [] as string[], querySelector(sel: string) { fakeRoot.calls.push(sel); return { focus: () => fakeRoot.focused.push(sel) }; } };

export function mockReact<T extends object>(real: T): T {
  return {
    ...real,
    useState: (init: unknown) => {
      const i = at++;
      cells[i] ??= { v: typeof init === 'function' ? (init as () => unknown)() : init };
      const cell = cells[i]!;
      return [cell.v, (n: unknown) => { cell.v = typeof n === 'function' ? (n as (x: unknown) => unknown)(cell.v) : n; }];
    },
    useRef: (init?: unknown) => { const i = at++; cells[i] ??= { v: { current: init ?? fakeRoot } }; return cells[i]!.v; },
    useEffect: (fn: () => void, deps?: unknown[]) => {
      const i = at++;
      const prev = cells[i];
      if (!prev || !deps || deps.some((d, n) => !Object.is(d, prev.deps?.[n]))) pending.push(fn);
      cells[i] = { v: undefined, deps };
    },
  } as T;
}
type El = { props?: { children?: unknown; [k: string]: unknown } } | null;
/** Calls the component, then runs the effects it asked for. Resets nothing between calls except the hook position. */
export function render<P>(component: (p: P) => unknown, props: P): unknown {
  at = 0; pending = [];
  const tree = component(props);
  const run = pending; pending = [];
  for (const fn of run) fn();
  return tree;
}
export const reset = () => { cells.length = 0; at = 0; pending = []; fakeRoot.calls.length = 0; fakeRoot.focused.length = 0; };
export function find(node: unknown, testId: string, key = 'data-testid'): { props: Record<string, unknown> } | null {
  if (node === null || typeof node !== 'object') return null;
  if (Array.isArray(node)) { for (const n of node) { const f = find(n, testId, key); if (f) return f; } return null; }
  const el = node as El;
  if (el?.props?.[key] === testId) return el as { props: Record<string, unknown> };
  return find(el?.props?.children, testId, key);
}
