// S5-A11 (STORY-014 AC1): which values wait for a check, in which order, and the counts the screens say in words. Pure. The chosen person's `pending` values of reports that are `ready`
// and not in Trash; newest report first (report date, then upload time, then id; undated last); inside a report page by page, then top to bottom and left to right.
// "Skip for now" moves a value to the end of this visit's queue and is never stored.
import { entryOf } from '../extraction/units.ts';
import { printedNameOf } from './own-test.ts';
import type { ReviewDoc, ReviewValue } from './types.ts';

export interface ReportRow { documentId: string; date: string | null; total: number; checked: number; waiting: number }
export interface Counts { waiting: number; checked: number; reports: number; unreadable: number }
export interface Queue { reports: ReportRow[]; items: ReviewValue[]; counts: Counts }
export interface QueueOptions { personId: string; today?: string }

/** A value that cannot be agreed with as it stands: its test is not in the list, or nothing was read as its number. It is filled in on the form (VR-4), never ticked as it is. */
export function needsForm(v: ReviewValue): boolean {
  if (!v.markerCode || !entryOf(v.markerCode)) return true;
  return v.valueOriginal === null || v.valueOriginal.trim() === '';
}
/** A row the app could not read: no number, or no name at all. A name that was read and is not in the list is a new test, not an unreadable row (STORY-127). */
export function isUnreadable(v: ReviewValue): boolean {
  if (!needsForm(v)) return false;
  return (v.valueOriginal ?? '').trim() === '' || ((v.ownTestName ?? '').trim() || printedNameOf(v)) === '';
}

const cmpDocs = (a: ReviewDoc, b: ReviewDoc): number => {
  if (a.docDate !== b.docDate) { if (a.docDate === null) return 1; if (b.docDate === null) return -1; return a.docDate < b.docDate ? 1 : -1; }
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
};
const num = (n: number | undefined | null): number => (typeof n === 'number' && Number.isFinite(n) ? n : Number.POSITIVE_INFINITY);
/** The order of the paper: page by page, top to bottom, left to right. */
export const cmpValues = (a: ReviewValue, b: ReviewValue): number => {
  const pa = num(a.pageNo); const pb = num(b.pageNo);
  if (pa !== pb) return pa < pb ? -1 : 1;
  const ya = num(a.bbox?.[1]); const yb = num(b.bbox?.[1]);
  if (ya !== yb) return ya < yb ? -1 : 1;
  const xa = num(a.bbox?.[0]); const xb = num(b.bbox?.[0]);
  if (xa !== xb) return xa < xb ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};

/** `values` may hold values of any status (the checked ones are counted per report); only the chosen person's values of live, ready reports count. */
export function buildQueue(values: readonly ReviewValue[], docs: readonly ReviewDoc[], o: QueueOptions): Queue {
  const live = docs.filter((d) => d.status === 'ready' && !d.deletedAt).sort(cmpDocs);
  const rank = new Map(live.map((d, i) => [d.id, i] as const));
  const mine = values.filter((v) => v.profileId === o.personId && v.documentId !== null && rank.has(v.documentId));
  const rows = new Map<string, ReportRow>();
  for (const d of live) rows.set(d.id, { documentId: d.id, date: d.docDate, total: 0, checked: 0, waiting: 0 });
  for (const v of mine) {
    const r = rows.get(v.documentId as string) as ReportRow;
    if (v.status === 'pending') { r.waiting++; r.total++; }
    else if (v.status === 'confirmed' || v.status === 'rejected') { r.checked++; r.total++; }
  }
  const reports = live.map((d) => rows.get(d.id) as ReportRow).filter((r) => r.waiting > 0);
  const items = mine.filter((v) => v.status === 'pending').sort((a, b) => ((rank.get(a.documentId as string) as number) - (rank.get(b.documentId as string) as number)) || cmpValues(a, b));
  const waiting = items.length;
  const checked = reports.reduce((n, r) => n + r.checked, 0);
  return { reports, items, counts: { waiting, checked, reports: reports.length, unreadable: items.filter(isUnreadable).length } };
}

/** This visit's order: the skipped ones go to the end, in the order they were skipped. Not stored. */
export function withSkipped(items: readonly ReviewValue[], skipped: readonly string[]): ReviewValue[] {
  const s = new Set(skipped);
  const rest = items.filter((v) => !s.has(v.id));
  const tail = skipped.map((id) => items.find((v) => v.id === id)).filter((v): v is ReviewValue => v !== undefined);
  return [...rest, ...tail];
}
/** Moves one id to the end of the skipped list (a value skipped twice goes behind the others again). */
export function skip(skipped: readonly string[], id: string): string[] { return [...skipped.filter((x) => x !== id), id]; }

export interface Progress {
  /** "Value n of total in this report." */
  n: number; total: number;
  /** "left in all". */
  left: number;
}
/** The progress of one waiting value: how many of its report are checked (plus this one), the report's total, and how many wait in all. */
export function progressOf(q: Queue, valueId: string): Progress | null {
  const v = q.items.find((x) => x.id === valueId);
  const r = v ? q.reports.find((x) => x.documentId === v.documentId) : undefined;
  if (!v || !r) return null;
  return { n: r.checked + 1, total: r.total, left: q.counts.waiting };
}

/** The first value of one report in this visit's order, or null. */
export function firstOfReport(items: readonly ReviewValue[], documentId: string): ReviewValue | null {
  return items.find((v) => v.documentId === documentId) ?? null;
}
