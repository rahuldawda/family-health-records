// The web queue of the disclaimer acknowledgement (S5-B5, docs/security/S5-B5-plan.md 3.2): one localStorage key, `fhr.disclaimerAck`, holding exactly { accountId, textVersion, ackedAt }
// (the rules for the value are core's: queueAck and parseQueued). The session store's `clear()` removes it on every way out of the account.
import { DISCLAIMER_QUEUE_KEY } from '@fhr/core';
import type { KeyValue } from './session-store.ts';

export function createAckQueueStore(storage: KeyValue) {
  return {
    readQueue: async (): Promise<string | null> => storage.getItem(DISCLAIMER_QUEUE_KEY),
    writeQueue: async (raw: string): Promise<void> => { storage.setItem(DISCLAIMER_QUEUE_KEY, raw); },
    removeQueue: async (): Promise<void> => { storage.removeItem(DISCLAIMER_QUEUE_KEY); },
  };
}
