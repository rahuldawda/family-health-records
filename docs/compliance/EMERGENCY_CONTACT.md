# Emergency contact on the emergency card (STORY-050, plan row S5-B2)

Owner: compliance-reviewer. Drafted 21 Dec 2026. **This is compliance guidance, not legal advice. Have a qualified Indian privacy lawyer review it before friends' families are invited (OD-009).**

The card holds a name, a relationship and a phone number of someone who is not a user and has never seen our consent screens. This note says how we record it, what we tell people and when we delete it.

## Sources checked

| Source | Status |
| --- | --- |
| DPDP Act 2023 (s.3(c)(i), s.4, s.7, s.8, s.9) and Rules | UNVERIFIED on 21 Dec 2026: dpdpa.com, meity.gov.in and indiacode.nic.in are blocked in this session. Section numbers are those recorded in CONSENT.md section 0 (mirror read 19 Dec 2026). Nothing below depends on a reading I could not check, except where marked. |
| Google Play Data safety form, https://support.google.com/googleplay/android-developer/answer/10787469 | UNVERIFIED on 21 Dec 2026 (support.google.com blocked). Only the 19 Dec summary in STORE_CHECKLIST B4 exists. |
| Apple App Store privacy labels | Not re-read; iOS is later. |
| Our docs | DATA_INVENTORY rows 12, 24a; CONSENT.md C3, C7, C8; STORY-050, STORY-087 AC1 and AC7; STORY-088 AC4; OD-007, OD-009. |

## 1. How it is recorded and labelled

- Fields: `contact_name`, `contact_relationship` (free text from a short list plus "Other"), `contact_phone`. One contact. No email, address, date of birth or photo: a phone call is the only purpose, so nothing else is collected.
- `contact_told_at`: when the person typing the contact ticked "I have told them" (C7). It stores a time, not the tick text. The tick is required to save a contact; "Skip for now" saves the card without one. This is attestation by the card owner, not proof; we say so in the docs, not in the app.
- Who ticks: for an own card, the person. For a managed adult, the caregiver entering it must tell the contact on the person's behalf. For a child, the parent or guardian. The form shows who is being asked: "Have you told <contact name>?"
- Label in the UI and in the export: "Emergency contact (not a user of this app)". The contact is never shown as a person in Family, never gets a profile, a login, an invite, a notification or a message from us.
- Not searchable, not in the activity log (ids and action only, DATA_INVENTORY row 13), not in logs, error text, crash reports or analytics. Tests should include a case where an error path is triggered with a contact saved and the log text is checked.

## 2. Must the contact be told?

Recommendation: the card owner tells the contact; the app shows the C7 notice and records the tick. The app does not contact them itself.

- A direct notice from us (SMS or call) needs a new data flow to a telecom provider, probably money (strictly $0 a month) and a new row in DATA_INVENTORY. Not worth it for one phone number.
- Whether the Act requires us to give notice to a third party whose number a user typed in is UNVERIFIED and a counsel question (added to the open list below). The family-use exclusion (s.3(c)(i), UNVERIFIED) may cover a person keeping a relative's number for personal purposes, but a service run for several families probably is not within it (DATA_INVENTORY section 6 item 1).
- Proposed change to C7 text for counsel and the owner to confirm (C7 is not a hash-fixed consent text, but changes go through compliance review): add "Everyone in your family can see this contact, as they see the rest of your card." and "They can ask us to remove their number: write to <grievance contact>." Keep the tick.
- Because the screen says everyone in the family can see it, the contact's phone number is within the existing C3 visibility rule (OD "every member sees every profile"; DATA_INVENTORY row 12 and section 6 item 6). No new owner decision.

## 3. Retention

- It lives only in the `emergency_cards` row, with the same retention as the card: while the profile exists.
- Deletion paths: card cleared by an editor; profile deleted (managed-profile withdrawal, STORY-101 AC12); account deleted (STORY-088 AC4, which deletes the own profile and everything on it).
- Build requirement for S5-B2: `emergency_cards.profile_id` references `profiles(id)` with `on delete cascade`, and the pgTAP file for STORY-050 adds one cell each proving the card row is gone after `purge_account` and after `purge_profile`, and a cell proving the device cache has no copy after sign-out (STORY-080). The S4-10 purge deletes the profile row, so the cascade covers it; the purge functions do not name the table today (checked on `feat/s4-10-delete-account` and `main`, 21 Dec 2026: no `emergency_cards` migration exists yet), so the cascade and the tests are the proof, not an assumption.
- Backups: a dump holds the contact for up to 7 days after upload and is gone by day 30 of a deletion request (DATA_INVENTORY section 3). Same as every other field.
- Cached copy: row 12 (encrypted device cache for own profile and managed profiles; web caches nothing).

## 4. A contact asks to be removed

The contact is not a user and cannot sign in. Procedure for the privacy policy and the grievance contact: they write to the grievance address (owner action, CONSENT.md section 9); we ask the owner or a caregiver of that family to clear the field, within the 7-day acknowledgement and 30-day completion commitments (CONSENT.md C8). We do not need to confirm the identity of the contact beyond matching the number to the card; counsel to confirm. If an editor refuses, the owner can clear it. No code is needed for this: editors can already clear the field.

## 5. Export (S4-9, STORY-087)

- Own export (AC1): include the own card with the contact. It is data the person entered about their own emergency arrangements; it belongs in "everything we keep about you".
- Owner export (AC7, OD-003): include every card with its contact, which AC7 already lists. The existing warning that the file is unencrypted covers it.
- Member export of others' cards: not included (AC1 limits it to the member's own profile).
- Labelled as in section 1; no extra field.

## 6. Play Data safety (UNVERIFIED against the live form)

Declare under Personal info: Name and Phone number, collected, not shared, purpose App functionality, required to enter, deletable on request. The user typing a third party's number is still "collection" because it leaves the device (STORE_CHECKLIST B4). Re-read the form before the first submission. The privacy policy draft must list "a name and phone number of one emergency contact, which you enter".

## 7. Needs the owner?

No new owner decision. The visibility follows OD "every member sees every profile"; the notice relies on the card owner. Owner actions already open and still needed: the grievance contact for section 4 (CONSENT.md section 9 item 1) and counsel review (item 2).

## 8. Open for counsel (added here)

1. Does the Act require notice to a third party whose number a user supplies, and does the personal or domestic exclusion cover it (s.3(c)(i), s.4, s.5, UNVERIFIED)?
2. Is "I have told them" attestation enough?
3. Phone-number removal on the contact's request without identity checks.
