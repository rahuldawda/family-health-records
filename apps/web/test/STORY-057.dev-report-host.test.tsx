// STORY-057 AC-6 "Download file" (web), security W1: leaving the report or signing out stops the file at every moment before it is saved, also while the link is still being made.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReportScreen, type ReportScreenController, type ReportScreenPort, type SignResult } from '@fhr/core';

let cleanups: Array<() => void> = [];
let mounted = false; // effects run on the first draw only; later draws read what the screen shows
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useRef: <T,>(v: T) => ({ current: v }),
  useEffect: (fn: () => void | (() => void)) => { if (mounted) return; const c = fn(); if (c) cleanups.push(c); },
  useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
}));
let ctl: ReportScreenController;
vi.mock('../src/reports/hooks.ts', () => ({ useReportScreen: () => ctl }));
// "Check values" (STORY-014) is not this file's subject: nobody here may check
vi.mock('../src/review/index.ts', () => ({ useReviewAccess: () => null, mayAnswer: () => false, openValuesToCheck: () => {} }));
import { ReportHost } from '../src/reports/ReportHost.tsx';
import { stopDownloads } from '../src/reports/save-report.ts';

const doc = { id: 'd1', profileId: 'p1', typeKey: 'lab_report', documentDate: null, lab: null, doctor: null, uploadedBy: 'a1', createdAt: '2026-06-15T00:00:00Z', deletedAt: null, pageCount: 1, removedPageCount: 0, notOptimised: false, handwritten: false, isPdf: true };
const gate = <T,>() => { let done!: (v: T) => void; const p = new Promise<T>((a) => { done = a; }); return { p, done }; };
const settle = () => new Promise((r) => setTimeout(r, 10));
let link: ReturnType<typeof gate<SignResult>>;
let answer: ReturnType<typeof gate<void>>;
let fetched: number;
let saved: string[];
let token: string | null;

const draw = (online = true) => (ReportHost({ documentId: 'd1', api: {} as never, token: async () => token, online, look: 'standard' }) as unknown as { props: { status: string; onOpen: () => void } }).props;
async function press(): Promise<() => void> {
  const port: ReportScreenPort = {
    report: async () => ({ ok: true, report: doc as never }),
    values: async () => ({ ok: true, rows: [] }),
    family: async () => ({ ok: true, family: { accountId: 'a1', personName: () => 'Asha Synthetic', names: {} } }),
    sign: () => link.p,
  };
  ctl = createReportScreen(port);
  const el = draw();
  await settle(); // the screen loads the report
  expect(ctl.state().status).toBe('ready');
  mounted = true;
  el.onOpen();
  return el.onOpen;
}
const leave = () => { for (const c of cleanups.splice(0)) c(); };
const signed = () => link.done({ ok: true, url: 'https://files.example.test/obj?sig=1' });

beforeEach(() => {
  cleanups = []; mounted = false; fetched = 0; saved = []; token = 't';
  link = gate(); answer = gate();
  vi.stubGlobal('fetch', vi.fn(async () => { fetched += 1; await answer.p; return new Response('%PDF-', { headers: { 'content-type': 'application/pdf' } }); }));
  vi.stubGlobal('document', { createElement: () => { const a = { href: '', download: '', rel: '', style: {}, click: () => { saved.push(a.download); }, remove: () => {} }; return a; }, body: { append: () => {} } });
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:app/1');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('STORY-057 AC-6 the file is not saved after the person has left', () => {
  it('STORY-057 AC-6 staying on the report: the file is saved once', async () => {
    await press(); signed(); await settle(); answer.done(); await settle();
    expect(saved).toEqual(['document.pdf']);
  });
  it('STORY-057 AC-6 left while the link is being made: no fetch, nothing saved', async () => {
    await press(); leave(); signed(); await settle(); answer.done(); await settle();
    expect(fetched).toBe(0);
    expect(saved).toEqual([]);
  });
  it('STORY-057 AC-6 left while the file comes: nothing saved', async () => {
    await press(); signed(); await settle(); leave(); answer.done(); await settle();
    expect(saved).toEqual([]);
  });
  it('STORY-057 AC-6 signed out while the link is being made, the screen still there: no fetch, nothing saved', async () => {
    await press(); stopDownloads(); signed(); await settle(); answer.done(); await settle();
    expect(fetched).toBe(0);
    expect(saved).toEqual([]);
  });
  it('STORY-057 AC-6 signed out while the file comes: nothing saved', async () => {
    await press(); signed(); await settle(); stopDownloads(); answer.done(); await settle();
    expect(saved).toEqual([]);
  });
  it('STORY-057 AC-6 the sign-in ended without this screen hearing of it (another tab, a refused session): nothing saved', async () => {
    await press(); signed(); await settle(); token = null; answer.done(); await settle();
    expect(saved).toEqual([]);
  });
  it('STORY-057 AC-6 a second press changes nothing: leaving still stops the first', async () => {
    const again = await press(); again(); signed(); await settle(); leave(); answer.done(); await settle();
    expect(saved).toEqual([]);
  });
  // design review and security W3: whatever stops a file while this page is still drawn is said; "Look in your browser's downloads." is only said when it was handed over.
  it('STORY-057 AC-6 the link request gets no answer while the browser says it is online: "We could not get this file"', async () => {
    await press(); link.done({ ok: false, code: 'offline' }); await settle();
    expect(draw(true).status).toBe('openError');
  });
  it('STORY-057 AC-6 the same, and the browser now says it is offline: no old error, only the offline line', async () => {
    await press(); link.done({ ok: false, code: 'offline' }); await settle();
    expect(draw(false).status).toBe('idle');
  });
  it('STORY-057 AC-6 signed out in another tab while the file comes: it fails, it is not "started"', async () => {
    await press(); signed(); await settle(); token = null; answer.done(); await settle();
    expect(saved).toEqual([]);
    expect(draw().status).toBe('openError');
  });
  it('STORY-057 AC-6 signed out here while the file comes, the page still drawn: it fails, it is not "started"', async () => {
    await press(); signed(); await settle(); stopDownloads(); answer.done(); await settle();
    expect(draw().status).toBe('openError');
  });
});
