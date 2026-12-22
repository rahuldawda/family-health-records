// The Android queue of the disclaimer acknowledgement and its local memory (S5-B5, docs/security/S5-B5-plan.md 3.2, compliance Decision 8). Both live in expo-secure-store,
// next to the session tokens, and hold no name and no health data: the queue entry is core's { accountId, textVersion, ackedAt } (`ackedAt` is for the screen only, never sent);
// the memory is { accountId, textVersion }, set only after the server confirmed, so an acknowledged person is not shown the step offline. Both are removed with the session.
export interface AckPort { get(name: string): Promise<string | null>; set(name: string, value: string): Promise<void>; delete(name: string): Promise<void> }
export const ACK_QUEUE_NAME = 'disclaimer_ack';
export const ACK_FLAG_NAME = 'disclaimer_ack_confirmed';

export function createAckLocal(port: AckPort) {
  return {
    readQueue: async (): Promise<string | null> => port.get(ACK_QUEUE_NAME),
    writeQueue: async (raw: string): Promise<void> => port.set(ACK_QUEUE_NAME, raw),
    removeQueue: async (): Promise<void> => port.delete(ACK_QUEUE_NAME),
    localFlag: {
      async get(accountId: string, version: string): Promise<boolean> {
        try {
          const v = JSON.parse((await port.get(ACK_FLAG_NAME)) ?? 'null') as Record<string, unknown> | null;
          return !!v && v.accountId === accountId && v.textVersion === version && version !== '';
        } catch { return false; }
      },
      async set(accountId: string, version: string): Promise<void> { await port.set(ACK_FLAG_NAME, JSON.stringify({ accountId, textVersion: version })); },
    },
    /** Every way out of the account. */
    async clear(): Promise<void> {
      for (const n of [ACK_QUEUE_NAME, ACK_FLAG_NAME]) { try { await port.delete(n); } catch { /* another account's entry is never read */ } }
    },
  };
}
export type AckLocal = ReturnType<typeof createAckLocal>;
