// S5-B10 (STORY-015; security plan S5-B10 R2.4, R3.1): one visit to a report holds its file and pages in memory, so later pages and "See on report" taps ask for nothing new
// (one `sign-download`, one `view` entry). Leaving the report, signing out, a refused session or the idle sign-out drops it all. Nothing is stored.
// The page view over a chart is its own visit, held apart: a redraw of the app (which asks "is the person still in the report?") does not touch it.
import { createPictures, type Pictures } from '../review/pictures.ts';
import { reviewApi } from '../review/api.ts';

type Visit = { documentId: string; pictures: Pictures };
let visit: Visit | null = null;
let overlay: Visit | null = null;
let returnTo: string | null = null;

const held = (at: Visit | null, documentId: string, getToken: () => Promise<string | null>): Visit => {
  if (at?.documentId === documentId) return at;
  at?.pictures.dispose();
  return { documentId, pictures: createPictures(reviewApi, getToken) };
};

/** The visit to the report on the screen. */
export function picturesFor(documentId: string, getToken: () => Promise<string | null>): Pictures {
  visit = held(visit, documentId, getToken);
  return visit.pictures;
}

/** The visit of the page view over a chart; `endOverlayVisit` when it closes. */
export function overlayPicturesFor(documentId: string, getToken: () => Promise<string | null>): Pictures {
  overlay = held(overlay, documentId, getToken);
  return overlay.pictures;
}

export function endOverlayVisit(): void {
  overlay?.pictures.dispose();
  overlay = null;
}

/** The person is on another screen: the report visit goes, unless it is the report of `keep`. */
export function leaveReportVisit(keep: string | null): void {
  if (!visit || visit.documentId === keep) return;
  visit.pictures.dispose();
  visit = null;
}

/** Sign-out, a refused or ended session: every held file goes. */
export function endReportVisit(): void {
  leaveReportVisit(null);
  endOverlayVisit();
}

/** The "See on report" button or page entry the person pressed on the report: focus goes back to it on return. A test id (ids only), in memory. */
export const rememberValueFocus = (testId: string): void => { returnTo = testId; };
export function takeValueFocus(is: (testId: string) => boolean = () => true): string | null {
  if (returnTo === null || !is(returnTo)) return null;
  const id = returnTo; returnTo = null; return id;
}
