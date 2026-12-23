// STORY-089: what the update banner shows. No native imports, so the screens that draw the banner stay testable; useUpdateCheck.ts attaches the real check.
import type { UpdateCheck, UpdateOffer } from '@fhr/core';

export function createUpdateStore() {
  let check: UpdateCheck | null = null;
  let offer: UpdateOffer | null = null;
  const listeners = new Set<() => void>();
  const show = (next: UpdateOffer | null) => {
    if (next?.version === offer?.version && next?.downloadUrl === offer?.downloadUrl) return;
    offer = next;
    listeners.forEach((l) => l());
  };
  return {
    attach(c: UpdateCheck): void { check = c; },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    offer: (): UpdateOffer | null => offer,
    async refresh(): Promise<void> {
      if (check) show(await check.check());
    },
    async dismiss(): Promise<void> {
      const dismissed = offer;
      if (!dismissed) return;
      show(null);
      await check?.dismiss(dismissed.version);
    },
  };
}

export const updateStore = createUpdateStore();
