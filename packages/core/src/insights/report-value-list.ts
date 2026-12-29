// S5-B10 (STORY-015 AC3, AC7; contract S5-B10 questions 9 and 11): the values of one report as DF-3 lists them, and the sizes of the page view (DF-4). Pure but for the port.
// Health data lives only in the state while a screen shows it; nothing here stores or logs.
import { boxFromStored } from '../extraction/crop.ts';
import { readAgain, type Wait } from '../corrections/marks.ts';
import { getMarker } from '../markers/index.ts';
import type { ReviewValue } from '../review/types.ts';
import { shownStatus, shownValue } from './printed-status.ts';
import type { RangeLineRow } from './range-line.ts';
import type { Status } from './status.ts';

export type ListedRange = { kind: 'between'; low: number; high: number; unit: string } | { kind: 'text'; text: string } | null;
export interface ListedValue {
  id: string;
  /** The dictionary's name, else what the paper printed. */
  name: string;
  /** As printed; a sign and its number are kept on one line. */
  value: string;
  unit: string;
  range: ListedRange;
  /** The stored limits and the printed range: what the range line is drawn from. */
  limits?: { low: number | null; high: number | null; refText: string | null };
  /** High, Low, In range or no range, for a checked value only: a status on an unchecked number would be read as a result. Null too when a printed range or reference decides nothing (shownStatus). */
  state: Status | null;
  /** Accepted by the app and not by a person. */
  unverified: boolean;
  /** Still to check. */
  waiting: boolean;
  pageNo: number | null;
  /** The row on that page, in fractions of it. */
  box: { x: number; y: number; w: number; h: number } | null;
}

function listed(v: ReviewValue): ListedValue {
  const waiting = v.status === 'pending';
  const unit = v.unitOriginal ?? v.unitNormalised ?? '';
  const b = boxFromStored(v.bbox);
  return {
    id: v.id, name: (v.markerCode ? getMarker(v.markerCode)?.name : undefined) ?? v.rawText, value: shownValue(v.valueOriginal ?? ''), unit,
    range: v.refLow !== null && v.refHigh !== null ? { kind: 'between', low: v.refLow, high: v.refHigh, unit } : v.refRangeText ? { kind: 'text', text: v.refRangeText } : null,
    state: waiting ? null : shownStatus({ flag: v.flag, valueOriginal: v.valueOriginal, refLow: v.refLow, refHigh: v.refHigh, refText: v.refRangeText, unit: v.unitOriginal }),
    limits: { low: v.refLow, high: v.refHigh, refText: v.refRangeText },
    unverified: v.status === 'auto_accepted', waiting, pageNo: v.pageNo, box: b ? { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] } : null,
  };
}

/** The line of a listed value (STORY-107): value and range both as printed. None for a value with no status (still to check). */
export function lineRowOfListed(v: ListedValue): RangeLineRow | null {
  if (v.state === null) return null;
  const between = v.range?.kind === 'between' ? v.range : null;
  const low = v.limits ? v.limits.low : between ? Number(between.low) : null;
  const high = v.limits ? v.limits.high : between ? Number(between.high) : null;
  return { valueText: v.value, unit: v.unit, low, high, rangeUnit: v.unit, refText: v.limits?.refText ?? null, status: v.state };
}

const group = (v: ListedValue): number => (v.waiting ? 2 : v.state === 'high' || v.state === 'low' ? 0 : 1);
const last = Number.MAX_SAFE_INTEGER;

/** Checked values first (High or Low first, then the rest), then waiting ones; inside each, by page and from the top. Rejected values never show. */
export function listReportValues(values: readonly ReviewValue[]): ListedValue[] {
  return values.filter((v) => v.status !== 'rejected').map(listed)
    .sort((a, b) => group(a) - group(b) || (a.pageNo ?? last) - (b.pageNo ?? last) || (a.box?.y ?? last) - (b.box?.y ?? last));
}

export interface ReportValuesState { status: 'loading' | 'ready' | 'error'; values: ListedValue[] }
export type ReportValuesLoad = (documentId: string) => Promise<{ ok: true; values: ReviewValue[] } | { ok: false }>;

export function createReportValues(read: ReportValuesLoad, wait?: Wait) {
  let state: ReportValuesState = { status: 'loading', values: [] };
  let seq = 0;
  const listeners = new Set<() => void>();
  const set = (next: ReportValuesState) => { state = next; for (const l of [...listeners]) l(); };
  return {
    state: (): ReportValuesState => state,
    subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
    async load(documentId: string): Promise<void> {
      const mine = ++seq;
      set({ status: 'loading', values: [] });
      const r = await read(documentId).catch(() => ({ ok: false as const }));
      if (mine !== seq) return;
      set(r.ok ? { status: 'ready', values: listReportValues(r.values) } : { status: 'error', values: [] });
    },
    /** A quiet re-read after a correction: what is drawn stays until the new values are there. When they cannot be read, the list says so: the number it shows is known to be wrong. */
    async refresh(documentId: string): Promise<void> {
      const mine = ++seq;
      const r = await readAgain(() => read(documentId).catch(() => ({ ok: false as const })), (x) => x.ok, { live: () => mine === seq, ...(wait ? { wait } : {}) });
      if (mine !== seq) return;
      set(r.ok ? { status: 'ready', values: listReportValues(r.values) } : { status: 'error', values: [] });
    },
  };
}
export type ReportValuesController = ReturnType<typeof createReportValues>;

/** The sizes of the page view; `stepZoom` moves one step and stops at each end. */
export const ZOOM_STEPS = [1, 1.5, 2, 3] as const;
export const stepZoom = (current: number, by: 1 | -1): number => Math.max(0, Math.min(ZOOM_STEPS.length - 1, current + by));
