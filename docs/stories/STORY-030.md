# STORY-030: Doctor Mode content: large type, summary and trends, read-only

- Requirements: REQ-017 (large type, summary and trends, read-only; a doctor follows it without help)
- Platforms: Android app, web app
- Role: doctor with 30 seconds who has never seen the app
- Goal: see who the patient is, what is out of range and the key trends, and not be able to change anything
- Reason: the doctor must understand it at a glance, and records must not be altered by accident

## Acceptance criteria
"Done when" (PRD): **A doctor follows it without help.** (Automated proxies below; pending Q14 for any manual usability check.)

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given Doctor Mode for Fixture Parent, When it opens, Then the first screen shows the person's name, age and the "Out of range" section with its first value without scrolling on a 360 x 640 dp screen, followed by the key values summary (STORY-028) | `e2e/mobile/STORY-030-doctor-mode-content.yaml` |
| AC-2 | UI-mobile | Given Doctor Mode, When the screen tree is inspected, Then no edit, upload, delete, confirm, share, settings or review control exists on any Doctor Mode screen | `e2e/mobile/STORY-030-doctor-mode-content.yaml` |
| AC-3 | UI-web | Same as AC-2 on the web | `e2e/web/STORY-030-doctor-mode-content.spec.ts` |
| AC-4 | UI-mobile | Given Doctor Mode, When the doctor opens a trend from the summary, Then it is reached in one tap and "Back" returns to the summary in one tap; every screen is at most 2 taps from the first screen | `e2e/mobile/STORY-030-doctor-mode-content.yaml` |
| AC-5 | UI-mobile | Given Doctor Mode, When rendered, Then all text uses the Doctor Mode type tokens (minimum size from `docs/design/tokens.md`) regardless of the phone's font setting being smaller | `e2e/mobile/STORY-030-doctor-mode-content.yaml` |
| AC-6 | unit | Given Doctor Mode data, When built, Then pending values are excluded and unverified values are marked as in STORY-026 | `apps/mobile/test/STORY-030.doctor-data.test.ts` |
| AC-7 | UI-mobile | Given Doctor Mode, When each screen is shown, Then a short plain header names what it is ("Latest results", "Cholesterol 2014-2026") and the disclaimer "not a medical device; consult a doctor" is reachable but does not cover content | `e2e/mobile/STORY-030-doctor-mode-content.yaml` |
| AC-8 | UI-web | Given Doctor Mode on the web, When axe runs, Then it reports no violations | `e2e/web/STORY-030-doctor-mode-content.spec.ts` |

## Edge cases
- Empty: no values - "No results recorded" in large type.
- Error: as STORY-029.
- Offline: own profile only (STORY-029 AC-7).
- Permissions: read-only for every role, including owner (AC-2).
- Older user: Doctor Mode is the same whether or not Calm Mode is on.
- Doctor: source page opens read-only from a value (STORY-015) and returns with one tap.
- Landscape: layout still shows the summary without overlap.

## Out of scope
Visit summary printout (STORY-031/032); doctor share link (REQ-103).
