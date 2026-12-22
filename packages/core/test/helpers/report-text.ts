// S5-A8 test helper (qa-lead): page text in the layout of the synthetic fixtures (fixtures/reports, the header every one of them prints), built from invented values. The product reads the page text of a PDF
// as the items joined by one space (apps/web/src/engines/inspector.worker.ts), so this does the same. Synthetic names only.
export interface ReportTextOptions {
  lab?: string; patient?: string; doctor?: string | null; sampleDate?: string | null; reportDate?: string | null; printed?: string | null; body?: string; title?: string; footer?: boolean;
}
/** The page text of one report: letterhead, patient block, dates, body, footer. A date is written as the report writes it (DD-MM-YYYY). `null` leaves the field out. */
export function reportText(o: ReportTextOptions = {}): string {
  const lab = o.lab ?? 'Example Diagnostics Lab';
  const parts = [`${lab} 12 Sample Road, Example City - 000000 | Phone 000-000-0000`, `Patient Name: ${o.patient ?? 'Test Patient A'}`, 'Age / Sex: 45 Y / Male'];
  if (o.doctor !== null) parts.push(`Referred By: ${o.doctor ?? 'Dr. Example Referrer'}`);
  if (o.sampleDate !== null) parts.push(`Sample Date: ${o.sampleDate ?? '14-03-2026'}`);
  if (o.reportDate !== null) parts.push(`Report Date: ${o.reportDate ?? '14-03-2026'}`);
  if (o.printed) parts.push(`Printed: ${o.printed}`);
  parts.push('Report ID: EX-00-0001');
  parts.push(o.title ?? 'LIPID PROFILE', o.body ?? 'Test Result Unit Reference Range Total Cholesterol 212 H mg/dL < 200 Triglycerides 168 H mg/dL < 150');
  if (o.footer !== false) parts.push(`${lab} | Page 1 of 1 SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT`);
  return parts.join(' ');
}
/** The allowed people the upload screen would list (UP-2), as the suggesters take them. */
export const person = (id: string, name: string, waiting = false) => ({ id, name, ...(waiting ? { waiting: true } : {}) });
/** true for the "nothing found" answers: an empty string or null */
export const isEmpty = (v: unknown): boolean => v === '' || v === null || v === undefined;
