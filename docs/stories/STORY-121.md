# STORY-121: A narrower sidebar with the account, and an invite that says each thing once

- **Role:** a family member on a laptop; a person who has just opened an invite link.
- **Goal:** the sidebar takes little room, can be made smaller still, and has the person's account at its end; every page starts at the same place beside it; the invite page says who invites to which family, once.
- **Reason:** the owner asked for it on 1 Jan 2027, after the first look at the live website: the bar on the left is too wide and should have two states with the account at the bottom; the invite page showed only the family's name without saying that it is a family, and said "invited" twice.
- **Linked:** REQ-027, REQ-034; NAVIGATION.md section 4; `docs/design/web/calm-mode.md` W-1, W-2; `docs/design/web/sign-in-and-invites.md` and `docs/design/mobile/sign-in-and-invites.md` SI-2; STORY-067 (the invite), STORY-073 (Calm tabs), STORY-102 (the same way to remember a choice), STORY-106 (the selected tab), STORY-120 (Home order).
- **Slice:** after 6. **Release:** v1. The sidebar is web only; the invite words are web and Android.
- **Size:** one PR.

## Acceptance criteria
Tests: sidebar = `apps/web/test/STORY-121.sidebar.test.tsx`; words = `apps/web/test/STORY-121.invite-words.test.tsx` and `apps/mobile/test/STORY-121.invite-words.test.tsx`; email = `packages/core/test/STORY-121.account-email.test.ts`; browser = `e2e/web/STORY-121-sidebar.spec.ts`. AC1 to AC7 are tested in Standard and in Calm.
1. **With words. Given** a window of 48 rem or more, **then** each destination is one row, icon then word, and the sidebar is only as wide as its longest words need, "Hide words" on one line, and narrower than the 9 rem and 14 rem before. *(browser)*
2. **Icons only. When** "Hide words" is pressed, **then** only the icons stay, the sidebar is about 4 rem wide (Calm 5), and each button keeps its name for a screen reader. Its name shows beside it on hover and on keyboard focus, the pointer can go onto it, and Escape hides it (WCAG 1.4.13). The current page is marked by more than colour. *(UI-web: sidebar; browser)*
3. **The button and the choice. Given** the button at the top of the sidebar, **then** it is a button with `aria-expanded`, at least 48 px (Calm 72), named "Hide words" or "Show words", and the focus stays on it. This browser remembers the choice under `fhr.sidebar`; nothing is stored before the first press. It starts with words. *(UI-web: sidebar; browser)*
4. **The account. Given** either state, **then** the bottom of the sidebar has a circle with the person's initial and, with words, the name. It opens the full name, the Google email, "Settings" and "Sign out"; Escape, a press outside and leaving it with Tab close it, and after Escape the focus is back on the entry. "Sign out" does what it does in Settings. The email is never stored, logged, or put in an address or a tab title; no picture from Google is loaded. *(UI-web: sidebar; unit: email; browser)*
5. **Small windows and large text. Given** a short window, **then** the destinations scroll and the button and the account stay. **Given** large text, **then** no word is cut and the page does not scroll sideways. *(browser)*
6. **A phone. Given** a window under 48 rem, **then** the bar at the bottom is as before and nothing else of the sidebar is there. *(UI-web: sidebar; browser)*
7. **One left edge. Given** a window of 48 rem or more, **then** every signed-in page starts 16 px beside the sidebar, in both states; lines stay at most 38 rem long, and a Calm page is no wider than it was with the old rail. Settings and the pages under it, and in Calm also a report, the emergency card and the Family pages, have the sidebar from 48 rem and nothing new on a phone. *(UI-web: sidebar; browser)*
8. **The invite's words. Given** an invite with an inviter, **then** the title is `Invite to join family "<family name>"`, one line below says "<first name> invited you.", then the line for 18 or older, and what comes next in one sentence. The family's name is there once. The number of people is not on this page (compliance row F30, STORY-122); it stands on the consent page. A long name, or one with quotes or the word "family", is shown as typed and wraps. *(UI-web, UI-mobile: words; browser)*
9. **No inviter. Given** an invite that names no inviter (the first one, made by the set-up script), **then** that sentence is left out and nothing is left of it. *(UI-web, UI-mobile: words; browser)*
10. **Before the answer. Given** the invite is still being checked, or could not be checked, **then** the title is "Join a family" and there is no "Join". *(UI-web, UI-mobile: words)*

## Edge cases
- Empty: the name has not loaded: the entry says "Your account" with a person icon; the room for two lines is kept, so nothing moves when the name comes.
- Error: the browser keeps nothing (private window): the sidebar changes for now and starts with words next time.
- Offline: the sidebar and the account work; nothing of them needs a request.
- Permissions: the same for every role.
- Older user: words at the start; 72 px rows in Calm; nothing slides or fades.
- Doctor: Doctor Mode has no shell, so no sidebar (v1.1).
- An export is running: the sidebar is there, dimmed and off, because the page stays until the export is done.

## Notes for the builders
- "Hide words", not "Hide names": in this app "names" are people.
- The sidebar has no fixed width. Standard: `@media (min-width: 48rem)`; Calm: `@container calm`, as the tabs. What only the sidebar needs is not in the page at all below 48 rem.
- `apps/web/test/STORY-073.calm-shell.test.tsx` (protected) says that the Calm shell has no element with `aria-expanded`. It passes, because it draws the page without a window, as on a phone. On a wide screen there are now two (the button and the account), which the owner asked for; the navigation itself still has exactly three entries.
- Two other protected browser tests need a change because of the sidebar: `docs/testing/s5-protected-amendments/amend-121-sidebar.mjs` has both (how the large-text test finds the sidebar and asks again after scrolling, and that it measures the word of a tab, not its icon; where the invite test looks for the owner's name).
- Every word in the sidebar keeps the room it needs in bold, so the sidebar has the same width on every page.
- Known: in Calm the sidebar now also stands beside two pages with fields, "Values to check" (a row that could not be read) and "Add a person". As in Standard before this story, what is half typed there is gone after another page is opened from the sidebar. "Change this value" is a dialog, so nothing beside it can be pressed.

## Out of scope
Dropping "More" on wide screens (the owner decides); the steps of adding a report and the pages before Home, which have no sidebar; the sidebar on Android.
