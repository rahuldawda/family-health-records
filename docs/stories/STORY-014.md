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
| AC-9 | pgTAP, unit | Given a value whose number a person changes, When it is saved, Then the High or Low mark that was read with the old number is dropped, and the status comes from the number as printed against the range as printed, in the printed unit, else "No range on report"; Given only the unit or the test is changed, or nothing, Then the mark is kept. All cases of the table below | `backend/supabase/tests/STORY-014_flag_after_change.test.sql`; `packages/core/test/STORY-014.printed-status.test.ts` |

## High or Low after a change (AC-9)
Clinical ruling, 23 Dec 2026. STORY-114 AC14 uses the same table for values that are already in the charts. The numbers are made up.

| # | Read from the report | The person | Mark stored | Status shown |
| --- | --- | --- | --- | --- |
| 1 | 412, marked H, range `< 200` | corrects to 142 | none | In range |
| 2 | the same | corrects to 242 | none | High (from the range) |
| 3 | 412, marked `*` (stored as H), range `40 - 200` | corrects to 30 | none | Low |
| 4 | 412, marked H, no range | corrects to 142 | none | No range on report (with the owner, see STORY-114) |
| 5 | LDL 3.7, unit read as `mg/dL`, range `< 4.1` | corrects only the unit to `mmol/L` | kept | In range, before and after |
| 6 | total cholesterol 52, range `40 - 60` | corrects only the test to HDL | kept | In range, before and after |
| 7 | 142, marked H, range `< 200` | "Yes, it matches", or saves the same number (also written 142.0) | kept, H | High |
| 8 | the same | does nothing | kept, H | High: the mark on the paper wins over the range |

- The status and the "Report range" text never use a converted number: LDL 3.7 mmol/L with range `1.0 - 4.1` is "In range", and the text is "Report range 1 to 4.1 mmol/L".
- If the old or the new entry is not a plain number (for example `< 5`), any change of the text counts as a change of the number.
- The dropped mark is kept in the change history once STORY-113 is there. Changing the number back does not bring it back.
- Must be in before the first value is changed in the app (PR #125): afterwards nothing stored says which marks are wrong.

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
