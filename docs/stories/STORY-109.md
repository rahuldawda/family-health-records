# STORY-109: Show who runs the app and how to reach them

- **Role:** a relative with a question or complaint about their data; someone who was invited and has not joined yet; someone who cannot sign in.
- **Goal:** find the name and email of the person who runs the app, on the Privacy page and in Settings, "Your privacy".
- **Reason:** OD-029 (on #119): the consent texts say that the app administrator's "name and email are on the Privacy page and in Settings, Your privacy". Nothing shows them today, so the text cannot be published.
- **Linked:** OD-029, OD-009; XC-consent; STORY-091 (consent texts, AC7 settings), STORY-088 (delete account page), STORY-112 (the release and deploy builds pass the values).
- **Slice:** 10 (release), proposed; the team lead places it. Needs #119. **Release:** v1.
- **Size:** one PR: read two public build values in each app and show one contact block in two places.

## Acceptance criteria
1. **Privacy page. Given** a web build with a contact name and email, **when** anyone opens `/privacy` without signing in, **then** the page shows that name and email under "Who runs this app". *(UI-web: `e2e/web/STORY-109-privacy-contact.spec.ts`)*
2. **Your privacy. Given** a signed-in person of any role, **when** they open Settings, "Your privacy", on web or Android, **then** the same name and email are shown next to how to complain. *(UI-web: `apps/web/test/STORY-109.privacy-contact.test.tsx`; UI-mobile: `apps/mobile/test/STORY-109.privacy-contact.test.tsx`)*
3. **Cannot sign in. Given** the public delete-account page, **then** its "write to the app administrator" text has a link to the Privacy page. *(UI-web: e2e file)*
4. **Using it. Given** the email is shown, **when** it is activated, **then** the device's mail app opens with only the address filled in: no subject, no body and nothing about the person or their records. The address is also plain text that can be selected or read aloud. *(UI-web and UI-mobile: component tests)*
5. **Same values everywhere. Given** the build values `VITE_PRIVACY_CONTACT_NAME` and `VITE_PRIVACY_CONTACT_EMAIL` (Android: `EXPO_PUBLIC_...`), **then** they are the only source: no file in the repository, no database row and no text in the catalogue holds a real name or address. Tests use an `.example` address. *(unit: `packages/i18n/test/STORY-109.no-contact-in-repo.test.ts`)*
6. **Not set. Given** a development or test build with either value missing or empty, **then** the block says that the contact is not set in this build. It never shows a blank line, "undefined" or half of the contact. A release or deploy build with a missing value fails (STORY-112). *(UI-web and UI-mobile: component tests)*
7. **Large text and screen readers. Given** 200% text at 360 px on the web and the largest font size on Android, **then** a long name and address wrap without being cut, the link's spoken name says what it does, and its target is at least 48 dp. *(UI-web: e2e file with axe; UI-mobile: component test)*

## Edge cases
- Empty: AC6.
- Error: no mail app on the phone: the address is still readable and can be copied.
- Offline: Android shows it, because it is part of the app.
- Permissions: the same for every role; the Privacy page needs no account.
- Older user (Calm Mode): same block at Calm sizes, two taps from Home.
- Doctor: not shown in Doctor Mode.
- The contact changes: a new build is needed on each platform; an older installed app keeps the older contact.

## Out of scope
A contact form, sending messages from the app, a help desk, and changing the consent texts (compliance-reviewer).

## Question for the team lead
- **PC-Q1 Name and email in public build logs.** The repository is public, and GitHub prints a step's plain `env` values in the log. The same values are on the public Privacy page anyway (OD-029 calls them "public build values"). A) accept it. B) mask both in the workflows. Recommendation: B, with the security-engineer; it costs one line per workflow.
