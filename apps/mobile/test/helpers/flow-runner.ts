// Drives a flow component (useState, useReducer, useRef, useCallback, useEffect, useSyncExternalStore) without a DOM: the hooks are plain cells, the component is called directly until nothing changes, and the element
// tree it returns is searched by component name so its handlers can be called. Child components are not rendered. The same file is in apps/web/test/helpers/flow-runner.ts.
type Cell = { v?: unknown; deps?: unknown[] };
export function flowRunner() {
  let cells: Cell[] = [];
  let at = 0;
  let dirty = false;
  let effects: (() => unknown)[] = [];
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const state = (initial: () => unknown, next: (now: unknown, sent: unknown) => unknown) => {
    const i = at++;
    const cell = (cells[i] ??= { v: initial() });
    return [cell.v, (sent: unknown) => { const v = next(cell.v, sent); if (!Object.is(v, cell.v)) { cell.v = v; dirty = true; } }];
  };
  const hooks = {
    useState: (init: unknown) => state(() => (typeof init === 'function' ? (init as () => unknown)() : init), (now, sent) => (typeof sent === 'function' ? (sent as (x: unknown) => unknown)(now) : sent)),
    useReducer: (reduce: (s: unknown, a: unknown) => unknown, init: unknown) => state(() => init, reduce),
    useRef: (init: unknown) => { const i = at++; return (cells[i] ??= { v: { current: init } }).v; },
    useSyncExternalStore: (subscribe: (l: () => void) => unknown, get: () => unknown) => { const i = at++; if (!cells[i]) { cells[i] = { v: true }; subscribe(() => { dirty = true; }); } return get(); },
    useCallback: (fn: unknown, deps: unknown[]) => { const i = at++; if (!cells[i] || !same(cells[i]!.deps, deps)) cells[i] = { v: fn, deps }; return cells[i]!.v; },
    useEffect: (fn: () => unknown, deps?: unknown[]) => { const i = at++; if (!cells[i] || !same(cells[i]!.deps, deps)) effects.push(fn); cells[i] = { deps }; },
  };
  return {
    hooks,
    /** A new mount: every cell is forgotten. */
    reset: () => { cells = []; },
    async settle<P>(component: (p: P) => unknown, props: P): Promise<unknown> {
      for (let pass = 0; pass < 40; pass++) {
        at = 0; dirty = false; effects = [];
        const tree = component(props);
        for (const fn of effects) fn();
        await new Promise((r) => setTimeout(r, 0));
        if (!dirty) return tree;
      }
      throw new Error('did not settle');
    },
  };
}
export interface Found { props: Record<string, any> }
/** Every element of the named component, in the tree's children and footers. */
export function all(node: unknown, name: string): Found[] {
  if (Array.isArray(node)) return node.flatMap((n) => all(n, name));
  if (node === null || typeof node !== 'object') return [];
  const el = node as { type?: unknown; props?: Record<string, unknown> };
  const type = el.type as { name?: string; displayName?: string } | string | undefined;
  const own = typeof type === 'string' ? type : type?.displayName ?? type?.name;
  return [...(own === name ? [el as Found] : []), ...all(el.props?.['children'], name), ...all(el.props?.['footer'], name)];
}
