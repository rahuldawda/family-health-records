// STORY-014 (developer mount tests, QA plan S5-A11 "The Check them lines"): the ways from Reports into Values to check. `report-check` on the report, "<n> to check" on the row (words only;
// design, DF-1), both only for someone who may answer. The real ReportHost and controller run; the app has no DOM in tests, so the hooks are plain cells. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi, type ReportRowView } from '@fhr/core';
import { createI18n } from '@fhr/i18n';

const h = vi.hoisted(() => ({ on: false, at: 0, cells: [] as { v?: unknown; deps?: unknown[] | undefined }[], effects: [] as (() => void)[] }));
vi.mock('react', async (original) => {
  const real = await original<typeof import('react')>();
  const changed = (prev: unknown[] | undefined, next: unknown[] | undefined) => !prev || !next || next.some((d, n) => !Object.is(d, prev[n]));
  return {
    ...real,
    useState: ((init: unknown) => { if (!h.on) return real.useState(init); const i = h.at++; h.cells[i] ??= { v: typeof init === 'function' ? (init as () => unknown)() : init }; return [h.cells[i]!.v, (n: unknown) => { h.cells[i]!.v = n; }]; }) as typeof real.useState,
    useRef: ((init: unknown) => (h.on ? (h.cells[h.at++] ??= { v: { current: init } }).v : real.useRef(init))) as typeof real.useRef,
    useMemo: ((make: () => unknown, deps: unknown[]) => { if (!h.on) return real.useMemo(make, deps); const i = h.at++; if (changed(h.cells[i]?.deps, deps)) h.cells[i] = { v: make(), deps }; return h.cells[i]!.v; }) as typeof real.useMemo,
    useEffect: ((fn: () => unknown, deps?: unknown[]) => { if (!h.on) { real.useEffect(fn as () => void, deps); return; } const i = h.at++; if (!h.cells[i] || changed(h.cells[i]!.deps, deps)) h.effects.push(() => { fn(); }); h.cells[i] = { deps }; }) as typeof real.useEffect,
    useSyncExternalStore: ((s: never, get: () => unknown, server?: never) => (h.on ? get() : real.useSyncExternalStore(s, get, server))) as typeof real.useSyncExternalStore,
  };
});
const { ReportHost } = await import('../src/reports/ReportHost.tsx');
const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');
const { StackedRow } = await import('../src/reports/ReportRow.tsx');
const { clearReviewAccess, closeReview, openValuesToCheck, reviewTarget } = await import('../src/review/access.ts');

const REPORT = { id: 'd1', profile_id: 'p2', doc_type: 'lab_report', doc_date: '2026-06-14', created_at: '2026-06-15T10:00:00Z', mime_type: 'application/pdf', encryption_version: 0 };
const value = (status: string) => ({ document_id: 'd1', verification_status: status, flag: null, value_original: '142', value_normalised: 142, ref_low: 0, ref_high: 100, ref_range_text: null, marker_code: 'LDL', unit_normalised: 'mg/dL' });

/** A browser history, enough for the router: a stack of paths and popstate. */
function browser(path: string) {
  const stack = [path]; let at = 0; const listeners = new Map<string, Set<() => void>>();
  const emit = (type: string) => { for (const l of [...(listeners.get(type) ?? [])]) l(); };
  vi.stubGlobal('location', { get pathname() { return stack[at]!; } });
  vi.stubGlobal('history', { pushState: (_s: unknown, _t: string, p: string) => { stack.splice(++at, stack.length, p); }, replaceState: (_s: unknown, _t: string, p: string) => { stack[at] = p; }, back: () => { if (at > 0) { at--; emit('popstate'); } } });
  vi.stubGlobal('window', { addEventListener: (t: string, l: () => void) => { (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(l); }, removeEventListener: (t: string, l: () => void) => listeners.get(t)?.delete(l), dispatchEvent: (e: Event) => { emit(e.type); return true; } });
  return { path: () => stack[at]! };
}

async function host(role: string, values: unknown[]) {
  const tables: Record<string, unknown[]> = {
    documents: [REPORT], lab_values: values,
    memberships: [{ account_id: 'a1', group_id: 'g1', role, own_profile_id: 'p1' }],
    profiles: [{ id: 'p1', full_name: 'Asha Synthetic', date_of_birth: '1960-01-01', account_id: 'a1' }, { id: 'p2', full_name: 'Ravi Synthetic', date_of_birth: '1962-01-01', account_id: null }],
  };
  const fetchFn = (async (input: string | URL | Request) => new Response(JSON.stringify(tables[new URL(String(input)).pathname.split('/').pop()!] ?? []), { status: 200 })) as typeof fetch;
  const api = createFamilyApi({ url: 'https://synthetic.invalid', publishableKey: 'synthetic', fetchFn });
  const token = async () => `x.${btoa(JSON.stringify({ sub: 'a1' }))}.y`;
  const props = { documentId: 'd1', api, token, online: true, look: 'standard' as const };
  h.on = true;
  const render = () => { h.at = 0; const el = ReportHost(props) as unknown as { props: { status: string; onCheck?: () => void } }; for (const run of h.effects.splice(0)) run(); return el.props; };
  render();
  await vi.waitFor(() => expect(render().status).toBe('idle'));
  for (let i = 0; i < 10; i++) { await new Promise((r) => setTimeout(r, 0)); render(); }
  return render;
}

const draw = (node: React.ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{node}</I18nextProvider>).replaceAll('<!-- -->', '');
const screen = { report: { id: 'd1', type: 'lab_report', documentDate: '2026-06-14', lab: null, doctor: null, personName: 'Asha Synthetic', adder: { kind: 'you' as const }, addedOn: '2026-06-15', pages: 1, removedPages: 0, labels: [], handwritten: false, values: { read: 2, checked: 0, waiting: 2 } }, onBack: () => {}, onOpen: () => {}, onRetry: () => {} };
const row = { id: 'd1', profileId: 'p1', typeKey: 'lab_report', documentDate: '2026-06-14', lab: null, handwritten: false, counts: { read: 2, checked: 0, waiting: 2, out: 0, outHigh: 0, outLow: 0 } } as unknown as ReportRowView;

describe('STORY-014 the ways from Reports into Values to check (web)', () => {
  beforeEach(() => { h.on = false; h.cells.length = 0; h.effects.length = 0; clearReviewAccess(); });
  afterEach(() => { h.on = false; vi.unstubAllGlobals(); });

  it('STORY-014 "Check values" is the one filled button, before "Download file"; without it "Download file" stays filled', () => {
    const with_ = draw(<ReportScreen {...screen} onCheck={() => {}} />);
    expect(with_).toMatch(/<button type="button" class="report-open" data-testid="report-check">Check values<\/button>/);
    expect(with_).toContain('class="report-open report-open--outlined" data-testid="report-open"');
    expect(with_.indexOf('report-check')).toBeLessThan(with_.indexOf('data-testid="report-open"'));
    const without = draw(<ReportScreen {...screen} />);
    expect(without).not.toContain('report-check');
    expect(without).toContain('class="report-open" data-testid="report-open"');
  });

  it('STORY-014 it opens Values to check for this report\'s person at this report, and closing comes back to the report', async () => {
    const b = browser('/reports/d1');
    const render = await host('owner', [value('pending')]);
    render().onCheck!();
    expect(b.path()).toBe('/values-to-check');
    expect(reviewTarget()).toEqual({ personId: 'p2', documentId: 'd1' });
    // a value opened, then moved on to the list: two review entries above the report
    history.pushState(null, '', '/values-to-check/v1');
    history.replaceState(null, '', '/values-to-check');
    closeReview();
    expect(b.path()).toBe('/reports/d1');
  });

  it('STORY-014 opened from anywhere else, leaving the review still goes Home', () => {
    const b = browser('/');
    openValuesToCheck('p1');
    closeReview();
    expect(b.path()).toBe('/');
  });

  it('STORY-014 AC-7 no "Check values" when the report\'s own fresh read says the role may no longer change it (the kept role is older)', async () => {
    browser('/reports/d1');
    const before = await host('owner', [value('pending')]);
    expect(before().onCheck).toBeDefined();
    h.cells.length = 0; h.effects.length = 0;
    const after = await host('viewer', [value('pending')]);
    expect(after().onCheck).toBeUndefined();
  });

  it('STORY-014 "Check values" stands directly under the values line, before the list, whatever the list is doing', () => {
    for (const listed of [<ul data-testid="report-values" />, <p data-testid="report-values-loading" />, <div data-testid="report-values-error" />]) {
      const out = draw(<ReportScreen {...screen} onCheck={() => {}} values={(line) => <section>{line}{listed}</section>} />);
      expect(out).toMatch(/data-testid="report-values-line">[^<]*<\/p><button type="button" class="report-open" data-testid="report-check">Check values<\/button><(ul|p|div) data-testid="report-values/);
    }
  });

  for (const [who, role, values] of [['a viewer', 'viewer', [value('pending')]], ['a member, on another person', 'member', [value('pending')]], ['anyone, with nothing waiting', 'owner', [value('confirmed')]]] as const) {
    it(`STORY-014 AC-7 no "Check values" for ${who}`, async () => {
      browser('/reports/d1');
      const render = await host(role, [...values]);
      expect(render().onCheck).toBeUndefined();
    });
  }

  it('STORY-014 the row says "2 to check" to someone who may answer, in its name too; others read "Values waiting"; the row stays one link', () => {
    const can = draw(<ul><StackedRow r={row} person={null} showPerson={false} canCheck /></ul>);
    expect(can).toContain('2 to check');
    expect(can).not.toContain('Values waiting');
    expect(can.match(/<a |<button/g)).toHaveLength(1);
    const cannot = draw(<ul><StackedRow r={row} person={null} showPerson={false} /></ul>);
    expect(cannot).toContain('Values waiting');
    expect(cannot).not.toContain('to check');
  });
});
