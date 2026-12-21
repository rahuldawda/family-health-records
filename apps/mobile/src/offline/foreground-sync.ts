// S5-B3, ADR-006 (L-B3-3): the offline copy is refreshed when the app comes to the front, not only when a card opens, so a card the server no longer lets this phone keep (a handover, a withdrawn consent, a demoted caregiver)
// leaves the phone soon. Debounced: at most one run at a time and one per `minGapMs`. Nothing here reads, logs or prints a card; a failure is swallowed (the next foreground tries again).
import type { OfflineCardRow } from '@fhr/core';
import type { ServerCard } from './emergency-store.ts';

export const FOREGROUND_SYNC_GAP_MS = 60_000;

export function toServerCards(cards: OfflineCardRow[]): ServerCard[] {
  return cards.map((c) => ({
    profileId: c.profile_id, profileName: c.profile_name, birthDate: c.birth_date, updatedAt: c.updated_at,
    row: { blood_group: c.blood_group, allergies: c.allergies, conditions: c.conditions, medicines: c.medicines, contact_name: c.contact_name, contact_relationship: c.contact_relationship, contact_phone: c.contact_phone, contact_told_at: c.contact_told_at },
  }));
}

export function createForegroundSync(o: { run: () => Promise<void>; now: () => number; minGapMs?: number }) {
  const gap = o.minGapMs ?? FOREGROUND_SYNC_GAP_MS;
  let last = -Infinity; let running = false;
  return {
    /** Call when the app becomes active. Returns true when a run was started. */
    async onActive(): Promise<boolean> {
      const t = o.now();
      if (running || (t >= last && t - last < gap)) return false;
      running = true; last = t;
      try { await o.run(); } catch { /* the next foreground tries again */ } finally { running = false; }
      return true;
    },
  };
}
