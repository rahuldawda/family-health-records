// Links that arrive while no AppRoot is listening: before React has mounted it, or while the error screen has replaced it. Android delivers a link to a running (or just
// starting) app as an event, and React Native drops an event that nobody is listening for, so an invite tapped in WhatsApp just as the app starts could be lost (the
// STORY-091 and STORY-067 flake). This module is imported first by app/_layout.tsx, so its listener is registered when the JavaScript runs. A link is kept only while
// AppRoot is not listening (AppRoot's own listener sees every other link), and it is handed over once: a remount or a retry never sees an old link again (STORY-096).
import * as Linking from 'expo-linking';

export function createEarlyLinks() {
  let kept: string | null = null;
  let listening = false;
  return {
    onUrl(url: string): void { if (!listening) kept = url; },
    /** AppRoot calls this when it starts listening (true) and when it goes away (false). */
    setListening(on: boolean): void { listening = on; },
    /** The newest link that arrived while nobody listened, once. */
    take(): string | null { const l = kept; kept = null; return l; },
  };
}

const early = createEarlyLinks();
Linking.addEventListener('url', (e) => early.onUrl(e.url));
export const takeEarlyLink = early.take;
export const setAppListening = early.setListening;
