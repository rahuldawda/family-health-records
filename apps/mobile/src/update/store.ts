// STORY-089: what Home and About show about an update. No native imports, so those screens stay testable; useUpdateCheck.ts attaches the real check.
import type { UpdateCheck, UpdateOffer } from '@fhr/core';

export interface UpdateView {
  /** For Home: null once dismissed. */
  offer: UpdateOffer | null;
  /** For About: the newer version, dismissed or not. */
  available: UpdateOffer | null;
  /** What happened after "Download": kept until the app closes. */
  download: 'none' | 'started' | 'failed';
}

const same = (a: UpdateOffer | null, b: UpdateOffer | null) => a?.version === b?.version && a?.downloadUrl === b?.downloadUrl;

export function createUpdateStore() {
  let check: UpdateCheck | null = null;
  let view: UpdateView = { offer: null, available: null, download: 'none' };
  let pressedFor: string | null = null; // the version whose "Download" was tapped
  const listeners = new Set<() => void>();
  let homes = 0; // Home banners on screen
  let held: UpdateOffer | null = null; // found while Home was on screen: drawn later, so that it cannot move a button under a finger
  const show = (change: Partial<UpdateView>) => {
    const next = { ...view, ...change };
    if (same(next.offer, view.offer) && same(next.available, view.available) && next.download === view.download) return;
    view = next;
    listeners.forEach((l) => l());
  };
  const apply = (offer: UpdateOffer | null, available: UpdateOffer | null) => {
    held = offer && !view.offer && homes > 0 ? offer : null;
    // a newer version than the one whose download was tapped starts clean; losing the connection for a moment does not
    show({ offer: held ? null : offer, available, download: available && available.version !== pressedFor ? 'none' : view.download });
  };
  /** The app came to the front, or no Home is on screen: what was held back may be drawn. */
  const reveal = () => {
    if (!held) return;
    const offer = held;
    held = null;
    show({ offer });
  };
  return {
    reveal,
    /** A Home banner is on screen (also while it draws nothing); call the answer when it goes. */
    homeShown(): () => void {
      homes += 1;
      return () => { homes -= 1; if (homes === 0) reveal(); };
    },
    attach(c: UpdateCheck): void { check = c; },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    view: (): UpdateView => view,
    async refresh(): Promise<void> {
      if (!check) return;
      // what is saved first: it may be drawn before GitHub has answered
      const saved = await check.saved();
      if (saved.available) apply(saved.offer, saved.available);
      // together, so that the two share one request
      const [offer, available] = await Promise.all([check.check(), check.latest()]);
      apply(offer, available);
    },
    async dismiss(): Promise<void> {
      const dismissed = view.offer;
      if (!dismissed) return;
      show({ offer: null });
      await check?.dismiss(dismissed.version);
    },
    /** Hands the address to the browser; says so if that could not be done. */
    async download(url: string, open: (url: string) => Promise<unknown>): Promise<void> {
      pressedFor = view.available?.version ?? null;
      show({ download: 'started' });
      try { await open(url); } catch { show({ download: 'failed' }); }
    },
  };
}

export const updateStore = createUpdateStore();
