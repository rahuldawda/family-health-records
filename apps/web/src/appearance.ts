// STORY-102 (web): the saved colours and mode while the app runs. public/appearance-boot.js has applied them before this script ran; here a change
// is applied, saved and followed from other tabs. The choice stays in this browser: no request, no log line, and no sign-out or wipe removes it.
import { useSyncExternalStore } from 'react';
import { APPEARANCE_KEY, DEFAULT_APPEARANCE, parseAppearance, storedAppearance, type Appearance } from '@fhr/core';

export interface AppearanceState extends Appearance {
  /** The group whose last choice could not be saved: it applies now and is lost when the app is closed. */
  unsaved: 'palette' | 'mode' | null;
}

let state: AppearanceState | null = null;
const listeners = new Set<() => void>();

function read(): Appearance {
  try { return parseAppearance(localStorage.getItem(APPEARANCE_KEY)); } catch { return DEFAULT_APPEARANCE; }
}
const current = (): AppearanceState => (state ??= { ...read(), unsaved: null });

/** The same attributes the boot script sets. "Same as device" is no `data-mode`: the stylesheet then follows the device, also while the page is open. */
function apply({ palette, mode }: Appearance): void {
  const root = document.documentElement;
  root.setAttribute('data-palette', palette);
  if (mode === 'system') root.removeAttribute('data-mode'); else root.setAttribute('data-mode', mode);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', mode === 'system' ? 'light dark' : mode);
}

function publish(next: AppearanceState): void {
  state = next;
  apply(next);
  for (const l of listeners) l();
}

export function chooseAppearance(group: 'palette' | 'mode', change: Partial<Appearance>): void {
  const { palette, mode } = { ...current(), ...change };
  let unsaved: AppearanceState['unsaved'] = null;
  try { localStorage.setItem(APPEARANCE_KEY, storedAppearance({ palette, mode })); } catch { unsaved = group; }
  publish({ palette, mode, unsaved });
}

/** Another open tab changed the choice (a removed key or a cleared store means the defaults). */
export function followOtherTabs(): void {
  window.addEventListener('storage', (e) => { if (e.key === APPEARANCE_KEY || e.key === null) publish({ ...read(), unsaved: null }); });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useAppearance = (): AppearanceState => useSyncExternalStore(subscribe, current, current);
