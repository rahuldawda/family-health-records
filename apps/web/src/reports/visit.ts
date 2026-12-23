// S5-B10 (STORY-015; security plan S5-B10 R2.4, R3.1): one visit to a report holds its file and pages in memory, so later pages and "See on report" taps ask for nothing new
// (one `sign-download`, one `view` entry). Leaving the report, signing out or the idle sign-out drops it all. Nothing is stored.
import { createPictures, type Pictures } from '../review/pictures.ts';
import { reviewApi } from '../review/api.ts';

let visit: { documentId: string; pictures: Pictures } | null = null;
let returnTo: string | null = null;

export function picturesFor(documentId: string, getToken: () => Promise<string | null>): Pictures {
  if (visit?.documentId !== documentId) {
    visit?.pictures.dispose();
    visit = { documentId, pictures: createPictures(reviewApi, getToken) };
  }
  return visit.pictures;
}

/** Drops the held file, unless it is the one of `keep` (the report the person is still in). */
export function endReportVisit(keep: string | null = null): void {
  if (!visit || visit.documentId === keep) return;
  visit.pictures.dispose();
  visit = null;
}

/** The "See on report" button or page entry the person pressed on the report: focus goes back to it on return. A test id (ids only), in memory. */
export const rememberValueFocus = (testId: string): void => { returnTo = testId; };
export function takeValueFocus(is: (testId: string) => boolean = () => true): string | null {
  if (returnTo === null || !is(returnTo)) return null;
  const id = returnTo; returnTo = null; return id;
}
