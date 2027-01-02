// STORY-121 (web): whether the sidebar shows words beside its icons. Kept in this browser only, like the colours (appearance.ts): one word under one key, nothing
// about a person, never sent or logged, and no sign-out removes it. It is written only when the person presses the button.
import { useSyncExternalStore } from 'react';

export const SIDEBAR_KEY = 'fhr.sidebar';
const SMALL = 'icons';

let small: boolean | null = null;
const listeners = new Set<() => void>();

function read(): boolean {
  try { return localStorage.getItem(SIDEBAR_KEY) === SMALL; } catch { return false; }
}
const current = (): boolean => (small ??= read());
const publish = (next: boolean): void => { small = next; for (const l of listeners) l(); };

export function chooseSidebar(icons: boolean): void {
  try { localStorage.setItem(SIDEBAR_KEY, icons ? SMALL : 'words'); } catch { /* it applies now and is asked again next time */ }
  publish(icons);
}

/** Another open tab changed it. */
export function followSidebarInOtherTabs(): void {
  window.addEventListener('storage', (e) => { if (e.key === SIDEBAR_KEY || e.key === null) publish(read()); });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** True: icons only. */
export const useSidebarSmall = (): boolean => useSyncExternalStore(subscribe, current, () => false);

// From this width there is a sidebar; below it the bar at the bottom, where nothing of the sidebar is drawn. The same 48rem as the stylesheet.
const WIDE = '(min-width: 48rem)';
const media = () => globalThis.window?.matchMedia?.(WIDE);
const onWidth = (l: () => void) => { const m = media(); m?.addEventListener('change', l); return () => { m?.removeEventListener('change', l); }; };
export const useWide = (): boolean => useSyncExternalStore(onWidth, () => media()?.matches ?? false, () => false);
