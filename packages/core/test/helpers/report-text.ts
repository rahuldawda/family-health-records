// S5-A8 test helper (qa-lead): page text in the layout of the synthetic fixtures (fixtures/reports, the header every one of them prints), built from invented values. The product's page text is lines of items grouped by height (`pageTextsOf` of packages/core); the three layouts below cover that and the plainer shapes. Synthetic names only.
import type { PositionedText } from '../../src/extraction/parse.ts';

export interface ReportTextOptions {
  lab?: string; patient?: string; doctor?: string | null; sampleDate?: string | null; reportDate?: string | null; printed?: string | null; body?: string; title?: string; footer?: boolean;
}
/** The page text of one report: letterhead, patient block, dates, body, footer. A date is written as the report writes it (DD-MM-YYYY). `null` leaves the field out. */
export function reportParts(o: ReportTextOptions = {}): string[] {
  const lab = o.lab ?? 'Example Diagnostics Lab';
  const parts = [`${lab} 12 Sample Road, Example City - 000000 | Phone 000-000-0000`, `Patient Name: ${o.patient ?? 'Test Patient A'}`, 'Age / Sex: 45 Y / Male'];
  if (o.doctor !== null) parts.push(`Referred By: ${o.doctor ?? 'Dr. Example Referrer'}`);
  if (o.sampleDate !== null) parts.push(`Sample Date: ${o.sampleDate ?? '14-03-2026'}`);
  if (o.reportDate !== null) parts.push(`Report Date: ${o.reportDate ?? '14-03-2026'}`);
  if (o.printed) parts.push(`Printed: ${o.printed}`);
  parts.push('Report ID: EX-00-0001');
  parts.push(o.title ?? 'LIPID PROFILE', o.body ?? 'Test Result Unit Reference Range Total Cholesterol 212 H mg/dL < 200 Triglycerides 168 H mg/dL < 150');
  if (o.footer !== false) parts.push(`${lab} | Page 1 of 1 SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT`);
  return parts;
}
export type Layout = 'space' | 'lines' | 'columns';
/** The three shapes page text can have: items joined by a space; one part per line; and the real two-column header of the synthetic fixtures (patient and sample date share a row, age and report date share a row). */
export function reportText(o: ReportTextOptions = {}, layout: Layout = 'space'): string {
  if (layout !== 'columns') return reportParts(o).join(layout === 'lines' ? '\n' : ' ');
  const lab = o.lab ?? 'Example Diagnostics Lab';
  const right = (label: string, v: string | null | undefined) => (v === null ? '' : ` ${label}: ${v ?? '14-03-2026'}`);
  const rows = [lab, '12 Sample Road, Example City - 000000 | Phone 000-000-0000', '', `Patient Name: ${o.patient ?? 'Test Patient A'}${right('Sample Date', o.sampleDate)}`, `Age / Sex: 45 Y / Male${right('Report Date', o.reportDate)}`,
    `${o.doctor === null ? '' : `Referred By: ${o.doctor ?? 'Dr. Example Referrer'} `}Report ID: EX-00-0001`, o.title ?? 'LIPID PROFILE', '', o.body ?? 'Test Result Unit Reference Range Total Cholesterol 212 H mg/dL < 200 Triglycerides 168 H mg/dL < 150'];
  if (o.printed) rows.splice(5, 0, `Printed: ${o.printed}`);
  if (o.footer !== false) rows.push(`${lab} | Page 1 of 1 SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT`);
  return rows.join('\n');
}
export const LAYOUTS: Layout[] = ['space', 'lines', 'columns'];
/** The same report as the positioned text items a PDF engine reports: one item per line, top to bottom, so the core's own page-text function builds the lines. */
export function reportPages(o: ReportTextOptions = {}): PositionedText[] {
  return [{ page: 1, width: 595, height: 842, items: reportParts(o).map((text, i) => ({ text, x: 40, y: 40 + i * 18, w: Math.min(500, text.length * 5), h: 10 })) }];
}
/** The allowed people the upload screen would list (UP-2), as the suggesters take them. */
export const person = (id: string, name: string) => ({ id, name });
/** true for the "nothing found" answers: an empty string or null */
export const isEmpty = (v: unknown): boolean => v === '' || v === null || v === undefined;
