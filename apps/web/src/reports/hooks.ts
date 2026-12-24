import { useMemo, useSyncExternalStore } from 'react';
import { createReportScreen, createReportsList, reportScreenPort, reportsPort, type FamilyApi, type ReportScreenController, type ReportsListController } from '@fhr/core';

/** The columns of the list read (the read is `documents?select=...` through RLS): no hash, storage path or file name; `uploaded_by` and `profile_id` are always read (STORY-057 AC-6). */
const REPORT_LIST_COLUMNS = 'select=id,profile_id,uploaded_by,doc_type,doc_date,lab_or_hospital,doctor,labels,is_handwritten,page_count,removed_page_count,mime_type,created_at,deleted_at'.slice('select='.length);

/** True while the window is at least `rem` wide (it follows browser zoom, so 200% zoom at 1280 reads as 640 px wide). */
export function useMinWidth(rem: number): boolean {
  const q = `(min-width: ${rem}rem)`;
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(q); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia(q).matches,
    () => false,
  );
}

/**
 * One list per sign-in (it is kept with the session's person choice, which a new sign-in replaces): leaving the tab for a report and coming Back finds every page the person had loaded.
 * Nothing is kept on the device, and the list is gone with the session.
 */
const lists = new WeakMap<object, ReportsListController>();
export function useReportsList(api: FamilyApi, token: () => Promise<string | null>, session: object): ReportsListController {
  return useMemo(() => {
    const have = lists.get(session);
    if (have) return have;
    const c = createReportsList(reportsPort(api, token), undefined, REPORT_LIST_COLUMNS);
    lists.set(session, c);
    return c;
  }, [api, token, session]);
}

/** A report its screen found to be gone leaves the kept list too. */
export function forgetReport(session: object, documentId: string): void { lists.get(session)?.drop(documentId); }

export function useReportScreen(api: FamilyApi, token: () => Promise<string | null>): ReportScreenController {
  return useMemo(() => createReportScreen(reportScreenPort(api, token)), [api, token]);
}
