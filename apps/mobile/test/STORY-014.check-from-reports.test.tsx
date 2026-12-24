// STORY-014 (developer mount tests; design rule in docs/design/contracts/S5-B9.md): the ways from Reports into Values to check on Android. "Check values" on the report and "<n> to check"
// on a row only for someone who can answer the check; everybody else reads "Values waiting". The real ReportsContent, ReportHost and screens run; the app has no renderer, so the
// host's own hooks are plain cells. Synthetic data only.
import { createElement, type ReactElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';

const h = vi.hoisted(() => ({ on: false, at: 0, cells: [] as { v?: unknown; deps?: unknown[] | undefined }[], effects: [] as (() => void)[], press: new Map<string, () => void>(), opened: [] as string[][] }));
const state = vi.hoisted(() => {
  const row = (id: string, profileId: string) => ({ id, profileId, typeKey: 'lab_report', documentDate: '2026-06-14', lab: null, handwritten: false, counts: { read: 2, checked: 0, waiting: 2, out: 0, outHigh: 0, outLow: 0 } });
  const rows = [row('mine', 'p1'), row('theirs', 'p2')];
  return { status: 'ready', rows, groups: [{ year: '2026', docs: rows }], count: null, years: ['2026'], hasMore: false, older: 'idle', focus: { seq: 0, target: null } };
});
vi.mock('react', async (original) => {
  const real = await original<typeof import('react')>();
  const changed = (prev: unknown[] | undefined, next: unknown[] | undefined) => !prev || !next || next.some((d, n) => !Object.is(d, prev[n]));
  return {
    ...real,
    useState: ((init: unknown) => { if (!h.on) return real.useState(init); const c = (h.cells[h.at++] ??= { v: typeof init === 'function' ? (init as () => unknown)() : init }); return [c.v, (n: unknown) => { c.v = n; }]; }) as typeof real.useState,
    useRef: ((init: unknown) => (h.on ? (h.cells[h.at++] ??= { v: { current: init } }).v : real.useRef(init))) as typeof real.useRef,
    useMemo: ((make: () => unknown, deps: unknown[]) => { if (!h.on) return real.useMemo(make, deps); const i = h.at++; if (changed(h.cells[i]?.deps, deps)) h.cells[i] = { v: make(), deps }; return h.cells[i]!.v; }) as typeof real.useMemo,
    useEffect: ((fn: () => void, deps?: unknown[]) => { if (!h.on) { real.useEffect(fn, deps); return; } const i = h.at++; if (!h.cells[i] || changed(h.cells[i]!.deps, deps)) h.effects.push(fn); h.cells[i] = { deps }; }) as typeof real.useEffect,
    useSyncExternalStore: ((s: never, get: () => unknown, server?: never) => (h.on ? get() : real.useSyncExternalStore(s, get, server))) as typeof real.useSyncExternalStore,
  };
});
vi.mock('react-native', async () => {
  const { reactNativeStub } = await import('./helpers/rn-stub.tsx');
  const Host = reactNativeStub.Pressable as (p: Record<string, unknown>) => ReactNode;
  const Pressable = (p: Record<string, unknown> & { testID?: string; onPress?: () => void }) => { if (p.testID && p.onPress) h.press.set(p.testID, p.onPress); return createElement(Host as never, p); };
  return new Proxy(reactNativeStub, { get: (t, k: string) => (k === 'Pressable' ? Pressable : t[k]) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
vi.mock('../src/person/usePersonChoice.ts', () => ({ usePersonChoice: () => ({ status: 'ready', people: [{ id: 'p1', name: 'Asha Synthetic', isYou: true }, { id: 'p2', name: 'Ravi Synthetic', isYou: false }] }) }));
vi.mock('../src/reports/hooks.ts', async (original) => ({ ...(await original<typeof import('../src/reports/hooks.ts')>()), useReportsList: () => ({ subscribe: () => () => {}, state: () => state, load: async () => {}, retry: async () => {} }) }));
vi.mock('../src/review/index.ts', async (original) => ({ ...(await original<typeof import('../src/review/index.ts')>()), openValuesToCheck: (...a: string[]) => { h.opened.push(a); } }));
const { ReportsContent } = await import('../src/reports/ReportsTab.tsx');
const { ReportHost } = await import('../src/reports/ReportHost.tsx');
const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');
const { View } = await import('react-native');
const { clearReviewAccess } = await import('../src/review/access.ts');

type Role = 'owner' | 'caregiver' | 'member' | 'viewer';
const i18n = createI18n({ locale: 'en-IN' }).instance;
const draw = (node: ReactNode) => renderToString(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>);

function chips(role: Role) {
  const html = draw(<ReportsContent api={{} as never} token={async () => null} online choice={{ resolve: () => ({ everyone: true, personId: null }) } as never} role={role} onOpenReport={() => {}} frame="scroll" />);
  return Object.fromEntries(['mine', 'theirs'].map((id) => [id, text(byId(html, `reports-row-waiting-${id}`)).match(/2 to check|Values waiting/)?.[0]]));
}

async function report(role: Role, person: 'p1' | 'p2', status = 'pending') {
  const tables: Record<string, unknown[]> = {
    documents: [{ id: 'd1', profile_id: person, uploaded_by: 'a1', doc_type: 'lab_report', doc_date: '2026-06-14', lab_or_hospital: null, doctor: null, labels: [], is_handwritten: false, page_count: 1, removed_page_count: 0, mime_type: 'application/pdf', created_at: '2026-06-15T10:00:00Z', deleted_at: null, encryption_version: 0 }],
    lab_values: [{ document_id: 'd1', verification_status: status, flag: null, value_original: '142', value_normalised: 142, ref_low: 0, ref_high: 100, ref_range_text: null, marker_code: 'LDL', unit_normalised: 'mg/dL' }],
    memberships: [{ account_id: 'a1', group_id: 'g1', role, own_profile_id: 'p1' }],
    profiles: [{ id: 'p1', full_name: 'Asha Synthetic', date_of_birth: '1960-01-01', account_id: 'a1' }, { id: 'p2', full_name: 'Ravi Synthetic', date_of_birth: '1962-01-01', account_id: null }],
  };
  const fetchFn = (async (input: string | URL | Request) => new Response(JSON.stringify(tables[new URL(String(input)).pathname.split('/').pop()!] ?? []), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
  const api = createFamilyApi({ url: 'https://synthetic.invalid', publishableKey: 'synthetic', fetchFn });
  const token = async () => `x.${btoa(JSON.stringify({ sub: 'a1' }))}.y`;
  const props = { documentId: 'd1', api, token, online: true, onBack: () => {} };
  const render = () => {
    h.at = 0; h.on = true;
    const element = ReportHost(props) as ReactElement;
    h.on = false;
    for (const run of h.effects.splice(0)) run();
    return draw(element);
  };
  render();
  await vi.waitFor(() => expect(render()).toContain('data-testid="report-title"'));
  for (let i = 0; i < 10; i++) { await new Promise((r) => setTimeout(r, 0)); render(); }
  h.press.clear();
  return render();
}

describe('STORY-014 the ways from Reports into Values to check (Android)', () => {
  beforeEach(() => { h.on = false; h.cells.length = 0; h.effects.length = 0; h.press.clear(); h.opened.length = 0; clearReviewAccess(); });

  for (const role of ['owner', 'caregiver'] as const) it(`STORY-014 AC-7 the list, ${role}: "2 to check" on every person`, () => expect(chips(role)).toEqual({ mine: '2 to check', theirs: '2 to check' }));
  it('STORY-014 AC-7 the list, member: "2 to check" on their own, "Values waiting" on another person', () => expect(chips('member')).toEqual({ mine: '2 to check', theirs: 'Values waiting' }));
  it('STORY-014 AC-7 the list, viewer: "Values waiting" everywhere', () => expect(chips('viewer')).toEqual({ mine: 'Values waiting', theirs: 'Values waiting' }));

  for (const [role, person] of [['owner', 'p2'], ['caregiver', 'p2'], ['member', 'p1']] as const) {
    it(`STORY-014 "Check values" for ${role} on ${person} opens Values to check for that person at that report`, async () => {
      expect(await report(role, person)).toContain('data-testid="report-check"');
      h.press.get('report-check')!();
      expect(h.opened).toEqual([[person, 'd1']]);
    });
  }
  it('STORY-014 AC-7 no "Check values" when the report\'s own fresh read says the role may no longer change it (the kept role is older)', async () => {
    expect(await report('owner', 'p2')).toContain('data-testid="report-check"');
    h.cells.length = 0; h.effects.length = 0;
    expect(await report('viewer', 'p2')).not.toContain('report-check');
  });

  it('STORY-014 "Check values" stands directly under the values line, before the list, whatever the list is doing', () => {
    const view = { id: 'd1', type: 'lab_report', documentDate: '2026-06-14', lab: null, doctor: null, personName: 'Asha Synthetic', adder: { kind: 'you' as const }, addedOn: '2026-06-15', pages: 1, removedPages: 0, labels: [], handwritten: false, values: { read: 2, checked: 0, waiting: 2 } };
    for (const id of ['report-values', 'report-values-loading', 'report-values-error']) {
      const out = draw(<ReportScreen report={view} online onBack={() => {}} onRetry={() => {}} status="idle" onCheck={() => {}} values={(line) => <>{line}<View testID={id} /></>} />);
      const at = (testid: string) => out.indexOf(`data-testid="${testid}"`);
      expect(at('report-check')).toBeGreaterThan(at('report-values-line'));
      expect(at('report-check')).toBeLessThan(at(id));
    }
  });

  for (const [role, person, status] of [['viewer', 'p1', 'pending'], ['member', 'p2', 'pending'], ['owner', 'p1', 'confirmed']] as const) {
    it(`STORY-014 AC-7 no "Check values" for ${role} on ${person} with a ${status} value`, async () => {
      expect(await report(role, person, status)).not.toContain('report-check');
    });
  }
});
