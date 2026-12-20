# STORY-073: Calm Mode layout - three large tabs and "Show Doctor"

- **Role:** a parent with low tech confidence.
- **Goal:** see only Home, Reports and Trends, plus one big "Show Doctor" button.
- **Reason:** fewer choices; showing the doctor must be one obvious tap.
- **Linked:** REQ-027, REQ-017 (Doctor Mode, other analyst), REQ-028
- **Slice:** 4, PR S4-2, for AC1, AC3 and AC4 and the empty, error and offline states (team lead brief, 20 Dec 2026). AC2 opens Doctor Mode, which is slice 7, and AC5 needs the emergency card (STORY-051, not placed). S4-Q2 = A, team lead, 20 Dec 2026: in slice 4 the shell shows neither the Show Doctor button nor the Emergency card entry; AC2 is built with Doctor Mode in slice 7 and AC5 with STORY-051. The Reports and Trends tabs show their empty states until documents and trends have screens. The shell reads `accounts.ui_mode`, which clients can already read, so it does not wait for PR S4-1.
- **Size:** one PR (Calm Mode navigation shell on mobile and web).

## Acceptance criteria
1. **Given** Calm Mode, **then** exactly three tabs are shown, labelled in words "Home", "Reports", "Trends", each with an icon, each at least 48 dp tall, and no other tab or drawer. *(UI-mobile: `apps/mobile/test/STORY-073.calm-shell.test.tsx`; UI-web: `apps/web/test/STORY-073.calm-shell.test.tsx`)*
2. **Given** any of the three tabs, **then** a "Show Doctor" button is visible without scrolling, and one tap opens Doctor Mode for the person currently shown (by default the user's own profile). *(UI-mobile: `e2e/mobile/STORY-073-calm-show-doctor.yaml`; UI-web: `e2e/web/STORY-073-calm-show-doctor.spec.ts`)*
3. **Given** Calm Mode at the largest system font scale (200%), **then** tab labels and the button are not truncated or overlapping. *(UI-mobile: component test above)*
4. **Given** TalkBack, **then** each tab and the button have spoken labels and the tab states "selected". *(UI-mobile: component test above)*
5. **Given** Calm Mode, **then** Home shows the "Emergency card" entry (STORY-051). *(UI-mobile: component test above)*

## Edge cases
- Empty: Reports tab with no documents says "No reports yet" in large type, with "Ask your family to add one" for viewers.
- Error: load failure shows one large "Try again" button.
- Offline: own records shown from cache; others' say "Available when online".
- Permissions: upload buttons only where STORY-059 allows (a member sees "Add a report" for own profile).
- Older user: whole story.
- Doctor: "Show Doctor" opens the read-only Doctor Mode.

## Out of scope
- Contents of Home summary and Trends (REQ-015, REQ-016, other analyst).
