// A link that arrives while the app is still booting (an invite tapped in WhatsApp cold-starts the app with it) is kept and acted on once, when boot is done.
// The newest early link wins; nothing is dropped and nothing is acted on twice. After boot a link is acted on at once.
export type Link = { url: string; kind: 'initial' | 'event' };

export function createLinkInbox(act: (url: string, kind: Link['kind']) => void) {
  let booted = false;
  let early: Link | null = null;
  return {
    receive(url: string, kind: Link['kind']): void {
      if (!booted) { early = { url, kind }; return; }
      act(url, kind);
    },
    /** The link the app was launched with: acted on unless a newer link already arrived during boot (that one wins). */
    receiveInitial(url: string): void {
      if (booted) act(url, 'initial'); else early ??= { url, kind: 'initial' };
    },
    /** Boot is done: the early link, if any, is acted on now. */
    bootDone(): void {
      booted = true;
      const l = early; early = null;
      if (l) act(l.url, l.kind);
    },
  };
}
