// STORY-087: which export is running right now, if any, kept outside the screen so that leaving the page with the browser's Back button does not drop a running export
// (the app keeps showing the export screen until it ends).
import { useSyncExternalStore } from 'react';

let running: 'mine' | 'family' | null = null;
const listeners = new Set<() => void>();
export function setExportRunning(scope: 'mine' | 'family' | null): void {
  running = scope;
  for (const l of listeners) l();
}
export const useExportRunning = (): 'mine' | 'family' | null => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => running, () => null);
