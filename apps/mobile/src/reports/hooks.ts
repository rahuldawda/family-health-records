import { useEffect, useMemo } from 'react';
import { createReportScreen, createReportsList, reportScreenPort, reportsPort, type FamilyApi, type ReportScreenController, type ReportsListController } from '@fhr/core';

export function useReportsList(api: FamilyApi, token: () => Promise<string | null>): ReportsListController {
  const c = useMemo(() => createReportsList(reportsPort(api, token)), [api, token]);
  useEffect(() => () => c.reset(), [c]);
  return c;
}

export function useReportScreen(api: FamilyApi, token: () => Promise<string | null>): ReportScreenController {
  return useMemo(() => createReportScreen(reportScreenPort(api, token)), [api, token]);
}
