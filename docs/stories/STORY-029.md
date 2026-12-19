# STORY-029: Open Doctor Mode in one tap for one person

- Requirements: REQ-017 (one tap, one person, no lock)
- Platforms: Android app, web app
- Role: parent in the doctor's room handing over the phone
- Goal: one tap opens a doctor view of exactly one person, which the doctor can use without unlocking anything
- Reason: the doctor has about 30 seconds; fumbling with menus or locks wastes them

## Acceptance criteria
"Done when" (PRD, part): one tap; one person; no lock.

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given the user is on a person's Home, When they tap "Show Doctor" once, Then Doctor Mode opens for that person with no further step | `e2e/mobile/STORY-029-doctor-mode-entry.yaml` |
| AC-2 | UI-web | Given the user is on a person's summary on the web, When they click "Show Doctor" once, Then the Doctor Mode screen opens for that person | `e2e/web/STORY-029-doctor-mode-entry.spec.ts` |
| AC-3 | UI-mobile | Given Doctor Mode is open for Fixture Parent, When the doctor navigates through every screen it offers, Then no other person's name or data appears and there is no person switcher | `e2e/mobile/STORY-029-doctor-mode-entry.yaml` |
| AC-4 | UI-mobile | (OD-004) Given the app is locked, When the user looks for Doctor Mode, Then it cannot be opened without unlocking; it opens only from the unlocked app | `e2e/mobile/STORY-029-doctor-mode-entry.yaml` |
| AC-5 | UI-mobile | (OD-004) Given Doctor Mode is open, When it is shown, Then no unlock is asked while it is in use and nothing can be edited (STORY-030 AC-2) | `e2e/mobile/STORY-029-doctor-mode-entry.yaml` |
| AC-6 | UI-mobile | Given the person's own profile is selected in Calm Mode, When "Show Doctor" is tapped, Then Doctor Mode opens for that profile (the button itself belongs to REQ-027, other analyst) | `e2e/mobile/STORY-029-doctor-mode-entry.yaml` |
| AC-7 | UI-mobile | Given the device is offline, When "Show Doctor" is tapped for the user's own profile, Then Doctor Mode opens from the cache; for another person it says "Needs a connection" | `e2e/mobile/STORY-029-doctor-mode-entry.yaml` |
| AC-8 | UI-mobile | (OD-004) Given Doctor Mode is open, When the user leaves it by the leave button, system Back, or home/recents and return, Then the app lock (fingerprint, face or PIN) is required before any other screen shows | `e2e/mobile/STORY-029-doctor-mode-entry.yaml` |
| AC-9 | UI-mobile | (OD-004) Given Doctor Mode is open, When there is no touch for 10 minutes, Then Doctor Mode closes to the lock screen | `e2e/mobile/STORY-029-doctor-mode-entry.yaml` |
| AC-10 | UI-web | (OD-004) Given Doctor Mode is open on the web, When the user presses Back, Then the app returns to the person's page with no lock (the web has no app lock); When there is no input for 10 minutes, Then the tab is signed out | `e2e/web/STORY-029-doctor-mode-entry.spec.ts` |

## Edge cases
- Empty: person has no values - Doctor Mode shows "No results recorded" plus the person's name and age.
- Error: data load fails - message in large type.
- Offline: AC-7.
- Permissions: every role (viewer included) may open Doctor Mode for any profile in the group (read-only view).
- Older user in Calm Mode: AC-6.
- Doctor: the doctor never needs an account, install or sign-in.

## Open points
- OD-004 (decided 19 Dec 2026): AC-4, AC-5 and AC-8 to AC-10. Reason: a phone handed to a doctor may be left behind. Leaving without unlocking was considered and not chosen.

## Out of scope
Shareable doctor link or QR (REQ-103, v1.1); content of the doctor view (STORY-030).
