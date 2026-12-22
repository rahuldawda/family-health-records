// Links that arrive before React has mounted AppRoot. Android delivers a link to a running (or just starting) app as an event, and React Native drops an event
// that nobody is listening for yet, so an invite tapped in WhatsApp just as the app starts could be lost (the STORY-091 and STORY-067 flake). This module is
// imported first by app/_layout.tsx, so its listener is registered as soon as the JavaScript runs, not when the first screen mounts. AppRoot takes what was kept.
import * as Linking from 'expo-linking';

let kept: string | null = null;
Linking.addEventListener('url', (e) => { kept = e.url; });

/** The newest link that arrived before AppRoot was listening, once. */
export function takeEarlyLink(): string | null {
  const l = kept; kept = null;
  return l;
}
