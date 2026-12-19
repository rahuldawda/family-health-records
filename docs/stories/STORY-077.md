# STORY-077: Android app passes accessibility checks

- **Role:** a TalkBack user; an older user with the largest font setting.
- **Goal:** every Android screen meets the Android accessibility checks.
- **Reason:** REQ-028 "passes the Android accessibility scanner".
- **Linked:** REQ-028
- **Size:** one PR (automated checks on every screen in CI; release checklist entry).

## Acceptance criteria
1. **Given** every screen in the mobile screen list (`e2e/mobile/screens.yaml`, checked against the router by a unit test), **when** each is opened with synthetic seed data on an emulator, **then** automated accessibility checks using Google's Accessibility Test Framework rules (the rule set Accessibility Scanner uses) report no errors for touch target size, missing labels, contrast or duplicate labels. Tool wiring is pending Q14. *(UI-mobile: `e2e/mobile/STORY-077-a11y-all-screens.yaml` plus `apps/mobile/test/STORY-077.screen-list.test.ts`)*
2. **Given** system font scale at its largest setting, **then** no screen clips or overlaps text (screenshot-free check via layout bounds). *(UI-mobile: same flow)*
3. **Given** every interactive element, **then** it has a content description / accessibility label from the string catalogue. *(UI-mobile: `apps/mobile/test/STORY-077.labels.test.tsx`)*

Note (not an acceptance criterion, because it is manual): qa-lead may add a manual Accessibility Scanner pass on the main flows to `RELEASE_GATES.md`.

## Edge cases
- Empty / error states: included in the screen list.
- Offline: run the flight-mode screens too.
- Permissions: run as owner and as viewer.
- Older user (Calm Mode): Calm Mode screens included.
- Doctor: Doctor Mode screens included.

## Out of scope
- iOS VoiceOver (REQ-209).
