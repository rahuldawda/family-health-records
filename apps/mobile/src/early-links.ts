// The one place incoming links enter the app (STORY-067, STORY-096): an invite tapped in WhatsApp must reach AppRoot exactly once, however early it arrives.
// React Native's `url` event alone is not enough: Android hands a link to a running or just starting app once, and React Native drops it when the React context does not
// exist yet (ReactHostImpl.onNewIntent) or when the JavaScript has not registered a listener yet. expo-linking also keeps the newest link natively (getLinkingURL), set
// by its activity listener before React Native is told (ReactActivityDelegateWrapper.onNewIntent), so a link the event missed is still there when this module runs.
// The order below leaves no gap: listen first, then read the kept link once per JavaScript run. It is read only once, so a remount, a retry after the error screen or a
// recreated activity never sees an old link again. The link holds the invite token: it stays in memory only, the native copy is cleared, and nothing here logs it.
// app/_layout.tsx imports this module first.
import * as Linking from 'expo-linking';

/** How a link reached JavaScript: React Native's event, expo-linking's kept copy, or React Native's launch link. */
export type LinkSource = 'event' | 'native' | 'initial';
export type LinkHandler = (url: string, source: LinkSource) => void;
/** A link read from a kept copy can also still arrive as an event queued before the read: the same address within this time is that one delivery, not a second tap. */
export const ECHO_MS = 5000;

export function createEarlyLinks(now: () => number = Date.now) {
  let kept: { url: string; source: LinkSource } | null = null;
  let handler: LinkHandler | null = null;
  let seen = false;
  let recovered: { url: string; at: number } | null = null;
  const deliver = (url: string, source: LinkSource): void => {
    seen = true;
    if (handler) handler(url, source); else kept = { url, source };
  };
  return {
    onEvent(url: string): void {
      const echo = recovered; recovered = null;
      if (echo && echo.url === url && now() - echo.at < ECHO_MS) return;
      deliver(url, 'event');
    },
    /** A link read from a kept copy. The launch link ('initial') counts only when no link has been seen at all, so it never replaces or repeats a newer one. */
    onRecovered(url: string, source: 'native' | 'initial'): void {
      if (source === 'initial' && seen) return;
      recovered = { url, at: now() };
      deliver(url, source);
    },
    /** AppRoot listens here. A link that arrived while nobody listened (before it mounted, or while the error screen replaced it) is handed over at once, one time. */
    subscribe(next: LinkHandler): () => void {
      handler = next;
      const waiting = kept; kept = null;
      if (waiting) next(waiting.url, waiting.source);
      return () => { if (handler === next) handler = null; };
    },
  };
}

type LinkingPort = Pick<typeof Linking, 'addEventListener' | 'getLinkingURL' | 'clearInitialURL' | 'getInitialURL'>;

/** Connects the keeper to the phone's two sources of links. Nothing here waits: a launch link that is never answered holds no other link back. */
export function connectEarlyLinks(early: ReturnType<typeof createEarlyLinks>, linking: LinkingPort): void {
  // without the kept copy (not Android, or the native module failed) the events still work
  const forget = (): void => { try { linking.clearInitialURL(); } catch { /* nothing kept to clear */ } };
  linking.addEventListener('url', (e) => { forget(); early.onEvent(e.url); });
  try {
    const url = linking.getLinkingURL();
    if (url) { forget(); early.onRecovered(url, 'native'); }
  } catch { /* no kept copy to read */ }
  try {
    void linking.getInitialURL().then((url) => { if (url) early.onRecovered(url, 'initial'); }, () => { /* no launch link */ });
  } catch { /* no launch link */ }
}

const early = createEarlyLinks();
connectEarlyLinks(early, Linking);
export const subscribeLinks = early.subscribe;
