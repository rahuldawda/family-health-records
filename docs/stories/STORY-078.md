# STORY-078: App lock with fingerprint, face or PIN; locks after 5 minutes in the background

- **Role:** a parent whose grandchildren borrow the phone.
- **Goal:** the app asks for fingerprint, face or the phone's PIN after it has been in the background for 5 minutes.
- **Reason:** REQ-029 "Locks after 5 minutes in the background".
- **Linked:** REQ-029, REQ-017 (Doctor Mode "no lock"), REQ-030, SR-14
- **Size:** one PR (lock state machine in `packages/core`, Android biometric prompt via the Keystore/biometric module, lock screen).

## Acceptance criteria
1. **Given** app lock on, **when** the app returns to the foreground after 4 min 59 s in the background, **then** it does not lock; **after** 5 min 0 s, **then** it shows the lock screen before any health data is drawn. *(unit: `packages/core/test/STORY-078.lock-timer.test.ts` with a fake clock)*
2. **Given** a cold start (process killed) with app lock on, **then** the lock screen shows first. *(unit: same file; UI-mobile: `e2e/mobile/STORY-078-app-lock.yaml`)*
3. **Given** the lock screen, **when** the user authenticates with fingerprint, face or the device PIN/pattern/password (system prompt allowing device credential), **then** the app unlocks to where it was. *(UI-mobile: same flow, using the emulator's fingerprint simulation)*
4. **Given** authentication is cancelled or fails, **then** the app stays locked and no data is visible behind the prompt. *(UI-mobile: same flow)*
5. **Given** any screen that shows records, **then** the window is marked secure (`FLAG_SECURE`), so no record contents appear in the recent-apps thumbnail or in screenshots; the visit summary is the way to share (OD-020, decided 19 Dec 2026). *(UI-mobile: `apps/mobile/test/STORY-078.secure-window.test.ts`)*
6. **Given** a device with no screen lock set, **when** the user turns on app lock, **then** the app explains that the phone needs a screen lock first and links to system settings. *(UI-mobile: `apps/mobile/test/STORY-078.lock-settings.test.tsx`)*
7. **Given** settings, **then** app lock can be turned on and off; turning it off requires authenticating first. *(UI-mobile: same file)*
8. **Given** an unlocked app, **when** Doctor Mode is opened, **then** no lock appears and nothing is editable while it is shown; Doctor Mode cannot be opened from the lock screen. *(unit: lock-timer test file; UI-mobile: `e2e/mobile/STORY-078-doctor-mode-exit.yaml`)*
9. **SR-14, OD-004 (decided 19 Dec 2026). Given** Doctor Mode is shown, **when** the user leaves it (its exit button, system Back, or home/recents), **then** the app lock prompt appears before any other screen or person is shown; cancelling keeps Doctor Mode on screen. *(unit: lock-timer test file; UI-mobile: same flow)*
10. **SR-14, OD-004. Given** Doctor Mode is shown and nobody touches the screen for 10 minutes, **then** it closes to the lock screen; at 9 min 59 s it stays open. *(unit: lock-timer test file with a fake clock)*
11. **Given** Doctor Mode is backgrounded for 5 minutes, **then** the normal lock rule (criterion 1) applies. *(unit: lock-timer test file)*
12. **Given** Doctor Mode on the web (no app lock there, OD-004), **then** Back returns to the app, and after 10 minutes without input the tab signs out; at 9 min 59 s it stays signed in. *(UI-web: `e2e/web/STORY-078-doctor-mode-web.spec.ts` with a fake clock)*
(Considered and not chosen: leaving Doctor Mode without unlock.)

## Edge cases
- Empty: not applicable.
- Error: biometric hardware unavailable falls back to device credential.
- Offline: works fully offline.
- Permissions: applies to every role.
- Older user (Calm Mode): lock screen has one large "Unlock" button and plain words.
- Doctor: see criteria 8-11.

## Out of scope
- Web app lock (none on the web, OD-004). Default on/off at setup (pending Q18). An app-specific PIN separate from the device PIN.
