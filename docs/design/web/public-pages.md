# Web: public pages (privacy policy, account deletion request, data download)

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Copy and content sources: `docs/compliance/CONSENT.md` (C2 to C4, C8, C9, section 5), `docs/compliance/DATA_INVENTORY.md` (retention, section 3), `docs/compliance/STORE_CHECKLIST.md` (B2 privacy policy link: public, non-editable, not a PDF; B4 data safety; B5 account deletion: an in-app path and a web link where users can request deletion without reinstalling; D4: hosted on Cloudflare Pages, public, HTML, stable URL). In-app counterparts: `docs/design/web/consent.md` CN-5 to CN-7 and `docs/design/mobile/consent.md`. Web-wide rules: `docs/design/web/calm-mode.md`. Key prefix `w.public.*`; shared words from the mobile consent file keep the same keys.
Stories: STORY-091 (AC-1: privacy policy page reachable without signing in at a stable URL, the app links to it), STORY-088 (AC-2: the deletion request can be made from a page reachable without installing the app, signed in with Google), STORY-087 (AC-4 archive downloads in the browser), STORY-090.

Store sources read on 19 Dec 2026 through STORE_CHECKLIST (not re-opened by me today): Google Play account deletion https://support.google.com/googleplay/android-developer/answer/13327111; Google Play health apps declaration https://support.google.com/googleplay/android-developer/answer/16679511; Apple App Review Guidelines 5.1.1 https://developer.apple.com/app-store/review/guidelines/. The compliance-reviewer's checklist is the authority for what the policy must contain.

## Pages

| Page | Stable URL (owner picks the domain; the paths are proposals) | Signed in needed? | Why |
|---|---|---|---|
| Privacy policy | `/privacy` | No | Play and App Store link it; STORY-091 AC-1; must be public HTML, not a PDF (STORE_CHECKLIST B2) |
| Delete your account | `/delete-account` | No to read; yes to send the request | Store rule: a web way to request deletion without reinstalling (B5, C2). The page is public; the request is made after Google sign-in so only the account holder can request it (STORY-088 AC-2) |
| Download my data | `/download-my-data` | The page explaining it: no. The download itself: yes | The data is health data; it is built in the browser from what the signed-in person may read (STORY-087), so it cannot work signed out. The page still tells a signed-out visitor how to get it |

Footer of all three (and of SI-1): "Privacy policy", "Delete your account", "Download my data", and the line `disclaimer.footer` (the approved long text (`disclaimer.footer`, `docs/compliance/DISCLAIMER.md`)). Same links in Settings, Your privacy (CN-5).

## Rules that apply to all public pages
1. Plain static HTML that works with JavaScript off for reading. The request and download controls need script and say so when it is off: "This part needs JavaScript." (`w.public.noScript`).
2. No cookies, no analytics, no third-party requests, no web fonts (the system font, tokens 5.1), no Google script until the person presses "Continue with Google" (reason: opening the privacy page must not tell any third party). Only the sign-in click loads Google. A strict `Content-Security-Policy` and `Referrer-Policy: no-referrer` apply (security-engineer owns the exact headers).
3. Stable, readable URLs; no identifiers in them; no query string carries personal data.
4. Same tokens, type scale (`type.body`, 38rem line length), colours and light or dark from the saved value (`appearance.md`; signed-out default: Cool, device setting), WCAG 2.2 AA. No app shell: a simple header with the app name (links to the sign-in page) and the footer links.
5. Printable: the print stylesheet from `visit-summary.md` applies (black on white, chrome hidden); headings and tables break between rows, not inside.
6. i18n: all strings through the catalogue; Hindi arrives in v1.1; the policy text is the one thing a lawyer must approve before friends' families are invited (CONSENT.md, STORE_CHECKLIST owner action 4).
7. Dates `D MMM YYYY`. "Last updated <date>" and "Policy version <v>" are at the top of the policy and are the values recorded at consent (STORY-091 AC-6).

## Privacy policy (`/privacy`)

Structure (the words are written by compliance-reviewer; the order and headings are mine, each section answers a store requirement or a consent screen):

1. h1 "Privacy policy", "Last updated <date>", "Policy version <v>", and a 4-line "In short" box (the C2/C3 sentences: what we keep, who sees it, we do not sell it, no ads, no AI training).
2. "What we keep about you" (CONSENT C2 list).
3. "Who in your family can see it" (C3, whole-family visibility, the four roles with the one-line meanings).
4. "Where your data lives" (C4: file storage at Cloudflare and later Backblaze, database at Supabase in India (Mumbai), regions still to be confirmed: the page cannot ship while that line is open; "No cloud AI": papers are read on your device and never sent to an AI company, Android's on-device Gemini Nano wording pending compliance verification).
5. "How long we keep it" (DATA_INVENTORY section 3 and OD-012 (decided): all your data, backup copies included, is gone within 30 days of a deletion request (the 23-day internal step is not stated to the reader); Trash keeps deleted reports for 30 days; activity log wording pending ADR-003 retention).
6. "Who helps us run it" (processors: Supabase, Cloudflare, Backblaze, GitHub; DPDP contract terms are an owner action, CONSENT section 5).
7. "Your choices" (C8: download, correct, withdraw or delete, nominee (hidden while OPEN), complain: grievance contact [owner to fill in], 7-day reply, 30-day fix, the Data Protection Board of India).
8. "Children" (CONSENT section 3 summary: no accounts under 18; a parent or guardian adds a child's records).
9. "Not a medical device" (C6 text).
10. "Changes to this policy" (re-consent for material changes: a compliance question, not an owner decision).
Contents list at the top with in-page links on 768 and up.

| Width | Layout |
|---|---|
| 360 | One column; "In short" box under the h1; contents as a collapsible `details` "On this page" (closed by default, opens with Enter or Space); sections with `h2` headings, 48 px link targets in the footer |
| 768 | 38rem column centred; contents shown as an open list under the "In short" box |
| 1280 | Two columns: sticky contents list left (14rem), text right (38rem). Contents are plain in-page links; the current section is marked with the words "(you are here)" and a bold weight, not only colour. Reading order: h1, short box, contents, text |

Keyboard and focus: skip link "Skip to main content" first; then header link, contents links, text (links inside), footer links. Heading order h1, h2 only (h3 inside long sections). Focus ring tokens section 6. In-page link targets get `scroll-margin-top` so the focused heading is not hidden under a sticky header (2.4.11). Back and forward browser buttons work for in-page links.

## Delete your account (`/delete-account`)

Public part (no sign-in), top to bottom:
1. h1 "Delete your account".
2. The same C9 text as the in-app screen CN-7 (with the OD-012 (decided) timing: within 30 days): "This will remove your name, your records and your files from this app. Your data, backup copies included, is gone within 30 days of your request." followed by the four bullets (reports you added for other people stay with them; your own reports are removed; copies in our nightly backup expire on their own; your family will see that you have left). Sentence about how you are told it is done: placeholder "[How you are told it is done: OPEN, pending owner]" (OD-012 (decided)). The page cannot ship with the placeholder.
3. "What we keep after deletion": from DATA_INVENTORY (retained data must be disclosed, STORE_CHECKLIST B5): the deletion request record keeps only the request date, the completion date and a non-identifying id (STORY-088 AC-7). Anything else is listed by compliance-reviewer; nothing is invented here.
4. "Want a copy first?" link "Download my data" (to `/download-my-data`).
5. How to ask: "To ask for deletion, sign in with Google. We do this so only you can delete your account." Main button "Continue with Google". Under it a text link "I cannot sign in" opening a short section (`w.public.cannotSignIn`): "Write to <grievance contact, owner to fill in>. We reply in 7 days." This alternative request path (email from the registered address) is OPEN in CONSENT.md section 5 (security-engineer to decide): until decided, only the sentence about the contact is shown, because the contact is also the grievance route; no promise of deletion by email is made.
6. Footer links.

Signed-in part (after Google sign-in; the same page changes in place and focus moves to the new h1 or status heading):
- Account found: the same two steps as CN-7. Step 1 shows "Download my data first" (outlined), main filled "Keep my account", outlined error-style "Delete". Step 2 dialog "Delete your account? After 7 days this cannot be undone." with "Delete my account" and "Keep my account" (first focus "Keep my account"). Calm users see two plain confirmations (second: "Last check: your own reports will be removed for good. Delete?").
- After confirm: "Request received on <date>. Your data, backup copies included, will be gone by <date + 30 days>." (OD-012: shown at request time; no email promised), "OK"; the person is signed out on all devices (STORY-088 AC-3).
- Owner with other members remaining: "You are the owner. Choose a new owner first." No delete button (OD-010, decided).
- Google identity with no account: "We have no account for this Google sign-in. There is nothing to delete." (The person has proved the Google identity, so this does not reveal anything to a third party.)
- A person under 18 has no account (children are profiles only): not applicable.

| Width | Layout |
|---|---|
| 360 | One column; buttons stacked: "Continue with Google" (filled, 56 px, full width); in the signed-in part "Download my data first", "Keep my account" (filled), "Delete" with 32 px gap above it |
| 768 | 38rem column; same stack |
| 1280 | Two columns inside 72rem: text left (38rem), a card right ("Ask for deletion": the sign-in button or the signed-in buttons, and the footer links). DOM order: h1, text, card. In Calm Mode (signed in, Calm chosen; signed-out visitors always get Standard) type is `type.calm.*` and the card is not a separate column |

Keyboard and focus order: skip link; header link; h1 (focus on arrival after route change only); text (no focusables except links); "Download my data" link; "Continue with Google"; "I cannot sign in" disclosure; footer. Dialog: W-3; Escape means "Keep my account". Focus never lands on "Delete" first.

## Download my data (`/download-my-data`)

Public part: h1 "Download my data"; body (CN-6 text, web variant): "You will get one file with your details, reports, test results and emergency card. For anything else we keep about you, ask the app administrator. It is made in this browser and not stored on our servers." The note: "Reports you added for other people are not in your file; only their date, type and the person's name are listed." Main "Continue with Google" (when signed out). When signed in: the in-app CN-6 screen content in place (main "Download", progress "Adding report 12 of 200", "Keep this page open", "Saved. Look in your browser's downloads.", partial failure list, "Try again").

| Width | Layout |
|---|---|
| 360 | One column; main button full width |
| 768 | 38rem column |
| 1280 | 38rem column on the left; on the right a card "What is in the file" listing the same items as the text (no new information) |

## States (all six)

| State | Privacy policy | Delete your account | Download my data |
|---|---|---|---|
| Empty | not applicable | not applicable | Signed in with no reports: "Your file will have your details only." |
| Loading | Static page: no loading state (no script is needed to read) | Request: "Sending request..." on the button; sign-in: "Signing in..." | "Adding report 12 of 200" in words and numbers, static bar under reduced motion |
| Error | not applicable | "We could not send the request. Nothing was deleted. Try again." Google failure: "Could not sign you in. Try again." | Missing files: "1 file could not be added: <name>. Try again" |
| Offline | The page already loaded stays readable; links to other pages go to the browser's offline page. The in-app policy link says "Needs a connection" when offline | The text stays; "Continue with Google" and "Delete" show "Needs a connection", disabled with that reason | "Needs a connection", disabled |
| Locked | Not applicable (public; and no web app lock) | Not applicable | Not applicable |
| No permission | Everyone may read | Every signed-in role may ask to delete own account; Owner with members refused as above | Every role may download own data. Signed out: sign-in first |

## Accessibility and zoom
- Real headings, lists and landmarks; the footer is a `nav` named "About this app". Links are underlined text and 4.5:1 (at least 6.83:1 in all four sets, tokens appendix A); link text is meaningful out of context ("Read the privacy policy", not "here").
- 200% zoom: single column; the 1280 contents list becomes the 360 `details` list; no horizontal scroll; tables (if any in the policy: retention table) become stacked rows below 768 px viewport (see the table note in `family-setup.md`).
- Reduced motion: `details` and page changes instant.
- Reading level about age 12 (consent spec); the legal sections are plain sentences, no legal Latin; defined terms are the glossary's.

## Open points
- OD-012 decided: confirmation shown at request time. Still open: the email request path for people who cannot sign in (CONSENT.md section 5; "I cannot sign in" shows the contact only).
- D4 (mobile consent): grievance contact, bucket regions: placeholders until the owner supplies them.
- Final page URLs depend on the domain the owner registers (or the Cloudflare Pages default). The Play listing needs the final URL.
- Lawyer review of the policy text before friends' families join (STORE_CHECKLIST owner action 4).
