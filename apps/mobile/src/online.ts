// Connectivity for the Android app (STORY-073: the Calm shell's offline banner). One source of truth, @react-native-community/netinfo 12.0.1
// (MIT, the version Expo SDK 58.1.4 pins). It reads the phone's own "is a network up" state through ConnectivityManager and makes no network
// request of its own: reachabilityShouldRun is turned off so the library's HTTP probe (clients3.google.com) can never run.
// Unknown counts as online: only an explicit "not connected" is offline, and any failure of the check leaves the person online.
// Nothing is logged.
import NetInfo from '@react-native-community/netinfo';

export function isOnline(state: { isConnected?: boolean | null }): boolean {
  return state.isConnected !== false;
}

// Once for the whole app: every call of configure() stops all the listeners added before it (the library's own words), so a second watcher would leave the first one deaf.
let configured = false;
function configureOnce(): void {
  if (configured) return;
  NetInfo.configure({ reachabilityShouldRun: () => false });
  configured = true;
}

/** Calls `onChange` with the current value now and on every change; returns the stop function. Several may watch at the same time. Never throws. */
export function watchOnline(onChange: (online: boolean) => void): () => void {
  try {
    configureOnce();
    const stop = NetInfo.addEventListener((state) => onChange(isOnline(state)));
    return () => { try { stop(); } catch { /* nothing to undo */ } };
  } catch {
    return () => {};
  }
}

/** The phone's connection right now (one read, no request). Unknown or a failed read counts as online, as everywhere here. */
export async function phoneOnline(): Promise<boolean> {
  try { configureOnce(); return isOnline(await NetInfo.fetch()); } catch { return true; }
}
