// STORY-127: the address of the page that checks a whole report. It holds the report's id only.
const REPORT = /^\/values-to-check\/report\/([A-Za-z0-9-]{1,64})\/?$/;
/** The report id in /values-to-check/report/<id>, or null. */
export const reviewReportIdOf = (pathname: string): string | null => REPORT.exec(pathname)?.[1] ?? null;
export const reviewReportPath = (documentId: string): string => `/values-to-check/report/${documentId}`;
