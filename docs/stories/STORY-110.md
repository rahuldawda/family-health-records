# STORY-110: Ask people to agree again when the privacy text changes

- **Role:** a relative who agreed months ago; a parent with low tech confidence who opens the app and meets a new screen; the owner who publishes a new text.
- **Goal:** when a new privacy or family-visibility text needs agreement, each person sees it before Home and agrees or declines.
- **Reason:** OD-032, and the text people agree to: "We tell you in the app and ask you to agree again before a change that affects what we keep or who can see it." The app does not do this, so the text cannot be published. v1.1 features will need new texts soon after the first release.
- **Linked:** OD-032, OD-009; XC-consent; STORY-091 (consent records, open point on re-consent), STORY-088 (deletion; AC12: the same screens after "Keep my account"), STORY-087 (download), STORY-090 (disclaimer, not part of this), STORY-051 (emergency card).
- **Slice:** 10 (release), proposed; the team lead places it. Needs #119. **Release:** v1.
- **Size:** one PR: one migration, one check at app start, and the existing consent screens with a new heading and two more ways out (AC12, AC15, AC16). If that is too much for one PR, AC1 to AC11 come first and AC12 to AC16 second; the text is not published before both. Design exists: `docs/design/mobile/consent.md` and `docs/design/web/consent.md`, "We changed our privacy policy".

**What exists, read on 23 Dec 2026.** Both apps have the "agree again" screens, and the database has `record_my_consent_again`. That function writes nothing while the person still has a live consent of the same kind, **whatever its version**. So today it could not record agreement to a newer text, and a database change is needed.

## Acceptance criteria
"A text that needs agreement" means the current published version of `privacy_notice` or `family_visibility`. Every new version of either needs agreement (PR-Q1, decided).

1. **Asked before Home. Given** a member whose latest agreement is to an older version, and a newer text that needs agreement, **when** they next open the app online, on web or Android, **then** they see "We changed our privacy policy" with the consent screens CN-1 to CN-3 before Home, in the look they chose. *(UI-web: `e2e/web/STORY-110-agree-again.spec.ts`; UI-mobile: `e2e/mobile/STORY-110-agree-again.yaml`)*
2. **Agreeing. Given** those screens, **when** they tick and choose "I agree", **then** one new record per changed text is written with the new version, the time and method `button`, and Home opens. *(pgTAP: `backend/supabase/tests/STORY-110_agree_again.test.sql`; UI-web: e2e file)*
3. **The old record stays. Given** AC2, **then** the earlier record still shows the version and time of the first agreement. *(pgTAP: same file)*
4. **Not now. Given** those screens, **when** they choose "Not now", **then** they are signed out, nothing is written, their earlier agreement is unchanged, and they are asked again at the next sign-in. On every one of these screens the button that refuses says "Not now". "No, do not join" is never shown to a member. *(unit: `packages/core/test/STORY-110.agree-again.test.ts`; UI-web: e2e file)*
5. **Asked once. Given** they agreed, **when** they open the app again on any device, **then** they are not asked again for that version. **Given** two calls at once, **then** one record per text is written. *(pgTAP: same file; unit: core file)*
6. **Nobody is asked without a reason. Given** the latest agreement is to the current version, **then** no screen is shown. *(unit: core file)*
7. **The app has older words than the server. Given** an installed app that does not contain the current text, **then** it never asks for agreement to the older text and does not go round in a loop: it says that the app needs an update. *(unit: core file; UI-mobile and UI-web component tests: `apps/mobile/test/STORY-110.agree-again.test.tsx`, `apps/web/test/STORY-110.agree-again.test.tsx`)*
8. **The app has newer words than the server. Given** an app whose text is not published yet, **then** nothing is asked until it is. *(unit: core file)*
9. **Leaving still works. Given** a person who agreed twice, **when** they delete their account or withdraw, **then** no live consent record of theirs remains and the rules of STORY-091 AC6 apply. *(pgTAP: same file)*
10. **Server rules. Given** a client, **then** it can record only its own agreement, only to the current version, and only as a member with no open deletion request. *(pgTAP: same file)*
11. **Your privacy. Given** they agreed again, **then** Settings, "Your privacy", shows the new date and version. *(UI-web and UI-mobile: component tests)*
12. **Download and delete stay within reach. Given** a member who has not agreed yet, on web or Android, **when** they are on the "agree again" screens or on the "needs an update" screen (AC7), **then** both offer "Download my data" (STORY-087) and "Delete my account" (STORY-088), and each works without agreeing first. After a download, or after going back from the delete screen, they are on the same screen again and nothing is recorded as agreed. *(UI-web: component test and `e2e/web/STORY-110-agree-again.spec.ts`; UI-mobile: component test and `e2e/mobile/STORY-110-agree-again.yaml`)*
13. **The screen says what goes on. Given** the "agree again" screens, **then** they say in plain words that the family can still see the person's records under the earlier agreement. The exact words come from the designer and the compliance-reviewer. *(UI-web and UI-mobile: component tests)*
14. **Nothing vanishes. Given** a member who has not agreed to the newer text yet, **then** the family still reads that member's records exactly as before, and the member is not treated as someone who withdrew. *(pgTAP: `backend/supabase/tests/STORY-110_agree_again.test.sql`)*
15. **Deleting as an owner with other members (choice A, team lead, 23 Dec 2026). Given** an owner who has not agreed yet, with other members in the family, on the "agree again" or the "needs an update" screen, **when** they ask to delete their account, are told "You are the owner. Transfer ownership first." and choose "Transfer ownership", **then** the screen "Transfer ownership" (FS-10) opens directly. *(UI-web: component test and `e2e/web/STORY-110-agree-again.spec.ts`; UI-mobile: component test and `e2e/mobile/STORY-110-agree-again.yaml`)*
    - From there they can reach nothing else: no tabs or menu, no Home, no other Family page, and nobody's reports.
    - After the transfer, and also after going back without one, they are on the screen they came from ("agree again" or "needs an update"). Nothing is recorded as agreed.
    - After the transfer they are a caregiver (STORY-062 cell 8), and "Delete my account" then works without agreeing first. *(also pgTAP: `backend/supabase/tests/STORY-110_agree_again.test.sql`: the transfer and the deletion request are accepted from a member whose latest agreement is to an older version)*
16. **Deleting as an owner who looks after people (choice A). Given** an owner who has not agreed yet, who is the only member with a sign-in and still looks after people (`managed_profiles_remain`, STORY-088), on one of the same two screens, **when** they ask to delete their account, are told that they look after people and choose "Go to Family", **then** a list opens with only the people who hold up the deletion. *(tests as in AC15)*
    - For each person they can withdraw the consent (STORY-101) or, for an adult, make the invite that hands the profile over (STORY-065). They can reach nothing else: no reports, results or emergency cards from this list, no "Add a person", no roles, no tabs or menu.
    - When they leave the list, or nobody is left on it, they are on the screen they came from. Nothing is recorded as agreed.
    - When nobody is left, "Delete my account" works without agreeing first. A person whose invite is not used yet still counts. Once that person has joined, there is another member, and AC15 applies.
    - *(also pgTAP, same file: the withdrawal and the hand-over invite are accepted from an owner whose latest agreement is to an older version)*

## Edge cases
- Empty: no newer text: nothing changes.
- Error: the save fails: the message and "Try again" of the current "agree again" screens; nothing is recorded.
- Offline: not asked; the app opens as before and asks at the next online start. If the connection drops on these screens, download and delete say that they need a connection. The stored emergency card always opens (STORY-051).
- Permissions: every role is asked, the owner too. An owner with other members still has to transfer ownership before deleting (OD-010, AC15). Caregivers, members and viewers are never held up by the people they look after: the server checks this only for an owner who is the only member with a sign-in (`request_account_deletion`, migration `20261221160000`), so AC16 is about that owner.
- Older user (Calm Mode): the same words, one idea per screen, at Calm sizes; no time limit. The two buttons of AC15 and AC16 open the same screens in Calm. This needs its own test: on the web today they lead a Calm user to Calm Home, because Calm has no Family pages (read in `apps/web/src/App.tsx`, not reproduced).
- Offline on the screens of AC15 and AC16: the actions say that they need a connection, going back works.
- Error on those screens: nothing is changed, the message of that screen shows, and going back works.
- Doctor: Doctor Mode never shows this screen.
- App in use when a text is published: not interrupted; asked at the next start.

## Out of scope
- A list of what changed between versions, email or push notices (OD-033: no sender in v1).
- Asking again about people without a login or children (`managed_adult`, `parental`): PR-Q3.
- Asking existing members when a new person joins (CONSENT.md, open with counsel).

## Decided (team lead with the compliance-reviewer, 23 Dec 2026)
- **PR-Q1 = A: every new version of the two texts needs agreement.** It does what OD-032 promises and never asks too little. Two things follow: a change to what is kept or who can see it must ship as a new text version, or nobody is asked; and a corrected typing error asks everyone too, so text changes are published together.
- **PR-Q2 = C: only the app holds the person at the screens, and the screens offer "Download my data" and "Delete my account".** The family can still see the records under the earlier agreement (AC12 to AC14). Rejected: A, because the published texts promise download and delete, and a person who chooses "Not now" could reach neither; B, hiding the records in the database, because not agreeing yet is not withdrawing.

**Rule for later stories (asked for by the compliance-reviewer).** This screen alone does not keep the word "before" in the promise. A later change that keeps more, or lets more people see it, must not apply to a person's data until that person has agreed. That includes people who have not opened the app, and data that others add for them. Each such story needs its own criterion for it.

- **Deleting for owners (team lead, 23 Dec 2026) = A: "Transfer ownership" and "Go to Family" open only the screens that are needed, then return to the "agree again" screen** (AC15, AC16). Rejected: B, telling them to agree first, because that breaks AC12. The design contract (`docs/design/contracts/STORY-110.md`) proposed a return to the delete screen; the decision is the "agree again" screen.

## Open
- **Undo on the list of AC16, for the team lead.** After a withdrawal the person no longer holds up the deletion, so "Undo withdrawal" (STORY-101 AC10, 7 days) is not on the list. A) as written: undo only after agreeing. B) people whose consent was just withdrawn stay on the list with "Undo withdrawal". Recommendation: B, so that a mistake can be put right without agreeing to the new text. AC16 is written for A.
- **For counsel:** is it a problem that a person's records stay visible under the earlier agreement while they have not agreed to a text that adds a purpose or lets more people see them? Not verified. PR-Q2 = C stands until counsel answers.
- **PR-Q3, for the owner: texts for people without a phone and for children.** When a text changes, is their consent recorded again? Nothing decides this today (OD-009 covers only the first time). It is not part of this story.
  - **Rule recommended by the compliance-reviewer:** yes, for a change to what is kept or who can see it, also when only the privacy or family text changes. An adult without a phone hears the text and agrees, and a caregiver or the owner records it. For a child, a parent or legal guardian ticks again; an owner or caregiver who is not the parent must not do it for them. Until then the change does not apply to that profile, the profile is not hidden, and the app shows who is still waiting.
  - Also for counsel: whether fresh consent is required, from whom, and whether the caregiver's word is enough.
  - Needed before the first change to the `managed_adult` or `parental` text once a record exists: the owner's decision, a server function that adds the new record, and the change to STORY-101 AC10 (decided 23 Dec 2026, not built).
