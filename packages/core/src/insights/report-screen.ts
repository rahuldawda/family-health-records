// S5-B9 (STORY-057 AC6, STORY-025): the state of the report screen (DF-3) and of "Download file" on the web. One controller over an injected port, shared by both apps.
// A report that is not readable (purged, or a person the reader cannot see) is "gone"; one in Trash comes back with its days left and no "Download file". The signed link is handed
// to the caller once and never kept here; nothing is logged.
import { NO_VALUES, valueCounts, valuesLine, type ValueCounts, type ValuesLine, type ValueRow } from './report-values.ts';
import { addedBy, type AddedBy } from './added-by.ts';
import { mayAnswerFor, type Role } from '../review/types.ts';
import type { ReportDoc } from './report-doc.ts';
import type { PortResult } from './reports-list.ts';
import { daysLeftInTrash } from '../trash.ts';

export interface ReportFamily { accountId: string; personName: (profileId: string) => string | null; /** Account id to name, for the accounts the reader can see. */ names: Record<string, string>; /** The reader's role and own person: without them nobody may change anything. */ role?: Role; ownProfileId?: string | null }
export type SignResult = { ok: true; url: string } | { ok: false; code: 'rate_limited' | 'offline' | 'not_found' | 'failed' };

export interface ReportScreenPort {
  report(documentId: string): Promise<PortResult<{ report: ReportDoc | null }>>;
  values(documentIds: string[]): Promise<PortResult<{ rows: ValueRow[] }>>;
  family(): Promise<PortResult<{ family: ReportFamily }>>;
  sign(documentId: string): Promise<SignResult>;
}

export interface ReportScreenView {
  report: ReportDoc;
  /** The person the report is for; '' when their name cannot be read (the screen then drops the "For" lines). */
  person: string;
  /** Who added it, the person and the day, as facts. */
  added: AddedBy;
  counts: ValueCounts;
  line: ValuesLine;
  /** Whole days left in Trash when the report is in Trash, else null. */
  trashDays: number | null;
  /** The reader may change this report (PRD matrix, STORY-114 AC15): the owner and a caregiver on any person, a member on their own. Absent when not. */
  mayChange?: true;
}
export interface ReportScreenState {
  status: 'loading' | 'ready' | 'error' | 'offline' | 'gone';
  view: ReportScreenView | null;
  /** 'started': the file was handed to the browser. The page cannot know whether it was saved. */
  open: 'idle' | 'opening' | 'started' | 'failed' | 'limit' | 'offline';
}
const START: ReportScreenState = { status: 'loading', view: null, open: 'idle' };

export function createReportScreen(port: ReportScreenPort, now: () => Date = () => new Date()) {
  let state: ReportScreenState = START;
  let seq = 0;
  const listeners = new Set<() => void>();
  const set = (next: Partial<ReportScreenState>) => { state = { ...state, ...next }; for (const l of [...listeners]) l(); };
  const safe = async <T,>(fn: () => Promise<PortResult<T>>): Promise<PortResult<T>> => { try { return await fn(); } catch { return { ok: false, offline: false }; } };

  async function load(documentId: string): Promise<void> {
    const mine = ++seq;
    set({ ...START });
    const [r, fam] = await Promise.all([safe(() => port.report(documentId)), safe(() => port.family())]);
    if (mine !== seq) return;
    if (!r.ok || !fam.ok) { set({ status: (!r.ok ? r.offline : false) || (!fam.ok && fam.offline) ? 'offline' : 'error' }); return; }
    // No row, or a person the reader cannot see: the same words, so neither reveals which it was.
    const name = r.report ? fam.family.personName(r.report.profileId) : null;
    if (!r.report || name === null) { set({ status: 'gone' }); return; }
    // a report of a version this build cannot read: nothing more of it is read
    const v = r.report.unknownVersion ? ({ ok: true, rows: [] as ValueRow[] } as const) : await safe(() => port.values([documentId]));
    if (mine !== seq) return;
    if (!v.ok) { set({ status: v.offline ? 'offline' : 'error' }); return; }
    const counts = valueCounts(v.rows).get(documentId) ?? NO_VALUES;
    const report = r.report;
    const mayChange = mayAnswerFor(fam.family.role, report.profileId, fam.family.ownProfileId);
    set({
      status: 'ready',
      view: { report, person: name, added: addedBy({ uploadedBy: report.uploadedBy, readerId: fam.family.accountId, names: fam.family.names, personName: name, createdAt: report.createdAt }), counts, line: valuesLine(counts, report.isPdf), trashDays: report.deletedAt ? Math.max(0, daysLeftInTrash(report.deletedAt, now())) : null, ...(mayChange ? { mayChange } : {}) },
    });
  }

  return {
    state: (): ReportScreenState => state,
    subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
    load,
    /** "Download file" (web): one at a time, until `save` has handed the file to the browser; a second press is ignored. A report in Trash is never fetched. */
    async saveFile(online: boolean, save: (url: string) => Promise<void>): Promise<void> {
      const v = state.view;
      // never a signed link for a file this build cannot read (STORY-057 AC5)
      if (!v || v.trashDays !== null || v.report.unknownVersion || state.open === 'opening') return;
      if (!online) { set({ open: 'offline' }); return; }
      const mine = seq;
      set({ open: 'opening' });
      const r = await port.sign(v.report.id).catch((): SignResult => ({ ok: false, code: 'failed' }));
      if (mine !== seq) return;
      if (!r.ok) { set({ open: r.code === 'rate_limited' ? 'limit' : r.code === 'offline' ? 'offline' : 'failed' }); return; }
      const open = await save(r.url).then((): ReportScreenState['open'] => 'started', (): ReportScreenState['open'] => 'failed');
      if (mine === seq) set({ open });
    },
  };
}
export type ReportScreenController = ReturnType<typeof createReportScreen>;

/** The props of the report screen (the presentational component) for a loaded view. */
export interface ReportScreenData {
  id: string; type: string; documentDate: string | null; lab: string | null; doctor: string | null; personName: string;
  adder: AddedBy['adder']; addedOn: string; pages: number | null; removedPages: number; labels: string[]; handwritten: boolean;
  values: { read: number; checked: number; waiting: number; notDrawn?: number }; photo?: boolean; inTrash?: { daysLeft: number }; mayChange?: true;
  /** STORY-057 AC5: the screen shows "update the app" in place of the report. */
  updateApp?: true;
}
export function reportScreenData(v: ReportScreenView): ReportScreenData {
  const r = v.report;
  return {
    id: r.id, type: r.typeKey, documentDate: r.documentDate, lab: r.lab, doctor: r.doctor, personName: v.person, adder: v.added.adder, addedOn: v.added.on,
    pages: r.pageCount, removedPages: r.removedPageCount, labels: r.notOptimised ? ['not_optimised'] : [], handwritten: r.handwritten,
    values: { read: v.counts.read, checked: v.counts.checked, waiting: v.counts.waiting, notDrawn: v.counts.notDrawn }, ...(r.unknownVersion ? { updateApp: true as const } : {}), ...(r.isPdf ? {} : { photo: true }), ...(v.trashDays !== null ? { inTrash: { daysLeft: v.trashDays } } : {}), ...(v.mayChange ? { mayChange: v.mayChange } : {}),
  };
}
