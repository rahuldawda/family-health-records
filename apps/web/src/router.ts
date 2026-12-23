// A tiny History API router: the app has a handful of fixed paths and no router library. Unknown paths show the sign-in screen
// (or Home when signed in).
import { useEffect, useState } from 'react';

export type RouteName = 'home' | 'join' | 'privacy' | 'deleteAccount' | 'settings' | 'settingsPrivacy' | 'exportMine' | 'exportFamily' | 'settingsDelete' | 'settingsLook' | 'settingsAbout' | 'reports' | 'trends'
  | 'more' | 'family' | 'familyAdd' | 'familyRoles' | 'familyTransfer' | 'familyInvite' | 'familyInvites' | 'familyLeave' | 'familyRequests' | 'activity' | 'familyPerson' | 'emergency' | 'emergencyPerson' | 'report' | 'reportPage' | 'review';
const PATHS: Record<string, RouteName> = {
  '/': 'home', '/join': 'join', '/privacy': 'privacy', '/delete-account': 'deleteAccount', '/settings': 'settings', '/settings/privacy': 'settingsPrivacy', '/settings/privacy/download': 'exportMine', '/settings/privacy/export-family': 'exportFamily', '/settings/privacy/delete': 'settingsDelete', '/settings/look': 'settingsLook', '/settings/about': 'settingsAbout', '/reports': 'reports', '/trends': 'trends',
  '/more': 'more', '/family': 'family', '/family/add': 'familyAdd', '/family/roles': 'familyRoles', '/family/transfer': 'familyTransfer',
  '/family/invite': 'familyInvite', '/family/invites': 'familyInvites', '/family/leave': 'familyLeave', '/family/requests': 'familyRequests', '/activity': 'activity', '/emergency': 'emergency', '/values-to-check': 'review',
};
export const pathOf = (r: RouteName): string => Object.entries(PATHS).find(([, v]) => v === r)?.[0] ?? '/';
const EC_PERSON = /^\/emergency\/([A-Za-z0-9-]{1,64})\/?$/;
/** The profile id in /emergency/<id>, or null. */
export const emergencyIdOf = (pathname: string): string | null => EC_PERSON.exec(pathname)?.[1] ?? null;
const PERSON = /^\/family\/person\/([A-Za-z0-9-]{1,64})\/?$/;
/** The profile id in /family/person/<id>, or null. */
export const personIdOf = (pathname: string): string | null => PERSON.exec(pathname)?.[1] ?? null;
const REVIEW_VALUE = /^\/values-to-check\/([A-Za-z0-9-]{1,64})\/?$/;
/** The value id in /values-to-check/<id>, or null. Ids only: no test, value or name is ever in the address. */
export const reviewValueIdOf = (pathname: string): string | null => REVIEW_VALUE.exec(pathname)?.[1] ?? null;
const REPORT = /^\/reports\/([A-Za-z0-9-]{1,64})\/?$/;
/** The report id in /reports/<id>, or null. */
export const reportIdOf = (pathname: string): string | null => REPORT.exec(pathname)?.[1] ?? null;
const REPORT_PAGE = /^\/reports\/([A-Za-z0-9-]{1,64})\/page\/([1-9][0-9]{0,3})\/?$/;
/** The report id and page number in /reports/<id>/page/<n>, or null. */
export const reportPageOf = (pathname: string): { documentId: string; pageNo: number } | null => { const m = REPORT_PAGE.exec(pathname); return m ? { documentId: m[1]!, pageNo: Number(m[2]) } : null; };
export const routeOf = (pathname: string): RouteName => (REVIEW_VALUE.test(pathname) ? 'review' : REPORT.test(pathname) ? 'report' : REPORT_PAGE.test(pathname) ? 'reportPage' : PERSON.test(pathname) ? 'familyPerson' : EC_PERSON.test(pathname) ? 'emergencyPerson' : PATHS[pathname.replace(/(.)\/+$/, '$1')] ?? 'home');

const EVENT = 'fhr:navigate';
let pushed = false;
/** True once the person has moved inside the app, so a Back button on a public page has somewhere to go. */
export const hasInAppHistory = (): boolean => pushed;
export function navigate(path: string, replace = false): void {
  const from = globalThis.location?.pathname;
  if (replace) history.replaceState(null, '', path); else { history.pushState(null, '', path); pushed = true; }
  // A new screen opens at its top. Scrolling after the push leaves the old entry's place for the browser to restore on Back; Back itself does not come through here.
  if (!replace && globalThis.location?.pathname !== from) window.scrollTo?.(0, 0);
  window.dispatchEvent(new Event(EVENT));
}

export function useRoute(): RouteName {
  const [route, setRoute] = useState<RouteName>(() => routeOf(location.pathname));
  useEffect(() => {
    const on = () => setRoute(routeOf(location.pathname));
    window.addEventListener('popstate', on);
    window.addEventListener(EVENT, on);
    return () => { window.removeEventListener('popstate', on); window.removeEventListener(EVENT, on); };
  }, []);
  return route;
}

/** Click handler for an in-app link: modified clicks (new tab) stay with the browser. */
export function onLinkClick(path: string) {
  return (e: { preventDefault(): void; button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(path);
  };
}
