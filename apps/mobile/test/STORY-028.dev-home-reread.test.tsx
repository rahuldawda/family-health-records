// STORY-028 (developer tests, Android): in Calm the provider stays mounted while the Home slot goes and comes with the tabs; coming back must read again. The real provider, controller and
// slot, run with plain cells in place of React's hooks (no DOM in this repo's unit tests); the region itself is not drawn, its `view` is what is checked.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SummaryReadResult, SummaryView } from '@fhr/core';
import { row } from './helpers/summary-fixtures.ts';

type Cells = { list: unknown[]; at: number };
const hooks = vi.hoisted(() => ({ cells: null as unknown as Cells, effects: [] as (() => void)[], context: null as unknown, person: 'p1' }));
const memo = <T,>(make: () => T, deps: unknown[]): T => {
  const i = hooks.cells.at++;
  const prev = hooks.cells.list[i] as { v: T; deps: unknown[] } | undefined;
  if (prev && deps.every((d, n) => Object.is(d, prev.deps[n]))) return prev.v;
  const v = make(); hooks.cells.list[i] = { v, deps }; return v;
};
vi.mock('react', async (real) => ({
  ...(await real<typeof import('react')>()),
  useMemo: (make: () => unknown, deps: unknown[]) => memo(make, deps),
  useState: (init: unknown) => { const cell = memo(() => ({ v: init }), []); return [cell.v, (n: unknown) => { cell.v = n; }]; },
  useEffect: (fn: () => void, deps: unknown[]) => { let ran = true; memo(() => { ran = false; return 0; }, deps); if (!ran) hooks.effects.push(fn); },
  useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  useContext: () => hooks.context,
}));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready' }) }));
vi.mock('../src/summary/SummaryRegion.tsx', () => ({ SummaryRegion: () => null }));
const { SummaryProvider } = await import('../src/summary/SummaryProvider.tsx');
const { SummarySlot } = await import('../src/home/SummarySlot.tsx');

type El = { type: (p: unknown) => El | null; props: Record<string, unknown> };
const run = (cells: Cells, fn: () => unknown): El => { hooks.cells = cells; cells.at = 0; hooks.effects = []; const out = fn(); for (const e of hooks.effects.splice(0)) e(); return out as El; };
const settle = async (): Promise<void> => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const ok = (value: string, o: { source_deleted?: boolean } = {}): SummaryReadResult => ({ ok: true, rows: [row({ value_original: value, value_normalised: Number(value), ...o })], pending: 0, reports: 1 });

function app() {
  const waits: Array<{ id: string; answer: (r: SummaryReadResult) => void }> = [];
  const read = (id: string) => new Promise<SummaryReadResult>((answer) => { waits.push({ id, answer }); });
  const choice = { resolve: () => ({ personId: hooks.person }) };
  const providerCells: Cells = { list: [], at: 0 };
  let slotCells: Cells | null = null;
  const drawn: SummaryView[] = [];
  /** One render pass: the provider, then the Home slot if Home is the tab (a fresh slot each time Home comes back). */
  const draw = (home: boolean): SummaryView | null => {
    const value = run(providerCells, () => (SummaryProvider as (p: unknown) => unknown)({ choice, read, family: {}, getToken: async () => null, online: true, children: null })).props.value;
    if (!home) { slotCells = null; return null; }
    slotCells ??= { list: [], at: 0 };
    hooks.context = value;
    const host = run({ list: [], at: 0 }, () => SummarySlot({ look: 'calm' }));
    const region = run(slotCells, () => host.type(host.props));
    const view = region?.props.view as SummaryView | undefined;
    if (view) drawn.push(view);
    return view ?? null;
  };
  return { waits, draw, drawn };
}
const text = (v: SummaryView | null): string => JSON.stringify(v);

describe('STORY-028 Calm Home reads again when the person comes back to it (Android)', () => {
  beforeEach(() => { hooks.person = 'p1'; });
  async function firstVisit() {
    const a = app();
    a.draw(true); a.draw(true);
    a.waits[0]!.answer(ok('130')); await settle();
    expect(text(a.draw(true))).toContain('"130"');
    return a;
  }
  it('STORY-028 opening Home the first time reads once', async () => {
    expect((await firstVisit()).waits).toHaveLength(1);
  });
  it('STORY-028 back on Home: the old values stay drawn while the new ones are read, then a trashed report says so', async () => {
    const a = await firstVisit();
    a.draw(false);
    a.drawn.length = 0;
    expect(text(a.draw(true))).toContain('"130"');
    expect(a.waits).toHaveLength(2);
    a.waits[1]!.answer(ok('130', { source_deleted: true })); await settle();
    expect(text(a.draw(true))).toContain('"sourceDeleted":true');
    expect(a.drawn.map((v) => v.kind)).toEqual(['content', 'content']);
  });
  it('STORY-028 values confirmed meanwhile appear on return', async () => {
    const a = await firstVisit();
    a.draw(false); a.draw(true);
    a.waits[1]!.answer(ok('142')); await settle();
    expect(text(a.draw(true))).toContain('"142"');
  });
  it('STORY-028 an older answer that arrives after another person was chosen is never drawn under that person', async () => {
    const a = await firstVisit();
    a.draw(false); a.draw(true);
    hooks.person = 'p2';
    a.draw(true);
    a.waits[1]!.answer(ok('999')); await settle();
    expect(a.draw(true)).toEqual({ kind: 'loading' });
    expect(a.waits.map((w) => w.id)).toEqual(['p1', 'p1', 'p2']);
  });
});
