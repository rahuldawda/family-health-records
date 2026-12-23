// STORY-057 AC-6, security review of #113 (L3, M1): "Download file" on the web. No tab is opened: the file is saved from this page; an answer after the screen closed is ignored.
// The real ReportHost and controller run; the app has no DOM in tests, so the hooks are plain cells. Synthetic data only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '@fhr/core';

const h = vi.hoisted(() => ({ at: 0, cells: [] as { v?: unknown; deps?: unknown[] | undefined; clean?: unknown }[], effects: [] as (() => void)[] }));
vi.mock('react', async (original) => {
  const changed = (prev: unknown[] | undefined, next: unknown[] | undefined) => !prev || !next || next.some((d, n) => !Object.is(d, prev[n]));
  return {
    ...(await original<typeof import('react')>()),
    useRef: (init: unknown) => (h.cells[h.at++] ??= { v: { current: init } }).v,
    useState: (init: unknown) => { const cell = (h.cells[h.at++] ??= { v: typeof init === 'function' ? (init as () => unknown)() : init }); return [cell.v, (next: unknown) => { cell.v = next; }]; },
    useMemo: (make: () => unknown, deps: unknown[]) => { const i = h.at++; if (changed(h.cells[i]?.deps, deps)) h.cells[i] = { v: make(), deps }; return h.cells[i]!.v; },
    useEffect: (fn: () => unknown, deps?: unknown[]) => { const i = h.at++; const c = h.cells[i]; if (!c || changed(c.deps, deps)) h.effects.push(() => { h.cells[i]!.clean = fn(); }); h.cells[i] = { deps, clean: c?.clean }; },
    useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  };
});
const { ReportHost } = await import('../src/reports/ReportHost.tsx');

const LINK = 'https://synthetic.invalid/signed-file';
async function screen(gone = false, sign = 200) {
  const requests: string[] = [];
  let release: () => void = () => {};
  const held = new Promise<void>((r) => { release = r; });
  const saved: { href: string; rel: string }[] = [];
  const openWindow = vi.fn(() => null);
  vi.stubGlobal('window', { open: openWindow });
  vi.stubGlobal('document', { createElement: () => { const a = { href: '', rel: '', click: () => saved.push({ href: a.href, rel: a.rel }) }; return a; } });
  const tables: Record<string, unknown[]> = {
    documents: gone ? [] : [{ id: 'd1', profile_id: 'p1', doc_type: 'lab_report', doc_date: '2026-06-14', created_at: '2026-06-15T10:00:00Z', mime_type: 'application/pdf', encryption_version: 0 }],
    memberships: [{ account_id: 'a1', group_id: 'g1', role: 'owner', own_profile_id: 'p1' }], profiles: [{ id: 'p1', full_name: 'Asha Synthetic', date_of_birth: '1960-01-01', account_id: 'a1' }], lab_values: [],
  };
  const fetchFn = (async (input: string | URL | Request) => {
    const path = new URL(String(input)).pathname;
    requests.push(path);
    if (path.endsWith('/sign-download')) { await held; return new Response(JSON.stringify(sign === 200 ? { url: LINK } : {}), { status: sign }); }
    return new Response(JSON.stringify(tables[path.split('/').pop()!] ?? []), { status: 200 });
  }) as typeof fetch;
  const api = createFamilyApi({ url: 'https://synthetic.invalid', publishableKey: 'synthetic', fetchFn });
  const onGone = vi.fn();
  const props = { documentId: 'd1', api, token: async () => `x.${btoa(JSON.stringify({ sub: 'a1' }))}.y`, online: true, look: 'standard' as const, onGone };
  const render = () => { h.at = 0; const el = ReportHost(props) as unknown as { props: { status: string; onOpen: () => void } }; for (const run of h.effects.splice(0)) run(); return el.props; };
  render();
  await vi.waitFor(() => expect(render().status).toBe(gone ? 'gone' : 'idle'));
  const signs = () => requests.filter((r) => r.endsWith('/sign-download')).length;
  const unmount = () => { for (const c of h.cells) if (typeof c?.clean === 'function') (c.clean as () => void)(); };
  return { render, release, signs, saved, unmount, onGone, openWindow };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('STORY-057 AC-6 "Download file" on the web', () => {
  beforeEach(() => { h.cells.length = 0; h.effects.length = 0; });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('STORY-057 AC-6 the file is saved from this page with no tab, one link for two presses, and then "started" shows', async () => {
    const t = await screen();
    t.render().onOpen();
    t.render().onOpen();
    expect(t.render().status).toBe('opening');
    t.release();
    await vi.waitFor(() => expect(t.render().status).toBe('openStarted'));
    expect(t.saved).toEqual([{ href: LINK, rel: 'noreferrer' }]);
    expect(t.signs()).toBe(1);
    expect(t.openWindow).not.toHaveBeenCalled();
  });

  it('STORY-057 AC-6 a failed link saves nothing and shows the failure sentence', async () => {
    const t = await screen(false, 500);
    t.render().onOpen();
    t.release();
    await vi.waitFor(() => expect(t.render().status).toBe('openError'));
    expect(t.saved).toEqual([]);
  });

  it('STORY-057 AC-6 an answer that arrives after the screen closed saves nothing', async () => {
    const t = await screen();
    t.render().onOpen();
    await settle();
    t.unmount();
    t.release();
    await settle();
    await settle();
    expect(t.saved).toEqual([]);
  });

  it('STORY-025 AC-5 a report that is gone tells the app, which drops it from the kept list', async () => {
    const t = await screen(true);
    t.render();
    expect(t.onGone).toHaveBeenCalledWith('d1');
  });
});
