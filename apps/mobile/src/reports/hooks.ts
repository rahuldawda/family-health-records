import { useMemo } from 'react';
import { createReportScreen, createReportsList, reportScreenPort, reportsPort, type FamilyApi, type ReportScreenController, type ReportsListController } from '@fhr/core';

/**
 * One list per sign-in (kept with the session's person choice, which a new sign-in replaces): leaving the tab for a report and coming Back finds every page the person had loaded.
 * Nothing is kept on the phone, and the list is gone with the session.
 */
const lists = new WeakMap<object, ReportsListController>();
export function useReportsList(api: FamilyApi, token: () => Promise<string | null>, session: object): ReportsListController {
  return useMemo(() => {
    const have = lists.get(session);
    if (have) return have;
    const c = createReportsList(reportsPort(api, token));
    lists.set(session, c);
    return c;
  }, [api, token, session]);
}

export function useReportScreen(api: FamilyApi, token: () => Promise<string | null>): ReportScreenController {
  return useMemo(() => createReportScreen(reportScreenPort(api, token)), [api, token]);
}
