# STORY-024: Show active filters as removable chips

- Requirements: REQ-013 (active filters show as removable chips)
- Platforms: Android app, web app
- Role: parent who set a filter yesterday and now can't find a document
- Goal: always see which filters are on, and remove any with one tap
- Reason: hidden filters make documents seem lost

## Acceptance criteria
"Done when" (PRD, part): **active filters show as removable chips.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given the user applies person = Fixture Parent, type = Lab report and "Out of range only", When the documents list shows, Then three chips are shown with those words, and the list matches STORY-023 results | `e2e/mobile/STORY-024-filter-chips.yaml` |
| AC-2 | UI-mobile | Given three chips, When the user taps the remove control on "Lab report", Then that filter is removed, two chips remain and the list updates | `e2e/mobile/STORY-024-filter-chips.yaml` |
| AC-3 | UI-web | Same as AC-1 and AC-2 on the web, plus "Clear all" removes every chip | `e2e/web/STORY-024-filter-chips.spec.ts` |
| AC-4 | UI-mobile | Given a chip, When read by the screen reader, Then it is announced as "<filter>: <value>, remove filter, button" and its touch target is at least 48 dp | `e2e/mobile/STORY-024-filter-chips.yaml` |
| AC-5 | unit | Given a date range filter, When its chip label is built, Then it reads e.g. "1 Jan 2019 - 31 Dec 2019" from the i18n catalogue (no hard-coded strings) | `apps/mobile/test/STORY-024.chip-labels.test.ts` |

## Edge cases
- Empty: no filters - no chip row.
- Error: none specific.
- Offline: chips work the same on cached data.
- Permissions: same for all roles.
- Older user in Calm Mode: chips large, with a word "Remove" (not only an x icon).
- Doctor: Doctor Mode has no filters.

## Out of scope
Filter logic (STORY-023).
