import { useEffect, useMemo, useSyncExternalStore } from 'react';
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

export function useReportsList(api: FamilyApi, token: () => Promise<string | null>): ReportsListController {
  const c = useMemo(() => createReportsList(reportsPort(api, token), undefined, REPORT_LIST_COLUMNS), [api, token]);
  useEffect(() => () => c.reset(), [c]);
  return c;
}

export function useReportScreen(api: FamilyApi, token: () => Promise<string | null>): ReportScreenController {
  return useMemo(() => createReportScreen(reportScreenPort(api, token)), [api, token]);
}
