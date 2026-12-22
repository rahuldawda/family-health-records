// App lock state machine (STORY-078, docs/testing/SLICE2_ACCEPTANCE.md 3.1). Pure: the clock is injected and the platform
// adapter reports prompt results. Rules: a cold start with the lock on is locked; returning after 5 minutes or more (or after
// the clock went backwards) locks; no data is visible while locked; Doctor Mode exists only while unlocked, so every lock
// closes it.
export const BACKGROUND_LOCK_MS = 300_000;
export const DOCTOR_IDLE_MS = 600_000;

export interface AppLockOptions {
  now: () => number; enabled: boolean;
  /** A positive integer below the 5-minute default shortens the background wait (E2E builds only); anything else is ignored, so an option can never lengthen it. */
  backgroundMs?: number;
}
export interface AppLockSnapshot {
  enabled: boolean;
  locked: boolean;
  promptOpen: boolean;
  dataVisible: boolean;
  doctorMode: boolean;
  editable: boolean;
}
type Pending = 'unlock' | 'disable' | 'exit_doctor' | null;

export function createAppLock(o: AppLockOptions) {
  let enabled = o.enabled;
  let locked = o.enabled;
  let pending: Pending = null;
  let doctorMode = false;
  let backgroundAt: number | null = null;
  let lastTouch = 0;
  const backgroundLimit = Number.isInteger(o.backgroundMs) && o.backgroundMs! > 0 && o.backgroundMs! < BACKGROUND_LOCK_MS ? o.backgroundMs! : BACKGROUND_LOCK_MS;

  const lock = () => { locked = true; doctorMode = false; pending = null; };
  const elapsedTooLong = (since: number, limit: number) => { const e = o.now() - since; return e < 0 || e >= limit; };

  return {
    snapshot(): AppLockSnapshot {
      return { enabled, locked, promptOpen: pending !== null, dataVisible: !locked, doctorMode, editable: !doctorMode };
    },
    background() { if (backgroundAt === null) backgroundAt = o.now(); },
    foreground() {
      if (backgroundAt === null) return;
      const since = backgroundAt;
      backgroundAt = null;
      if (enabled && elapsedTooLong(since, backgroundLimit)) lock();
    },
    requestUnlock() { if (locked && pending === null) pending = 'unlock'; },
    authSucceeded() {
      const p = pending;
      pending = null;
      if (p === 'unlock') { locked = false; lastTouch = o.now(); }
      else if (p === 'disable') { enabled = false; locked = false; }
      else if (p === 'exit_doctor') doctorMode = false;
    },
    authCancelled() { pending = null; },
    requestDisable() { if (enabled && !locked && pending === null) pending = 'disable'; },
    setEnabled(b: boolean) { enabled = b; if (!b) { locked = false; pending = null; } },
    openDoctorMode(): boolean {
      if (locked) return false;
      doctorMode = true;
      lastTouch = o.now();
      return true;
    },
    exitDoctorMode(_how: 'button' | 'back' | 'home') {
      if (!doctorMode || locked) return;
      if (!enabled) { doctorMode = false; return; }
      if (pending === null) pending = 'exit_doctor';
    },
    doctorTouch() { if (doctorMode) lastTouch = o.now(); },
    tick() {
      if (!doctorMode) return;
      if (elapsedTooLong(lastTouch, DOCTOR_IDLE_MS)) {
        if (enabled) lock(); else doctorMode = false;
      }
    },
  };
}
export type AppLock = ReturnType<typeof createAppLock>;
