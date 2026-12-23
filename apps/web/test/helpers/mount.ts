// Drives a component without a DOM, like flow-runner, and also runs the effect clean-ups when it is taken off the screen. The same file is in apps/mobile and apps/web.
type Cell = { v?: unknown; deps?: unknown[]; clean?: unknown };
export function mounter() {
  let cells: Cell[] = [];
  let at = 0;
  let dirty = false;
  let effects: (() => void)[] = [];
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const state = (initial: () => unknown) => {
    const i = at++;
    const cell = (cells[i] ??= { v: initial() });
    return [cell.v, (sent: unknown) => { const v = typeof sent === 'function' ? (sent as (x: unknown) => unknown)(cell.v) : sent; if (!Object.is(v, cell.v)) { cell.v = v; dirty = true; } }];
  };
  const hooks = {
    useState: (init: unknown) => state(() => (typeof init === 'function' ? (init as () => unknown)() : init)),
    useRef: (init: unknown) => { const i = at++; return (cells[i] ??= { v: { current: init } }).v; },
    useCallback: (fn: unknown, deps: unknown[]) => { const i = at++; if (!cells[i] || !same(cells[i]!.deps, deps)) cells[i] = { v: fn, deps }; return cells[i]!.v; },
    useEffect: (fn: () => unknown, deps?: unknown[]) => {
      const i = at++;
      const was = cells[i];
      if (was && same(was.deps, deps)) return;
      const cell: Cell = { deps };
      cells[i] = cell;
      effects.push(() => { if (typeof was?.clean === 'function') (was.clean as () => void)(); cell.clean = fn(); });
    },
  };
  return {
    hooks,
    reset: () => { cells = []; },
    unmount: () => { for (const c of cells) if (typeof c.clean === 'function') (c.clean as () => void)(); cells = []; },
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
/** Every element of the named component, in the tree's children and footers. */
export function all(node: unknown, name: string): { props: Record<string, any> }[] {
  if (Array.isArray(node)) return node.flatMap((n) => all(n, name));
  if (node === null || typeof node !== 'object') return [];
  const el = node as { type?: unknown; props?: Record<string, unknown> };
  const type = el.type as { name?: string } | string | undefined;
  const own = typeof type === 'string' ? type : type?.name;
  return [...(own === name ? [el as { props: Record<string, any> }] : []), ...all(el.props?.['children'], name), ...all(el.props?.['footer'], name)];
}
