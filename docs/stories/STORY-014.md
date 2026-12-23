# STORY-014: Review uncertain values beside a crop of the source row

- Requirements: REQ-008 (uncertain ones wait for review beside a crop of the source row); REQ-010 (AI suggestions go to review)
- Platforms: Android app, web app
- Role: caregiver checking values the app was unsure about
- Goal: see each uncertain value next to the exact row it came from, and confirm, correct or reject it quickly
- Reason: a person must check what the app could not read with confidence; the crop makes checking fast

## Acceptance criteria
| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-mobile | Given a document with 2 pending values, When the owner opens "Values to check", Then each item shows the marker name, value, unit and range as read, beside an image crop of the source row taken from the stored page using its bounding box | `e2e/mobile/STORY-014-value-review.yaml` |
| AC-2 | UI-mobile | Given a pending item, When the user taps "Yes, it matches", Then verification_status = `confirmed` and the value becomes chart-eligible; When they edit the value to 182 and tap "Save", Then the stored value is 182, the original read value is kept in raw_text, and status = `confirmed` (origin stays as extracted; the edit is recorded) | `e2e/mobile/STORY-014-value-review.yaml` |
| AC-3 | UI-web | Given a pending item, When the user rejects it, Then status = `rejected` and it never appears on charts | `e2e/web/STORY-014-value-review.spec.ts` |
| AC-4 | unit | Given a bounding box and page image, When the crop is computed, Then it includes the whole row plus the configured margin and stays inside the page | `packages/core/test/STORY-014.crop.test.ts` |
| AC-5 | UI-mobile | Given an AI-suggested item (STORY-019), When shown, Then it is labelled "Suggested by on-device AI - please check" | `e2e/mobile/STORY-014-value-review.yaml` |
| AC-6 | pgTAP | Given a member, When they update verification_status on a value of another person's profile, Then RLS rejects it; on their own profile it succeeds; a viewer is rejected on all; owner and caregiver succeed on any profile | `backend/supabase/tests/STORY-014_confirm_values_rls.test.sql` |
| AC-7 | UI-mobile | Given a viewer opens a document with pending values, When the list shows, Then values are visible but no confirm, edit or reject controls are present | `e2e/mobile/STORY-014-value-review.yaml` |
| AC-8 | unit | Given the user edits a unit to one not valid for the marker in the dictionary, When saving, Then the save is refused with a message key | `packages/core/test/STORY-014.edit-validation.test.ts` |

## Edge cases
- Empty: no pending values - "Nothing to check" in plain words.
- Error: page image cannot be loaded - show the value with "Open page" (STORY-015) instead of the crop; confirming is still allowed.
- Offline: own profile's pending values can be reviewed offline only if the offline cache holds the page image (REQ-030, other analyst); otherwise "Needs a connection".
- Cross-device: pending values are stored in Supabase so review can happen on another device or the web (OD-005, decided 19 Dec 2026).
- Permissions: AC-6, AC-7.
- Older user in Calm Mode: one value per screen, large crop, two large buttons "Yes, it matches" / "No, change it"; reject under "More".
- Doctor: Doctor Mode never shows the review list.

## Out of scope
Bulk "confirm all" (not in the PRD); activity log entries (REQ-026, other analyst).
