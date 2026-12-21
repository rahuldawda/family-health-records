import { describe, expect, it, vi } from 'vitest';
import { createForegroundSync, toServerCards } from '../src/offline/foreground-sync.ts';

describe('STORY-051 L-B3-3 the offline copy is refreshed when the app comes to the front', () => {
  it('STORY-051 runs on the first foreground, then not again inside the gap, then again after it', async () => {
    let t = 1000; const run = vi.fn(async () => {});
    const s = createForegroundSync({ run, now: () => t, minGapMs: 60_000 });
    expect(await s.onActive()).toBe(true); t += 59_999; expect(await s.onActive()).toBe(false); t += 1; expect(await s.onActive()).toBe(true);
    expect(run).toHaveBeenCalledTimes(2);
  });
  it('STORY-051 never two runs at once, and a failing run does not throw or block the next one', async () => {
    let t = 0; let release: () => void = () => {}; const run = vi.fn(() => new Promise<void>((r) => { release = r; }));
    const s = createForegroundSync({ run, now: () => t, minGapMs: 10 });
    const first = s.onActive(); t += 100; expect(await s.onActive()).toBe(false); release(); await first;
    const bad = createForegroundSync({ run: async () => { throw new Error('x'); }, now: () => t, minGapMs: 10 });
    await expect(bad.onActive()).resolves.toBe(true); t += 100; await expect(bad.onActive()).resolves.toBe(true);
  });
  it('STORY-051 a clock that went backwards does not block the sync', async () => {
    let t = 5000; const run = vi.fn(async () => {}); const s = createForegroundSync({ run, now: () => t, minGapMs: 60_000 });
    await s.onActive(); t = 10; expect(await s.onActive()).toBe(true);
  });
  it('STORY-051 the server rows become store rows with the same fields', () => {
    const r = toServerCards([{ profile_id: 'p', profile_name: 'N', birth_date: '2000-01-01', updated_at: 'u', blood_group: 'O+', allergies: [], conditions: [], medicines: [], contact_name: null, contact_relationship: null, contact_phone: null, contact_told_at: null } as never]);
    expect(r[0]).toMatchObject({ profileId: 'p', profileName: 'N', birthDate: '2000-01-01', updatedAt: 'u', row: { blood_group: 'O+' } });
  });
});
