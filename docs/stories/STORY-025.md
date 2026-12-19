# STORY-025: Timeline per person, grouped by year, newest first

- Requirements: REQ-014
- Platforms: Android app, web app
- Role: parent scrolling back through their own history
- Goal: see one person's documents grouped under year headings, most recent first
- Reason: people remember health events by year ("the 2016 tests")

## Acceptance criteria
"Done when" (PRD): **Grouped by year, newest first.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given documents dated 2016-03-01, 2024-07-10, 2024-01-05 and 2019-11-20, When grouped, Then groups are 2024 (2024-07-10, 2024-01-05), 2019, 2016 in that order | `packages/core/test/STORY-025.timeline-group.test.ts` |
| AC-2 | unit | Given two documents with the same date, When ordered, Then the later-uploaded one is first (stable tie rule) | `packages/core/test/STORY-025.timeline-group.test.ts` |
| AC-3 | unit | Given a document with no document date, When grouped, Then it appears in an "Undated" group after all years (working interpretation, see Q12) | `packages/core/test/STORY-025.timeline-group.test.ts` |
| AC-4 | UI-mobile | Given Fixture Parent has seeded documents across 3 years, When the user opens Fixture Parent's timeline, Then year headings appear newest first, only Fixture Parent's documents are shown, and each row shows date, type and lab | `e2e/mobile/STORY-025-timeline.yaml` |
| AC-5 | UI-web | Same as AC-4 on the web | `e2e/web/STORY-025-timeline.spec.ts` |
| AC-6 | pgTAP | Given the timeline query for a profile, When called by a viewer of the group, Then all that profile's non-trashed documents are returned; a non-member gets none | `backend/supabase/tests/STORY-025_timeline.test.sql` |

## Edge cases
- Empty: no documents - "No records yet" and, for users who may upload to this profile, an "Add a report" button.
- Error: load fails - message and "Try again".
- Offline: own profile's timeline opens from the cache; other people's timelines say "Needs a connection".
- Permissions: every role views every profile's timeline.
- Older user in Calm Mode: this is the Reports tab; large year headings; no filters shown by default.
- Doctor: Doctor Mode shows summary and trends, not the full timeline (STORY-030).
- Trashed documents are not shown.

## Out of scope
Timeline of events other than documents (medicines, vitals: later requirements).
