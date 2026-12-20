// STORY-078 AC1, AC2, AC4, AC7 (logic), AC8-AC11 (state machine). Pure logic with a fake clock; no platform code.
// Contract: docs/testing/SLICE2_ACCEPTANCE.md section 3.1. Prompt results are reported by the platform adapter:
// requestUnlock() opens the system prompt, then exactly one of authSucceeded() / authCancelled() follows.
import { describe, expect, it } from 'vitest';
import { BACKGROUND_LOCK_MS, DOCTOR_IDLE_MS, createAppLock } from '../src/app-lock.ts';

const MIN = 60_000;
function make(enabled = true) {
  let t = 1_000_000;
  const lock = createAppLock({ now: () => t, enabled });
  return { lock, advance: (ms: number) => { t += ms; }, jump: (ms: number) => { t = ms; } };
}
function unlocked(enabled = true) {
  const h = make(enabled);
  h.lock.requestUnlock();
  h.lock.authSucceeded();
  return h;
}

describe('STORY-078 lock after 5 minutes in the background (AC1)', () => {
  it('STORY-078 AC1 the constants are 5 minutes and 10 minutes', () => {
    expect(BACKGROUND_LOCK_MS).toBe(5 * MIN);
    expect(DOCTOR_IDLE_MS).toBe(10 * MIN);
  });

  it('STORY-078 AC1 returning after 4 min 59 s does not lock', () => {
    const { lock, advance } = unlocked();
    lock.background();
    advance(5 * MIN - 1000);
    lock.foreground();
    expect(lock.snapshot().locked).toBe(false);
    expect(lock.snapshot().dataVisible).toBe(true);
  });

  it('STORY-078 AC1 returning after exactly 5 min 0 s locks, and no data is visible', () => {
    const { lock, advance } = unlocked();
    lock.background();
    advance(5 * MIN);
    lock.foreground();
    expect(lock.snapshot()).toMatchObject({ locked: true, dataVisible: false });
  });

  it('STORY-078 AC1 one millisecond under the limit does not lock, the limit itself does (boundary is inclusive)', () => {
    const a = unlocked();
    a.lock.background(); a.advance(BACKGROUND_LOCK_MS - 1); a.lock.foreground();
    expect(a.lock.snapshot().locked).toBe(false);
    const b = unlocked();
    b.lock.background(); b.advance(BACKGROUND_LOCK_MS); b.lock.foreground();
    expect(b.lock.snapshot().locked).toBe(true);
  });

  it('STORY-078 AC1 several short trips do not add up: each background period is measured on its own', () => {
    const { lock, advance } = unlocked();
    for (let i = 0; i < 4; i++) { lock.background(); advance(2 * MIN); lock.foreground(); }
    expect(lock.snapshot().locked).toBe(false);
  });

  it('STORY-078 AC1 fails closed if the clock goes backwards while in the background', () => {
    const { lock, jump } = unlocked();
    lock.background();
    jump(1); // the clock moved back: elapsed would be negative
    lock.foreground();
    expect(lock.snapshot().locked).toBe(true);
  });

  it('STORY-078 AC1 with app lock off nothing locks, however long the app was away', () => {
    const { lock, advance } = make(false);
    lock.background(); advance(24 * 60 * MIN); lock.foreground();
    expect(lock.snapshot()).toMatchObject({ enabled: false, locked: false, dataVisible: true });
  });
});

describe('STORY-078 cold start and unlock (AC2, AC4)', () => {
  it('STORY-078 AC2 a cold start with app lock on shows the lock screen first: locked, nothing visible', () => {
    expect(make(true).lock.snapshot()).toMatchObject({ locked: true, dataVisible: false });
  });

  it('STORY-078 AC2 a cold start with app lock off opens the app', () => {
    expect(make(false).lock.snapshot()).toMatchObject({ locked: false, dataVisible: true });
  });

  it('STORY-078 AC4 while the system prompt is open no data is visible behind it', () => {
    const { lock } = make(true);
    lock.requestUnlock();
    expect(lock.snapshot()).toMatchObject({ locked: true, promptOpen: true, dataVisible: false });
  });

  it('STORY-078 AC4 cancelling or failing authentication leaves the app locked and hidden, and it can be retried', () => {
    const { lock } = make(true);
    lock.requestUnlock();
    lock.authCancelled();
    expect(lock.snapshot()).toMatchObject({ locked: true, promptOpen: false, dataVisible: false });
    lock.requestUnlock();
    lock.authSucceeded();
    expect(lock.snapshot()).toMatchObject({ locked: false, promptOpen: false, dataVisible: true });
  });

  it('STORY-078 AC3 success unlocks to where the user was (same doctor-mode flag as before the lock)', () => {
    const { lock } = unlocked();
    expect(lock.openDoctorMode()).toBe(true);
    lock.background();
    // back after under 5 minutes: not locked, still the same screen
    lock.foreground();
    expect(lock.snapshot()).toMatchObject({ locked: false, doctorMode: true });
  });

  it('STORY-078 AC4 an authentication success reported when no prompt was requested is ignored (cannot be forged by a stray event)', () => {
    const { lock } = make(true);
    lock.authSucceeded();
    expect(lock.snapshot()).toMatchObject({ locked: true, dataVisible: false });
  });
});

describe('STORY-078 turning app lock off needs authentication (AC7)', () => {
  it('STORY-078 AC7 requestDisable opens the prompt and the lock stays on until it succeeds', () => {
    const { lock } = unlocked();
    lock.requestDisable();
    expect(lock.snapshot()).toMatchObject({ enabled: true, promptOpen: true });
    lock.authSucceeded();
    expect(lock.snapshot()).toMatchObject({ enabled: false, locked: false });
  });

  it('STORY-078 AC7 cancelling the prompt keeps app lock on', () => {
    const { lock } = unlocked();
    lock.requestDisable();
    lock.authCancelled();
    expect(lock.snapshot()).toMatchObject({ enabled: true, promptOpen: false });
  });

  it('STORY-078 AC7 turning it on needs no authentication and applies from the next background period', () => {
    const { lock, advance } = make(false);
    lock.setEnabled(true);
    expect(lock.snapshot()).toMatchObject({ enabled: true, locked: false });
    lock.background(); advance(5 * MIN); lock.foreground();
    expect(lock.snapshot().locked).toBe(true);
  });

  it('STORY-078 AC7 disabling is impossible while locked (nobody can switch it off from the lock screen)', () => {
    const { lock } = make(true);
    lock.requestDisable();
    expect(lock.snapshot()).toMatchObject({ enabled: true, locked: true, promptOpen: false });
  });
});

describe('STORY-078 Doctor Mode and the lock (AC8-AC11, SR-14, OD-004)', () => {
  it('STORY-078 AC8 Doctor Mode opens from the unlocked app, shows no lock and nothing is editable', () => {
    const { lock } = unlocked();
    expect(lock.openDoctorMode()).toBe(true);
    expect(lock.snapshot()).toMatchObject({ doctorMode: true, locked: false, promptOpen: false, editable: false });
  });

  it('STORY-078 AC8 Doctor Mode cannot be opened from the lock screen', () => {
    const { lock } = make(true);
    expect(lock.openDoctorMode()).toBe(false);
    expect(lock.snapshot()).toMatchObject({ doctorMode: false, locked: true, dataVisible: false });
  });

  it.each(['button', 'back', 'home'] as const)('STORY-078 AC9 leaving Doctor Mode by %s asks for the lock before anything else is shown', (how) => {
    const { lock } = unlocked();
    lock.openDoctorMode();
    lock.exitDoctorMode(how);
    // still on Doctor Mode (no other screen or person shown) until authentication succeeds
    expect(lock.snapshot()).toMatchObject({ doctorMode: true, promptOpen: true });
    lock.authSucceeded();
    expect(lock.snapshot()).toMatchObject({ doctorMode: false, promptOpen: false, locked: false });
  });

  it('STORY-078 AC9 cancelling the prompt keeps Doctor Mode on screen', () => {
    const { lock } = unlocked();
    lock.openDoctorMode();
    lock.exitDoctorMode('back');
    lock.authCancelled();
    expect(lock.snapshot()).toMatchObject({ doctorMode: true, promptOpen: false, locked: false });
  });

  it('STORY-078 AC9 with app lock off there is no lock to ask for: leaving Doctor Mode is immediate', () => {
    const { lock } = make(false);
    lock.openDoctorMode();
    lock.exitDoctorMode('button');
    expect(lock.snapshot()).toMatchObject({ doctorMode: false, promptOpen: false });
  });

  it('STORY-078 AC10 after 10 minutes without a touch Doctor Mode closes to the lock screen; at 9 min 59 s it stays', () => {
    const a = unlocked();
    a.lock.openDoctorMode();
    a.advance(DOCTOR_IDLE_MS - 1000); a.lock.tick();
    expect(a.lock.snapshot()).toMatchObject({ doctorMode: true, locked: false });
    a.advance(1000); a.lock.tick();
    expect(a.lock.snapshot()).toMatchObject({ doctorMode: false, locked: true, dataVisible: false });
  });

  it('STORY-078 AC10 every touch restarts the 10 minutes', () => {
    const { lock, advance } = unlocked();
    lock.openDoctorMode();
    advance(9 * MIN); lock.doctorTouch();
    advance(9 * MIN); lock.tick();
    expect(lock.snapshot()).toMatchObject({ doctorMode: true, locked: false });
    advance(MIN); lock.tick();
    expect(lock.snapshot()).toMatchObject({ doctorMode: false, locked: true });
  });

  it('STORY-078 AC11 Doctor Mode in the background for 5 minutes follows the normal lock rule', () => {
    const { lock, advance } = unlocked();
    lock.openDoctorMode();
    lock.background(); advance(5 * MIN); lock.foreground();
    expect(lock.snapshot()).toMatchObject({ locked: true, dataVisible: false });
  });
});
