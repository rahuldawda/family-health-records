# STORY-117: Confident values go into the charts without a check

- **Role:** a caregiver who adds a digital lab report and wants to see the trend at once.
- **Goal:** values the app is sure of are in the charts right after saving; only doubtful ones wait.
- **Reason:** OD-036, owner, 23 Dec 2026: "Confident values can go into charts from day 1." OD-027: doubtful values still go to a person.
- **Linked:** OD-036, OD-039, OD-027, OD-006; REQ-008, REQ-015; STORY-013, 108, 113, 114; `docs/architecture/auto-accept-floors.md` section 6.
- **Slice:** 5, after STORY-114. **Release:** v1 (owner, 23 Dec 2026, OD-039: "Keep 14 in MVP").
- **Size:** one small PR: a new migration that turns the server switch on, its tests, and the text of section 6.

## Before this PR may merge
Merging applies the migration to the real database, so all of these come first. The PR links the evidence for each.
1. Findings H-A, H-B and M-A to M-D of the S5-A12 security review are fixed and on `main`, and security confirms it.
2. STORY-108 is on `main`: the apps read and save values. The cases where a value belongs to another sample or another person (N1 to N5 and N7 of the S5-A12 security review) are fixed, and security confirms it. N6, a doctor's review of `possible-ranges.json`, is an open question for the owner and no condition (team lead, 23 Dec 2026).
3. The v1 part of STORY-113 and STORY-114 are on `main` and work in both apps, because the owner's decision rests on people being able to correct a wrong value. STORY-081, 115 and 116 are v1.1 and no condition (OD-039).
4. The floors in `thresholds.json` are those of the golden run (OD-027) and are not lowered here (OD-006).

The check on real reports (point 3 of section 6) is no longer a condition: OD-036 replaces it.

**Known effect, told to the owner (OD-039):** until v1.1 a sure value that was misread can be corrected but not removed. It follows that a number that is no test result, or a result of someone else, also stays in the chart unless the administrator removes it on request (STORY-112 AC7). The team lead tells the owner about another person's result.

## Acceptance criteria
1. **On. Given** a database with all migrations and nothing else changed, **when** a signed-in person saves a value that passes every check of the server's gate, **then** it is stored as `auto_accepted`, and `chart_values` returns it. *(pgTAP: `backend/supabase/tests/STORY-117_auto_accept_on.test.sql`)*
2. **Doubt still waits. Given** the switch is on, **when** a value fails one check of the gate (one test for each check of migration 20261222080000), **then** it is stored as `pending` and is in no chart. *(pgTAP: same file)*
3. **From file to chart. Given** a made-up digital report with one sure and one doubtful value, **when** it is saved, **then** without any other step the sure value is in the chart, marked "Unverified", and the doubtful one is in "Values to check" and not in the chart. *(UI-web: `e2e/web/STORY-117-auto-accept.spec.ts`; UI-mobile: `e2e/mobile/STORY-117-auto-accept.yaml`)*
4. **It can be put right. Given** that sure value, **when** it is corrected with a reason in the same flow, **then** the chart shows the new value without "Unverified". *(UI-web, UI-mobile: same files)*
5. **It can be turned off. Given** the service role turns the switch off, **then** new values are stored as `pending`; those already accepted stay, marked "Unverified". No app update is needed. *(pgTAP: same file)*
6. **Older values are not moved. Given** values stored as `pending` while the switch was off, **when** the switch goes on, **then** they stay in "Values to check". *(pgTAP: same file)*

## Edge cases
- Empty: a report with only doubtful values: nothing in the chart, all of them waiting (STORY-108).
- Error, offline: as STORY-108; this story adds no screen.
- Permissions: unchanged; only those who may add a report can store values.
- Older user: "Unverified" is a word, not only a hollow point.
- Doctor: Doctor Mode (v1.1) shows "Unverified" too.
- Photos and scans are never accepted without a person (they are not read in v1).

## Out of scope
Changing floors, checks or the gate; accepting older values afterwards; the golden run.

## Notes for the builders
- The protected tests that expect the switch to be off (section 7 of the floors document) need an amendment by the qa-lead.
- `docs/architecture/auto-accept-floors.md` is the team lead's: in section 6, point 3 should say "replaced by OD-036, 23 Dec 2026", and points 1 and 2 should show their state.
