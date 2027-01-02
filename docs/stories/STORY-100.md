# STORY-100: "About you" (FS-1): confirm name and date of birth; nobody under 18 gets an account

- **Role:** a newly joined adult, for example the invited sister, or a 70-year-old father joining with his daughter's help; the owner, who learns why an invite did not work.
- **Goal:** tell the family my name and date of birth before I see anyone's records.
- **Reason:** OD-009, no accounts under 18 (CONSENT.md 4.2, A4: option C with option A as the backstop). The date of birth also gives the age a doctor sees (REQ-017).
- **Linked:** REQ-022, REQ-034, XC-consent, XC-parental-consent (OD-009); screen FS-1 in `docs/design/mobile/family-setup.md` and `docs/design/web/family-setup.md`
- **Slice:** 3, PR 3 (team lead, 20 Dec 2026). New story; the id is the next free one after STORY-099. The age gate needs the protected slice 2 seeds and flows amended first (an adult date of birth in the seeds; the flows pass FS-1). The qa-lead does that under the protected-test process (S3-Q8 option A, team lead, 20 Dec 2026).
- **Size:** one PR (a save-about-you server function and the helper change in a new migration; FS-1 on mobile and web; pgTAP, contract, unit and UI).

Placement: FS-1 is the first screen after `redeem-invite` succeeds (STORY-067 step 8), and comes before any family data. Option C (the owner confirms "18 or older" on the invite) is STORY-066 AC7. This story is option A, the backstop.

## Acceptance criteria
1. **Given** a person who has just joined, **then** FS-1 shows "Your name", prefilled with the account's display name and editable, and "Date of birth", empty. No other field is shown. *(UI-mobile: `apps/mobile/test/STORY-100.about-you-screen.test.tsx`; UI-web: `apps/web/test/STORY-100.about-you-screen.test.tsx`)*
2. **Given** FS-1, **then** "Continue" pressed with something missing saves nothing, moves the focus to the missing field and shows "Add your date of birth" (or "Name is needed" when the name is cleared); nothing is asked before the press (STORY-122 AC14). *(UI-mobile, UI-web: same files)*
3. **Given** a typed date, **then** it is checked before it is sent: a day from 1 to 31, a month from 1 to 12, a four-digit year, a real calendar date (31 Feb is refused) and not in the future, each with the error text in the design. *(unit: `packages/core/test/STORY-100.date-of-birth.test.ts`)*
4. **Given** the save request, **then** it carries only the name and the date of birth. Any other field (for example sex) is refused, and nothing is written. *(contract: `backend/supabase/functions/tests/STORY-100.save-about-you.int.test.ts`)*
5. **Given** a date of birth 18 or more years before today, **when** the person presses "Continue", **then** the server saves the name and the date of birth on the caller's own profile, and from then on `app.my_group_id()` returns the caller's group. *(pgTAP: `backend/supabase/tests/STORY-100_age_gate.test.sql`; contract: same file)*
6. **Gate (A4). Given** an account with a membership and live consent but no saved date of birth of 18 or more, **then** `app.my_group_id()` returns null, every group-scoped table returns 0 rows, and no write is accepted, even when the API is called directly. A positive control with an adult date of birth comes first. *(pgTAP: same file)*
7. **Boundary. Given** "today" (the calendar date in Asia/Kolkata; S3-Q2, team lead, 20 Dec 2026), **then** a person whose 18th birthday is today is accepted, and one whose 18th birthday is tomorrow is refused. *(unit: same core file, injected clock; pgTAP: same file, with the function's clock parameter)*
8. **Under 18 (A4; CONSENT.md 4.2). Given** a date of birth under 18, **when** the person presses "Continue", **then** in the same call the server deletes the account, its own profile, its membership, its consent records, any claim, its `join` activity entry and its Supabase sign-in (the auth user). The invite it used keeps `used_at` and gets the reason `under_18`. **Afterwards** no row about the person remains in `auth.users`, `accounts`, `profiles`, `memberships`, `consent_records`, `invite_claims` or `activity_log`, and the date of birth is stored nowhere. The test checks each of these tables by the person's account id and email. *(pgTAP: same file; contract: same file)*
9. **Given** the refusal, **then** the app shows "You need to be 18 to have your own sign-in. Ask a parent to add you.", clears the local session, and returns to the sign-in screen. *(UI-mobile, UI-web: same screen files; UI-web: `e2e/web/STORY-100-about-you.spec.ts`; UI-mobile: `e2e/mobile/STORY-100-about-you.yaml`)*
10. **Given** the refusal, **then** no log line, error body or analytics event contains the person's email, name or date of birth. *(contract: same file, reading the functions log as `STORY-067.no-token-in-logs.int.test.ts` does)*
11. **Handover (STORY-065). Given** the joined account took over a managed profile that already holds a name and date of birth, **then** FS-1 shows those saved values to confirm or correct, and the same rules (AC5-AC8) apply to the saved value. *(S3-Q3, team lead, 20 Dec 2026. UI-mobile: `e2e/mobile/STORY-065-handover.yaml`; pgTAP: same file)*
12. **Given** the first owner, who joined through the bootstrap invite (STORY-086 AC8), **then** FS-1 applies to them as to anyone. *(pgTAP: same file)*
13. **Sizes (OD-023). Given** FS-1, **then** it uses the Standard scale (body 18 sp, 56 dp main button and fields), because no look has been chosen yet. *(UI-mobile, UI-web: same screen files, asserting the tokens)*
14. **Accessibility. Given** FS-1, **then** each field has a visible label above it and a screen-reader label; the date can be typed (on web, three boxes "Day", "Month", "Year" in one fieldset); error text names the field; at 200% text the form scrolls and "Continue" stays reachable; axe finds no violation. *(UI-web: `e2e/web/STORY-100-about-you.spec.ts`; UI-mobile: same screen file)*
15. **Given** the save fails for a server or network error, **then** the typed values are kept, the banner says "We could not save. Try again.", and the account still sees no family data until a save succeeds. *(UI-mobile, UI-web: same screen files)*

## Edge cases
- Empty: the Google display name is empty: the name field starts empty and "Continue" waits for it.
- Error: see AC15. A repeated "Continue" after success changes nothing.
- Offline: "Continue" is disabled with the reason line "Needs a connection".
- Permissions: every role goes through FS-1; the role does not change what is asked.
- Older user: typed date entry is the default ("For example 12 3 1954"); the calendar is optional on mobile only.
- Doctor: not applicable. The saved date of birth gives the age shown in Doctor Mode (slice 7).
- Bootstrap founder under 18: the founder's account and profile are deleted as in AC8, which leaves the bootstrap family with no member. Cleaning up an unredeemed or emptied bootstrap family is DATA_INVENTORY row 27's follow-up, not this story.

## Out of scope
- Editing one's own details later (FS-5 "Edit details"; its own story, not in the slice 3 cut).
- Sex or any other identifier (compliance, 20 Dec 2026: name and date of birth only).
- Proving age. The date of birth is what the person says; counsel decides whether that is enough (CONSENT.md 4.2, DATA_INVENTORY row 28).
