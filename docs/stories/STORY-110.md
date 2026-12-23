# STORY-110: Ask people to agree again when the privacy text changes

- **Role:** a relative who agreed months ago; a parent with low tech confidence who opens the app and meets a new screen; the owner who publishes a new text.
- **Goal:** when a new privacy or family-visibility text needs agreement, each person sees it before Home and agrees or declines.
- **Reason:** OD-032 (on #119), and the text people agree to: "We tell you in the app and ask you to agree again before a change that affects what we keep or who can see it." The app does not do this, so the text cannot be published. v1.1 features will need new texts soon after the first release.
- **Linked:** OD-032, OD-009; XC-consent; STORY-091 (consent records, open point on re-consent), STORY-088 AC12 (the same screens after "Keep my account"), STORY-090 (disclaimer, not part of this), STORY-051 (emergency card).
- **Slice:** 10 (release), proposed; the team lead places it. Needs #119. **Release:** v1.
- **Size:** one PR: one migration, one check at app start, and the existing consent screens with a new heading. Design exists: `docs/design/mobile/consent.md` and `docs/design/web/consent.md`, "We changed our privacy policy".

**What exists, read on 23 Dec 2026.** Both apps have the "agree again" screens, and the database has `record_my_consent_again`. That function writes nothing while the person still has a live consent of the same kind, **whatever its version**. So today it could not record agreement to a newer text, and a database change is needed.

## Acceptance criteria
"A text that needs agreement" means the current published version of `privacy_notice` or `family_visibility` that PR-Q1 selects.

1. **Asked before Home. Given** a member whose latest agreement is to an older version, and a newer text that needs agreement, **when** they next open the app online, on web or Android, **then** they see "We changed our privacy policy" with the consent screens CN-1 to CN-3 before Home, in the look they chose. *(UI-web: `e2e/web/STORY-110-agree-again.spec.ts`; UI-mobile: `e2e/mobile/STORY-110-agree-again.yaml`)*
2. **Agreeing. Given** those screens, **when** they tick and choose "I agree", **then** one new record per changed text is written with the new version, the time and method `button`, and Home opens. *(pgTAP: `backend/supabase/tests/STORY-110_agree_again.test.sql`; UI-web: e2e file)*
3. **The old record stays. Given** AC2, **then** the earlier record still shows the version and time of the first agreement. *(pgTAP: same file)*
4. **Not now. Given** those screens, **when** they choose "Not now", **then** they are signed out, nothing is written, their earlier agreement is unchanged, and they are asked again at the next sign-in. *(unit: `packages/core/test/STORY-110.agree-again.test.ts`; UI-web: e2e file)*
5. **Asked once. Given** they agreed, **when** they open the app again on any device, **then** they are not asked again for that version. **Given** two calls at once, **then** one record per text is written. *(pgTAP: same file; unit: core file)*
6. **Nobody is asked without a reason. Given** the latest agreement is to the current version, **then** no screen is shown. *(unit: core file)*
7. **The app has older words than the server. Given** an installed app that does not contain the current text, **then** it never asks for agreement to the older text and does not go round in a loop: it says that the app needs an update. *(unit: core file; UI-mobile and UI-web component tests: `apps/mobile/test/STORY-110.agree-again.test.tsx`, `apps/web/test/STORY-110.agree-again.test.tsx`)*
8. **The app has newer words than the server. Given** an app whose text is not published yet, **then** nothing is asked until it is. *(unit: core file)*
9. **Leaving still works. Given** a person who agreed twice, **when** they delete their account or withdraw, **then** no live consent record of theirs remains and the rules of STORY-091 AC6 apply. *(pgTAP: same file)*
10. **Server rules. Given** a client, **then** it can record only its own agreement, only to the current version, and only as a member with no open deletion request. *(pgTAP: same file)*
11. **Your privacy. Given** they agreed again, **then** Settings, "Your privacy", shows the new date and version. *(UI-web and UI-mobile: component tests)*

## Edge cases
- Empty: no newer text: nothing changes.
- Error: the save fails: the message and "Try again" of the current "agree again" screens; nothing is recorded.
- Offline: not asked; the app opens as before and asks at the next online start. The stored emergency card always opens (STORY-051).
- Permissions: every role is asked, the owner too.
- Older user (Calm Mode): the same words, one idea per screen, at Calm sizes; no time limit.
- Doctor: Doctor Mode never shows this screen.
- App in use when a text is published: not interrupted; asked at the next start.

## Out of scope
- A list of what changed between versions, email or push notices (OD-033: no sender in v1).
- Asking again about people without a login or children (`managed_adult`, `parental`): PR-Q3.
- Asking existing members when a new person joins (CONSENT.md, open with counsel).

## Questions for the team lead (with the compliance-reviewer)
- **PR-Q1 Which new versions need agreement?** A) every new version of the two texts. B) only versions marked as a change to what is kept or who can see it, as the sentence says. Recommendation: A for v1: it never asks too little and needs no judgement at publishing time. B needs a mark on the published version.
- **PR-Q2 What does a person who has not agreed yet still have?** A) only the app holds them at the screens; the family can still see their records under the earlier agreement. B) the database also hides their records until they agree, as for a withdrawn consent. C) as A, and the screen also offers "Download my data" and "Delete my account". Recommendation: C. B would make a parent's reports vanish from the family because of an unread screen. The criteria above hold for A and C.
- **PR-Q3 Texts for people without a phone and for children.** When those texts change, does the person who recorded the consent record it again? Not decided anywhere. Recommendation: compliance decides before the first change to those texts.
