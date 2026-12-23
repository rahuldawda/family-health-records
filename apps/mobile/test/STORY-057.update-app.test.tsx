// STORY-057 AC5 (Android): the report screen shows "update the app" for a stored file of a version this build does not know, and asks for nothing of that file.
// The real ReportHost, controller, port and client run; only the network is a stand-in that records every request. The app has no jsdom or renderer, so the host's own hooks
// are plain cells and what it returns (the real ReportScreen) is rendered to HTML, with each button's handler kept by test id. Synthetic data only.
import { createElement, type ReactElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';

const h = vi.hoisted(() => ({ on: false, at: 0, cells: [] as { v?: unknown; deps?: unknown[] }[], effects: [] as (() => void)[], press: new Map<string, () => void>() }));

// The hooks ReportHost and useReportScreen use; outside the host's own call the real ones answer.
vi.mock('react', async (original) => {
  const real = await original<typeof import('react')>();
  const changed = (prev: unknown[] | undefined, next: unknown[] | undefined) => !prev || !next || next.some((d, n) => !Object.is(d, prev[n]));
  return {
    ...real,
    useRef: (init: unknown) => { if (!h.on) return real.useRef(init); return (h.cells[h.at++] ??= { v: { current: init } }).v; },
    useState: (init: unknown) => {
      if (!h.on) return real.useState(init);
      const cell = (h.cells[h.at++] ??= { v: typeof init === 'function' ? (init as () => unknown)() : init });
      return [cell.v, (next: unknown) => { cell.v = next; }];
    },
    useMemo: (make: () => unknown, deps: unknown[]) => {
      if (!h.on) return real.useMemo(make, deps);
      const i = h.at++;
      if (changed(h.cells[i]?.deps, deps)) h.cells[i] = { v: make(), deps };
      return h.cells[i]!.v;
    },
    useEffect: (fn: () => void, deps?: unknown[]) => {
      if (!h.on) return real.useEffect(fn, deps);
      const i = h.at++;
      if (changed(h.cells[i]?.deps, deps)) h.effects.push(fn);
      h.cells[i] = { deps };
    },
    useSyncExternalStore: (sub: never, get: () => unknown, server?: () => unknown) => (h.on ? get() : real.useSyncExternalStore(sub, get, server)),
  };
});
vi.mock('react-native', async () => {
  const { reactNativeStub } = await import('./helpers/rn-stub.tsx');
  const Host = reactNativeStub.Pressable as (p: Record<string, unknown>) => ReactNode;
  const Pressable = (p: Record<string, unknown> & { testID?: string; onPress?: () => void }) => { if (p.testID && p.onPress) h.press.set(p.testID, p.onPress); return createElement(Host as never, p); };
  return new Proxy(reactNativeStub, { get: (t, k: string) => (k === 'Pressable' ? Pressable : t[k]) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ReportHost } = await import('../src/reports/ReportHost.tsx');

const token = `x.${btoa(JSON.stringify({ sub: 'a1' }))}.y`;
const i18n = createI18n({ locale: 'en-IN' }).instance;

async function open(version: number) {
  const requests: string[] = [];
  const doc = { id: 'd1', profile_id: 'p1', uploaded_by: 'a1', doc_type: 'lab_report', doc_date: '2026-06-14', lab_or_hospital: 'Synthetic Lab', doctor: null, labels: [], is_handwritten: false, page_count: 1, removed_page_count: 0, mime_type: 'application/pdf', created_at: '2026-06-15T10:00:00Z', deleted_at: null, encryption_version: version };
  const tables: Record<string, unknown[]> = {
    documents: [doc], memberships: [{ account_id: 'a1', group_id: 'g1', role: 'owner', own_profile_id: 'p1' }],
    profiles: [{ id: 'p1', full_name: 'Asha Synthetic', date_of_birth: '1960-01-01', account_id: 'a1', managed_by: null, approved_at: null, relationship: null }], lab_values: [],
  };
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    requests.push(url.pathname + url.search);
    return new Response(JSON.stringify(tables[url.pathname.split('/').pop()!] ?? []), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const api = createFamilyApi({ url: 'https://synthetic.invalid', publishableKey: 'synthetic', fetchFn });
  const onBack = vi.fn();
  const props = { documentId: 'd1', api, token: async () => token, online: true, onBack };
  const host = () => {
    h.at = 0; h.on = true;
    const element = ReportHost(props) as ReactElement;
    h.on = false;
    for (const run of h.effects.splice(0)) run();
    return element;
  };
  const screen = () => renderToString(<I18nextProvider i18n={i18n}>{host()}</I18nextProvider>);
  screen();
  await vi.waitFor(() => expect(screen()).toContain('data-testid="report-title"'));
  h.press.clear();
  const html = screen();
  return { html, requests, onBack };
}

describe('STORY-057 AC5 a stored report of a version this app does not know (Android)', () => {
  beforeEach(() => { h.cells.length = 0; h.effects.length = 0; h.press.clear(); });

  it('STORY-057 AC5 shows the report title, "update the app" and Back in place of the report', async () => {
    const { html } = await open(1);
    expect(text(byId(html, 'report-title'))).toContain('Lab report');
    expect(text(byId(html, 'document-update-app'))).toContain('This report was saved with a newer version of the app. Update the app, then open the report again.');
    expect(html).toContain('data-testid="document-back"');
    for (const id of ['report-back', 'report-person', 'report-lab', 'report-values-line', 'report-open']) expect(html, id).not.toContain(`data-testid="${id}"`);
  });

  it('STORY-057 AC5 asks for no values, no signed link and no file', async () => {
    const { requests } = await open(1);
    expect(requests.some((r) => r.startsWith('/rest/v1/documents?select=') && r.includes('encryption_version'))).toBe(true);
    expect(requests.filter((r) => !/^\/rest\/v1\/(documents|memberships|profiles)\?/.test(r))).toEqual([]);
  });

  it('STORY-057 AC5 Back goes back', async () => {
    const { onBack } = await open(1);
    h.press.get('document-back')!();
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('STORY-057 AC5 a version 0 report is shown as before', async () => {
    const { html, requests } = await open(0);
    expect(html).not.toContain('data-testid="document-update-app"');
    expect(html).toContain('data-testid="report-values-line"');
    expect(requests.some((r) => r.startsWith('/rest/v1/lab_values?'))).toBe(true);
  });
});
