# STORY-051: Emergency card opens in two taps and works offline

- **Role:** a parent with low tech confidence, or a caregiver in a hospital corridor with no signal.
- **Goal:** open the emergency card in two taps, even in flight mode.
- **Reason:** emergencies happen where the network is poor and hands are shaking.
- **Linked:** REQ-019, REQ-030 (offline scope), REQ-027 (Calm Mode)
- **Size:** one PR (card screen, Home entry point, offline read from the encrypted cache).

## Acceptance criteria
1. **Given** a signed-in, unlocked app on its Home screen (standard and Calm Mode), **when** the user taps "Emergency card" and then the person's name, **then** the card is fully shown after exactly two taps. For a person whose only profile is their own, the first tap opens their card directly. *(UI-mobile: `e2e/mobile/STORY-051-emergency-card-two-taps.yaml`)*
2. **Given** the user's own card was synced once, **when** the device is in flight mode and the app is opened and unlocked, **then** the own card opens in two taps with the same values and a "Last updated <date>" line. *(UI-mobile: `e2e/mobile/STORY-051-emergency-card-offline.yaml`)*
3. **Given** the offline cache rules of REQ-030, **when** the device is offline, **then** cards of other people are not shown from cache and the screen says "Available when online", except cards of people the user manages (`managed_by` = me), which are cached (OD-007, decided 19 Dec 2026). *(UI-mobile: same file; integration: `apps/mobile/test/STORY-051.emergency-card-cache.test.ts` asserts no other-profile card rows are in the cache)* 
4. **Given** the card screen, **when** rendered, **then** blood group and allergies appear first, in large type at the user's font scale up to 200% with no clipping, and the emergency contact phone is a "Call" button that opens the dialler. *(UI-mobile: `apps/mobile/test/STORY-051.emergency-card-screen.test.tsx`)*
5. **Given** the web app online, **when** the user clicks "Emergency card" then the person, **then** the card is shown in two clicks. *(UI-web: `e2e/web/STORY-051-emergency-card.spec.ts`)*
6. **Place on Home (added 23 Dec 2026; `docs/home-order` 831c2741, NAVIGATION.md, "Home region order"). Given** Home in Standard and in Calm, on web and Android, with a summary and values to check, **then** "Emergency card" follows the person button and "Show Doctor" (when built), and stands before the summary and "Values to check", in screen order and in focus order. Until "Show Doctor" is built it follows the person button; where Calm pins "Show Doctor" above the tabs, only that button's place on the screen differs, not the focus order. *(UI-web: `apps/web/test/STORY-051.home-order.test.tsx`, and `e2e/web/STORY-051-home-order.spec.ts` with the Tab key; UI-mobile: `apps/mobile/test/STORY-051.home-order.test.tsx`; each in both looks)*

## Edge cases
- Empty: no card yet shows "No emergency card yet"; offline with no synced card shows "Not available offline yet".
- Error: corrupted cache entry shows "Not available offline" rather than partial data.
- Offline: covered above; web has no offline mode in the MVP.
- Permissions: every role can view; no edit actions on this screen.
- Older user (Calm Mode): entry point is on Home as a large button.
- Doctor: the card is readable without explanation; disclaimer from STORY-090 shown at the foot.

## Out of scope
- Opening the card from the lock screen or without app unlock (open question Q10).
- Doctor share link (REQ-103, v1.1).
