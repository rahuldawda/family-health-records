// S5-B10 (STORY-015 AC3, AC7; contract S5-B10 questions 9 and 11): the values of one report as DF-3 lists them, and the sizes of the page view (DF-4). Pure but for the port.
// Health data lives only in the state while a screen shows it; nothing here stores or logs.
import { boxFromStored } from '../extraction/crop.ts';
import { readAgain, type Wait } from '../corrections/marks.ts';
import { nameOfRow } from '../review/own-test.ts';
import type { ReviewValue } from '../review/types.ts';
import { shownStatus, shownValue } from './printed-status.ts';
import type { RangeLineRow } from './range-line.ts';
import type { Status } from './status.ts';
import { groupOf, type GroupKey } from './trend-model.ts';

export type ListedRange = { kind: 'between'; low: number; high: number; unit: string } | { kind: 'text'; text: string } | null;
export interface ListedValue {
  id: string;
  /** The dictionary's code of the test, where it has one: which group it stands in (STORY-133). */
  code?: string;
  /** The dictionary's name, else the own test's (STORY-125), else what the paper printed. */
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
  /** STORY-125: a person typed it in, the app did not read it: "Typed by hand", also after a correction. */
  typed?: true;
  pageNo: number | null;
  /** The row on that page, in fractions of it. */
  box: { x: number; y: number; w: number; h: number } | null;
}

function listed(v: ReviewValue): ListedValue {
  const waiting = v.status === 'pending';
  const unit = v.unitOriginal ?? v.unitNormalised ?? '';
  const b = boxFromStored(v.bbox);
  return {
    id: v.id, ...(v.markerCode ? { code: v.markerCode } : {}), name: v.markerCode || v.ownTestName || v.printedName ? nameOfRow(v) : v.rawText, value: shownValue(v.valueOriginal ?? ''), unit,
    range: v.refLow !== null && v.refHigh !== null ? { kind: 'between', low: v.refLow, high: v.refHigh, unit } : v.refRangeText ? { kind: 'text', text: v.refRangeText } : null,
    state: waiting ? null : shownStatus({ flag: v.flag, valueOriginal: v.valueOriginal, refLow: v.refLow, refHigh: v.refHigh, refText: v.refRangeText, unit: v.unitOriginal }),
    limits: { low: v.refLow, high: v.refHigh, refText: v.refRangeText },
    ...(v.origin === 'manual' ? { typed: true as const } : {}), unverified: v.status === 'auto_accepted', waiting, pageNo: v.pageNo, box: b ? { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] } : null,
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

export interface ReportValueGroup { key: GroupKey; values: ListedValue[] }
/** STORY-133 (look/components.md section 5 rule 5): the values of a report as the paper has them, by page and from the top, in groups that stand where their first value stands. Nothing is ranked. */
export function reportValueGroups(values: readonly ListedValue[]): ReportValueGroup[] {
  const groups = new Map<GroupKey, ListedValue[]>();
  for (const v of [...values].sort((a, b) => (a.pageNo ?? last) - (b.pageNo ?? last) || (a.box?.y ?? last) - (b.box?.y ?? last))) {
    const key = v.code ? groupOf(v.code) : 'other';
    const g = groups.get(key);
    if (g) g.push(v); else groups.set(key, [v]);
  }
  return [...groups].map(([key, list]) => ({ key, values: list }));
}

export interface ReportValuesState {
  status: 'loading' | 'ready' | 'error'; values: ListedValue[];
  /** STORY-114: a value was corrected, and these are from before it: they are not shown as results. */
  rereading?: true;
  /** The read after a correction failed: the heading stays, and what is said takes the place of the old number. */
  afterChange?: true;
}
export type ReportValuesLoad = (documentId: string) => Promise<{ ok: true; values: ReviewValue[] } | { ok: false }>;

export function createReportValues(read: ReportValuesLoad, wait?: Wait) {
  let state: ReportValuesState = { status: 'loading', values: [] };
  let seq = 0;
  let running: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();
  const set = (next: ReportValuesState) => { state = next; for (const l of [...listeners]) l(); };
  const readOnce = (documentId: string) => read(documentId).catch(() => ({ ok: false as const }));
  const after = () => (state.afterChange ? { afterChange: true as const } : {});
  return {
    state: (): ReportValuesState => state,
    subscribe(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
    load(documentId: string): Promise<void> {
      const mine = ++seq;
      set({ status: 'loading', values: [], ...after() });
      running = (async () => {
        const r = await readOnce(documentId);
        if (mine !== seq) return;
        set(r.ok ? { status: 'ready', values: listReportValues(r.values) } : { status: 'error', values: [], ...after() });
      })();
      return running;
    },
    /** The read after a correction. The values stay in the state, marked with `rereading`, until the new ones are there. It ends when the newest read ends (as in trends-store.ts). */
    refresh(documentId: string, o: { /** A value was added and none was changed: those on the screen are still right, so they stay there. */ added?: boolean } = {}): Promise<void> {
      const mine = ++seq;
      if (!(o.added && state.status === 'ready')) set({ ...state, rereading: true });
      running = (async () => {
        const r = await readAgain(() => readOnce(documentId), (x) => x.ok, { live: () => mine === seq, ...(wait ? { wait } : {}) });
        if (mine !== seq) return running;
        set(r.ok ? { status: 'ready', values: listReportValues(r.values) } : { status: 'error', values: [], afterChange: true });
      })();
      return running;
    },
  };
}
export type ReportValuesController = ReturnType<typeof createReportValues>;

/** The sizes of the page view; `stepZoom` moves one step and stops at each end. */
export const ZOOM_STEPS = [1, 1.5, 2, 3] as const;
export const stepZoom = (current: number, by: 1 | -1): number => Math.max(0, Math.min(ZOOM_STEPS.length - 1, current + by));
