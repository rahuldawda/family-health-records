// STORY-121 (web): whether the sidebar shows words beside its icons. Kept in this browser only, like the colours (appearance.ts): one word under one key, nothing
// about a person, never sent or logged, and no sign-out removes it. It is written only when the person presses the button.
import { useLayoutEffect, useSyncExternalStore } from 'react';

export const SIDEBAR_KEY = 'fhr.sidebar';
const SMALL = 'icons';

let choice: boolean | null | undefined; // true: icons, false: words, null: never chosen, undefined: not read yet
const listeners = new Set<() => void>();

function read(): boolean | null {
  try { const v = localStorage.getItem(SIDEBAR_KEY); return v === null ? null : v === SMALL; } catch { return null; }
}
const current = (): boolean | null => (choice === undefined ? (choice = read()) : choice);
const publish = (next: boolean | null): void => { choice = next; for (const l of listeners) l(); };

export function chooseSidebar(icons: boolean): void {
  try { localStorage.setItem(SIDEBAR_KEY, icons ? SMALL : 'words'); } catch { /* it applies now and is asked again next time */ }
  publish(icons);
}

/** Another open tab changed it. */
export function followSidebarInOtherTabs(): void {
  window.addEventListener('storage', (e) => { if (e.key === SIDEBAR_KEY || e.key === null) publish(read()); });
}

/** A phone on its side can be wider than 768 px. */
export const SIDEWAYS_PHONE = '(pointer: coarse) and (max-height: 30rem)';

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export function useMedia(query: string): boolean {
  const media = () => globalThis.window?.matchMedia?.(query);
  return useSyncExternalStore((l) => { const m = media(); m?.addEventListener('change', l); return () => { m?.removeEventListener('change', l); }; }, () => media()?.matches ?? false, () => false);
}

/** True: icons only. Until the person has chosen, the Standard sidebar starts as icons under 1200 px, where a list needs the room (look/components.md section 9); Calm starts with words at every width. */
export function useSidebarSmall(calm: boolean): boolean {
  const chosen = useSyncExternalStore(subscribe, current, () => null);
  const narrow = useMedia('(max-width: 74.99rem)');
  return chosen ?? (narrow && !calm);
}

/** From this width there is a sidebar; below it the bar at the bottom, where nothing of the sidebar is drawn. The same 48rem as the stylesheet. */
export const useWide = (): boolean => useMedia('(min-width: 48rem)');

/** The Standard look's laptop pages: from 48rem, but not on a phone held sideways, which keeps its phone layout (STORY-128). styles.css says the same for the sidebar. */
export function useLaptop(): boolean {
  const wide = useWide();
  const sideways = useMedia(SIDEWAYS_PHONE);
  return wide && !sideways;
}

/** Sets `data-compact` on the page while `on`: compact.css then gives the smaller sizes and the full width. On a phone in the Standard look it is `data-phone`, for phone.css (STORY-133). */
export function useCompactPages(on: boolean, phone = false): void {
  useLayoutEffect(() => { document.documentElement.toggleAttribute('data-compact', on); document.documentElement.toggleAttribute('data-phone', phone); }, [on, phone]);
}
