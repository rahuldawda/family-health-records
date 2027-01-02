# Web flow: consent, disclaimer, privacy, data download and account deletion

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Starting point: `docs/design/mobile/consent.md` (CN-1 to CN-7; copy and keys `m.consent.*` unchanged). Copy source: `docs/compliance/CONSENT.md` C2 to C9 (compliance guidance, not legal advice; compliance-reviewer owns the words). Web-wide rules: `docs/design/web/calm-mode.md`. Public pages (no sign-in): `docs/design/web/public-pages.md`. Web-only strings: `w.consent.*`.
Stories: STORY-091 (AC-1 web policy page without sign-in; AC-2 and AC-3 have web tests), STORY-090, STORY-087 (AC-4 archive downloads in the browser), STORY-088 (AC-2 web deletion), STORY-080, STORY-092.

## What differs from Android

| Item | Android | Web |
|---|---|---|
| CN-3 "On your phone" block | A locked copy of your own records, wiped at sign-out | Replaced by "In this browser": "Nothing about your records is saved in this browser. When you close the page it is gone." (`w.consent.where.browser`). Reason: ADR-006 item 8. Compliance-reviewer to confirm the wording; the Gemini Nano paragraph is Android only (web does not use it, STORY-019 AC-5): on web the "No cloud AI" block reads "Your papers are read in this browser. They are never sent to an AI company." (`w.consent.where.noAi`; compliance to confirm, CONSENT.md 8.4 still binds the Android sentence) |
| CN-6 Download my data | "Made on your phone", system "Save to" picker | "Made in this browser and not stored on our servers." The browser saves the file to its download location; no picker. Keep the page open until it says "Saved" |
| CN-7 after confirm | Signed out on all devices, cache wiped | Signed out on all devices; nothing to wipe in the browser |
| Public entry | Link from CN-5 | `/privacy` and `/delete-account` are public pages (`public-pages.md`); CN-5 and CN-7 are their signed-in counterparts and use the same copy |

## Screens and layout (CN-1 to CN-4: one idea per page, no pre-ticked box)

| Width | Layout |
|---|---|
| 360 | Single column, `type.body`. "Step 1 of 4" in words above the h1 (never a bar alone). Buttons stacked: main filled button first (full width, 56 px), then "Back" (text) or "Not now" (CN-1) below it. The CN-2 checkbox row is one 56 px target |
| 768 | Column `max-width: 38rem` centred in the main area. Buttons side by side with the main (filled) button on the right and "Back" on the left. DOM order is main button first, then "Back" (Tab reaches the main action first); the visual order is swapped with `flex-direction: row-reverse` on that pair only |
| 1280 | Two columns inside 72rem: a narrow left column (14rem) lists the four steps as a plain ordered list ("1 What we keep", "2 Your family can see this", "3 Where your data lives", "4 Please read") with the current one marked by the words "(current)" and a bold weight, done steps with a check_circle icon and the word "Done"; the right column (38rem) holds the screen. The list is not navigation (steps cannot be skipped): it is text, not links. Reading order: h1, text, buttons, then the step list is placed after in the DOM and shown on the left through grid placement (the one place where grid placement differs from DOM order; harmless because the list is supplementary). If design-manager prefers none, drop the list |

CN-1 Title "What this app keeps about you", bullets, "Why:" paragraph, "We do not sell your data..." paragraph, main "Continue", "Not now" closes the flow and returns to SI-1: nothing is stored (no sign-in has happened yet; STORY-091 AC-3). CN-2: title, body, the line "Your family has <n> people." (the count comes from `invite-preview`; no names are shown before the person has joined), the four role meanings, the checkbox row (unticked), "I agree" disabled until ticked with the reason line "Tick the box to continue" (a live region), outlined "No, do not join" (returns to SI-1, nothing stored; it never says "sign out"). CN-3 four blocks, each a heading with an icon and the word; the open line "Some storage companies may be outside India: [OPEN until bucket regions are confirmed]" is shown only while it is open and the page cannot ship with it. CN-4: "Please read", disclaimer, bold line, main "I understand" (the mobile name; pressing it starts Google sign-in; consent is recorded at redeem, after the server has checked the invite and the Google identity together). Order for a new person: SI-2, CN-1 to CN-4, Google, FS-1 (see `sign-in-and-invites.md`). All copy identical to mobile except the table above.

## CN-5 Your privacy (Settings, Your privacy)

| Width | Layout |
|---|---|
| 360 | Line "You agreed to the privacy policy on <date>."; three rows 72 px, icon plus words: "Read the privacy policy" (opens `/privacy`, in the same tab), "Download my data", "Delete my account"; then the "How to complain" paragraph; a note "Correct anything wrong: edit it in the app."; "About and disclaimer" link |
| 768 | Same list in a 38rem column |
| 1280 | The rows in a 38rem column on the left; on the right a plain card repeating "How to complain" (the grievance contact, once the owner supplies it, D4) so it is visible without scrolling. It is the same text, not a new feature |

## CN-6 Download my data (web)
Body as mobile, with "made in this browser". Main "Download". Progress in words and numbers "Adding report 12 of 200" (`role="status"`, updates at most once per second to avoid chatter); with reduced motion no bar animation. While it runs: "Keep this page open" (`w.consent.download.keepOpen`) and the browser's leave-page prompt is armed (only while the export runs; the one place the web uses `beforeunload`). Done: "Saved." plus a text line "Look in your browser's downloads." (the app cannot open the folder). Partial: "1 file could not be added: <name>. Try again". Note: "Reports you added for other people are not in your file; only their date, type and the person's name are listed." A large archive is built as a stream so the tab does not hold it all in memory (react-developer to confirm feasibility with the chosen ZIP library; if not feasible, the page says the largest size that works; unverified).

## CN-7 Delete your account (signed in)
Same two steps as mobile: step 1 body, bullets, outlined "Download my data first", main filled "Keep my account", then lower with 32 px gap the outlined `color.error` "Delete". Step 2 is a dialog (W-3): "Delete your account? After 7 days this cannot be undone." with "Delete my account" (error style) and "Keep my account" (first focus: "Keep my account", never the destructive button). Confirmation channel: OPEN. OD-012 (decided): no email is promised; the confirmation is shown at request time with the completion date. After confirm: "Request received on <date>. Your data, backup copies included, will be gone by <date plus 30 days>." with "OK" (same words and keys as mobile CN-7). Live data is purged by day 23 and backups by day 30; the page states the 30-day date. Owner with other members: "You are the owner. Choose a new owner first." and no delete button (OD-010, decided: ownership must be transferred first).

| Width | CN-7 layout |
|---|---|
| 360 | Single column; buttons stacked in the order: "Download my data first", "Keep my account" (filled), "Delete" |
| 768 | Column 38rem; the same stack |
| 1280 | Column 38rem on the left; on the right a summary card "What happens" with the bullets (the bullets move there, they are not repeated). DOM order: h1, body, bullets, buttons |

## Keyboard flow and focus order
- CN-1 to CN-4: on arrival focus goes to the h1. Tab order: step line, h1 area (not focusable), body links (none), main button, "Back" or "Not now" (or "No, do not join").
- CN-2: h1, role list (read as text), checkbox, "I agree", "No, do not join". Space toggles the checkbox. "I agree" is `aria-disabled` and keeps focusable so the reason line is read.
- CN-5: rows are links or buttons in list order. CN-6: "Download", then "Try again" or the partial-failure links. CN-7: "Download my data first", "Keep my account", "Delete"; the dialog follows W-3 (Escape = "Keep my account"). Focus never lands on a destructive button first.
- Focus ring and target sizes: tokens section 6; W-3.

## States (all six)

| State | CN-1 to CN-4 | CN-5 to CN-7 |
|---|---|---|
| Empty | not applicable | CN-5 never empty. CN-6 with no reports: "Your file will have your details only." |
| Loading | Saving: the button shows "Saving..." and is `aria-disabled`; no group data is drawn behind | CN-6 progress as above; CN-7 "Sending request..." |
| Error | Stay on the screen; banner "We could not save your answer. Try again." No group data is shown (STORY-091 edge) | CN-6 missing-file list; CN-7 "We could not send the request. Nothing was deleted. Try again." |
| Offline | Banner (`w.common.offlineBanner`); CN-2 and CN-4 buttons show "Needs a connection" (consent needs a connection) | CN-5 text is readable; the policy link works only if the page is already cached by the browser's normal HTTP cache, otherwise the browser's offline page; CN-6 and CN-7 "Needs a connection", disabled with that reason |
| Locked | Not applicable (no web app lock, see `calm-mode.md` W-5) | Not applicable |
| No permission | Every role must consent; not role dependent | Every role may download own data and delete own account. Owner delete refused as above. A person under 18 has no account |

Agree again after a new privacy or family text (STORY-110, 23 Dec 2026): CN-1 to CN-3 are shown before Home in the person's chosen look, with the title "We changed our privacy policy". On every screen the refuse button is "Not now", never "No, do not join", and "Download my data" and "Delete my account" are offered. An app without the new text shows "This app needs an update" (web: "This page needs an update") with the same two rows. Words, ids, order and states: `docs/design/contracts/STORY-110.md`.

## Calm Mode on web
Consent at first join happens before the person has chosen a look, so it uses the STANDARD scale (`type.body`, Standard type tokens, `size.targetMain` buttons; layouts above), for everyone (owner decision of 20 Dec 2026, option B). The Calm variant below applies only to people who have already chosen Calm at setup (for example CN-5 to CN-7 opened from Settings, or consent shown again later): same screens at `type.calm.*`, 64 px buttons, one idea per page; CN-7 uses two plain confirmations (second: "Last check: your own reports will be removed for good. Delete?"). The 1280 step list and summary card are not shown in Calm (single column only), because extra panels are noise for the first-time 70-year-old.

## Zoom, motion
200% zoom: the single column; buttons stack; nothing pinned (the web page scrolls as one document), reasons lines stay next to their buttons. Reduced motion: no transitions between steps; the step change is a page change with focus on the h1. Reading level and text sizes as mobile.

## Open points
- Wording "papers" versus "reports" (mobile D1) is a compliance question, not an owner decision; grievance contact and bucket regions stay placeholders until the owner supplies them.
- W1: the web "In this browser" and "No cloud AI" variants above need compliance-reviewer's wording.
