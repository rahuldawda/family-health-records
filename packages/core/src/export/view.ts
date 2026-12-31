// STORY-087: what an export screen shows, the same on web and mobile. The screens only draw it; runExport and the app's ports decide it.
import type { ExportErrorCode } from './index.ts';

export type ExportView =
  | { k: 'idle' }
  | { k: 'running'; done: number; total: number }
  | { k: 'done'; files: number; missing: number; /** The documents whose file could not be added (ids only, for the list under the partial message). */ missingIds?: string[]; /** Type and date of those reports, from the rows already read for the export (shown on screen only, never logged). */ missingInfo?: Record<string, { docType: string; docDate: string | null }> }
  | { k: 'failed'; code: ExportErrorCode; /** Android: a half-written file could not be removed. `file` is the name Android gave it, null when that cannot be read. `stopped`: after "Stop", not after an error. */ leftover?: { file: string | null; stopped: boolean } };

import { todayInIndia } from '../age.ts';

/** Progress for a screen reader: at most one update a second, but always the first and the last. Both apps use it, so they announce alike. */
export function throttleProgress(emit: (p: { done: number; total: number }) => void, o: { now?: () => number; everyMs?: number } = {}): (p: { done: number; total: number }) => void {
  const now = o.now ?? Date.now;
  const every = o.everyMs ?? 1000;
  let last = -Infinity;
  return (p) => {
    const t = now();
    if (p.done >= p.total || t - last >= every) { last = t; emit(p); }
  };
}

const DAY_MS = 86_400_000;
const days = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;

/** SC-6: once a quarter (90 days, by the Indian calendar day) has passed since the owner's last family export, the screen says it is time again. No last export: no such line, because it may never have been made; the screen asks for one every 3 months then. */
export function exportIsDue(lastIso: string | null | undefined, now: Date): boolean {
  if (!lastIso) return false;
  const last = new Date(lastIso);
  if (Number.isNaN(last.getTime())) return false;
  return days(todayInIndia(now)) - days(todayInIndia(last)) >= 90;
}

/** True when the saved file is a copy of the reports (STORY-087 AC11). One to which no report could be added, although there are reports, is not: it must not set "Last export" or quiet the reminder. */
export const isSavedCopy = (r: { files: number; missing: readonly unknown[] }): boolean => r.files > 0 || r.missing.length === 0;
