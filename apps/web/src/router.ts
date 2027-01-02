// A tiny History API router: the app has a handful of fixed paths and no router library. Unknown paths show the sign-in screen
// (or Home when signed in).
import { useEffect, useState } from 'react';
import { reviewReportIdOf } from './review/check/address.ts';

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
const REPORT_ADD = /^\/reports\/([A-Za-z0-9-]{1,64})\/add-value\/?$/;
/** STORY-127: the report id in /reports/<id>/add-value ("Add a missing value"), or null. It is a page of the report, so its route is `reportPage`. */
export const reportAddOf = (pathname: string): string | null => REPORT_ADD.exec(pathname)?.[1] ?? null;
const REPORT_PAGE = /^\/reports\/([A-Za-z0-9-]{1,64})\/page\/([1-9][0-9]{0,3})\/?$/;
/** The report id and page number in /reports/<id>/page/<n>, or null. */
export const reportPageOf = (pathname: string): { documentId: string; pageNo: number } | null => { const m = REPORT_PAGE.exec(pathname); return m ? { documentId: m[1]!, pageNo: Number(m[2]) } : null; };
export const routeOf = (pathname: string): RouteName => (REVIEW_VALUE.test(pathname) || reviewReportIdOf(pathname) ? 'review' : REPORT.test(pathname) ? 'report' : REPORT_PAGE.test(pathname) || REPORT_ADD.test(pathname) ? 'reportPage' : PERSON.test(pathname) ? 'familyPerson' : EC_PERSON.test(pathname) ? 'emergencyPerson' : PATHS[pathname.replace(/(.)\/+$/, '$1')] ?? 'home');

const EVENT = 'fhr:navigate';
const PLACE = 'fhrPlace';
let pushed = false;
/** Set while the screen on show has been opened by the person and not yet placed; a load, Back and Forward leave it unset. */
let opened = false;
export const takeOpened = (): boolean => { const was = opened; opened = false; return was; };
/** True once the person has moved inside the app, so a Back button on a public page has somewhere to go. */
export const hasInAppHistory = (): boolean => pushed;
/** A screen with work that is not saved may ask first: it gets what to do when the person goes on, and answers whether it holds them. One at a time; null when there is nothing to lose. */
let holdLeave: ((go: () => void) => boolean) | null = null;
let heldPath = '';
export const setLeaveHold = (hold: ((go: () => void) => boolean) | null): void => { holdLeave = hold; heldPath = hold ? globalThis.location?.pathname ?? '' : ''; };
// The browser's own Back: the address has changed already, so it is put back, and "Stay" stays. Registered here, before any screen: for an event of the window itself the browser asks the listeners in the order they came
// (capture or not), and the one that draws the other screen must not be first.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('popstate', (e) => {
    const path = heldPath;
    if (!holdLeave || location.pathname === path || !holdLeave(() => history.back())) return;
    e.stopImmediatePropagation();
    history.pushState(null, '', path);
  });
}
/** The one move. `mark` goes into the new entry itself: a screen that asks "leave?" first holds the move and the mark together, so the page that stays gets none. */
function move(path: string, replace: boolean, mark: Record<string, true> | null): void {
  if (holdLeave?.(() => move(path, replace, mark))) return;
  const from = globalThis.location?.pathname;
  if (replace) history.replaceState(null, '', path);
  else {
    // the place on the screen that is left, for `keepPlaceOnBack`; the entry's own state (Trends keeps a step there) stays
    if (typeof globalThis.window?.scrollY === 'number') history.replaceState({ ...(history.state as object | null), [PLACE]: window.scrollY }, '');
    history.pushState(mark, '', path); pushed = true;
  }
  // A new screen opens at its top. Back itself does not come through here.
  opened = !replace && globalThis.location?.pathname !== from;
  if (opened) window.scrollTo?.(0, 0);
  window.dispatchEvent(new Event(EVENT));
}
export function navigate(path: string, replace = false): void { move(path, replace, null); }

const SKIPS = 'fhrSkips';
/** Opens a screen past the list it belongs to (a person's emergency card from Home or Family): its own Back then returns here, not to that list. The mark is in the history entry, so it is there after a reload. */
export function navigatePast(path: string): void { move(path, false, { [SKIPS]: true }); }
/** Back from such a screen; false when it was not opened that way. */
export function backPast(): boolean { if ((history.state as Record<string, unknown> | null)?.[SKIPS] !== true) return false; history.back(); return true; }

/** Reads end after 10 s (core's api-fetch), so a page that is still too short then stays where it is. */
const PLACE_WAIT_MS = 12_000;
/** A page can be drawn from memory first, shrink to "Loading..." and grow again: the place is watched this long after it was reached. */
const PLACE_SETTLE_MS = 1_000;

/**
 * Back returns to the place the person left. The browser does this itself only when the page is tall enough at once; a screen that loads first is short, and the browser would stop near its top.
 * So the place is set when the page has grown to it. It never works against the person: any touch, key, wheel or press ends it, and a page that is tall enough and stays where it was put is moved once.
 * What takes the place away again without the person is looked for:
 *  - the page gets short and the browser moves it up. Every change of the page is looked at, not only every frame: between two frames it can get short and tall again;
 *  - that happens after the first second, when a second read draws "Loading..." once more;
 *  - the browser puts the page higher up right after it was placed.
 */
export function keepPlaceOnBack(): () => void {
  const TOUCHED = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'click']; // a screen reader presses with a click alone
  let stop = () => {};
  const back = () => {
    opened = false;
    stop();
    const { [PLACE]: y, ...rest } = (history.state ?? {}) as Record<string, unknown>;
    if (typeof y !== 'number') return;
    // Used once: from here the person's newer place counts, also when they leave this screen in a way that keeps none (a step inside Trends, Back, Forward).
    history.replaceState(rest, '');
    if (history.scrollRestoration === 'manual') return;
    const path = location.pathname;
    const began = Date.now();
    let short = true; let reached = 0; let frame = 0; let changes: MutationObserver | null = null;
    stop = () => { cancelAnimationFrame(frame); changes?.disconnect(); for (const e of TOUCHED) window.removeEventListener(e, stop, true); };
    const over = () => location.pathname !== path || Date.now() - began > PLACE_WAIT_MS;
    const isShort = () => document.documentElement.scrollHeight - window.innerHeight < y - 1; // 1: a zoomed page has parts of a pixel
    const step = () => {
      frame = 0;
      if (over()) { stop(); return; }
      if (!short && Date.now() - reached > PLACE_SETTLE_MS) return; // no more frames; the changes of the page are still looked at
      if (isShort()) short = true;
      else if (short) { short = false; reached = Date.now(); window.scrollTo(0, y); }
      else if (window.scrollY < y - 2) window.scrollTo(0, y);
      frame = requestAnimationFrame(step);
    };
    if (typeof MutationObserver === 'function') {
      changes = new MutationObserver(() => {
        if (over()) { stop(); return; }
        if (short || !isShort()) return;
        short = true;
        if (!frame) frame = requestAnimationFrame(step);
      });
      changes.observe(document.body, { childList: true, subtree: true });
    }
    for (const e of TOUCHED) window.addEventListener(e, stop, { capture: true, passive: true });
    frame = requestAnimationFrame(step);
  };
  window.addEventListener('popstate', back);
  return () => { stop(); window.removeEventListener('popstate', back); };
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
