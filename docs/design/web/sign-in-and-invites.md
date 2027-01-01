# Web flow: sign-in and invites

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0; updated for slice 3 on 20 Dec 2026 (SI-7, SI-9, cache wording). Date: 19 Dec 2026.
Starting point: `docs/design/mobile/sign-in-and-invites.md` (same screen IDs SI-1 to SI-9, same copy, same keys). Names and glossary: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md`. Web-wide rules (breakpoints, shell, focus, zoom, offline): `docs/design/web/calm-mode.md` section "Web-wide rules". Web-only strings use the key prefix `w.signin.*`; every string that is the same as mobile uses the same key as mobile.
Stories: STORY-085 (AC-1 one button, AC-3 cancel), STORY-086, STORY-066 (AC-2 web copies the link; AC-4 no owner invites; AC-5 and AC-7 under 18), STORY-100, STORY-067 (AC-8 web: open link, sign in with Google, land in the family), STORY-065, STORY-069, STORY-062.

Widths used in this file: "360" = 360 to 767 px, "768" = 768 to 1279 px, "1280" = 1280 px and up (see web-wide rules). Desktop adds room, not features.

## Order for a new person (team-lead position 1; design-manager sign-in review, blocking 1)

Consent comes before Google sign-in and before any account or profile row exists (STORY-091 AC-2, STORY-067 AC-1):

1. The person opens the invite link (`/join#...`; the token is in the fragment and is removed from the address bar after it is read).
2. SI-2 `Invite to join family "<family name>"` shows an invite preview from the rate-limited Edge Function `invite-preview(token)`. It returns only three things: the family's display name, the inviter's first name and the number of people. Nothing else is shown before consent: no member names, no roles list of named people. Body: "<Inviter first name> invited you. <n> people have joined." (each part left out when there is no inviter or no number; STORY-121) plus the role line "You will join as <Role>." with its meaning. Main button "Join" (it does not start Google; it starts consent). Same preview in the invite-problem cases: an unknown, used or expired token shows SI-3 and never reveals whether a token existed.
3. CN-1 to CN-4 (`consent.md`). "Not now" and "No, do not join" close the flow with nothing stored and return to SI-1. No sign-in has happened, so there is nothing to sign out of.
4. Google sign-in (the "Continue with Google" button appears on the last consent screen CN-4 as the main action "I understand" (it starts Google sign-in); keys mobile CN-4 name). Then the server checks the token and the Google identity together (`prepare-invite`, then `redeem-invite`) and records consent at redeem. Member names appear only after joining.
5. FS-1, CM-1, Home.

A returning member: SI-1, Google, Home (no invite, no consent screens unless the policy version changed).

## No session and no invite in the address (team-lead position 2; design-manager blocking 2)

A person who goes to the web address with no session and no invite link sees SI-1. SI-1 offers, under "Continue with Google" (for returning members), a second block "Have an invite link?": the sentence "Open the link, or paste it here." a text field "Paste your invite link" (label above, never placeholder only) and a button "Use this link" (outlined). A pasted link is read in the page (the token is never sent to a server until the preview call), and the person continues at SI-2. Invalid text: "This is not an invite link. Check that you copied all of it." (`w.signin.paste.invalid`). If the person has no link: "No link? Ask the person in your family who runs this app." The same block appears on SI-4, without that last line: SI-4 has already said whom to ask (STORY-122). There is no QR scanner on web (the person uses a phone camera and opens the link).

A Google sign-in with no membership and no invite goes to SI-4 "This app is invite-only": body "Ask your family for an invite link." and the "Have an invite link?" block above, so a person who has a link but came the wrong way is not stuck. "We did not make an account for you." stays.

## What differs from Android

| Item | Android | Web |
|---|---|---|
| Invite link | App Link opens the app | The same link opens the web route `/join` in the browser. The token is in the URL fragment (ADR-003); the page reads it, then removes it from the address bar with `history.replaceState`, and sends `Referrer-Policy: no-referrer`. Reason: the fragment is not sent to servers or logged, and removing it stops it leaking through the address bar or a screenshot |
| QR scanner (STORY-067 AC10) | In-app scanner, v1.1 (OD-042) | None on web. A person with a QR uses their phone camera and opens the link |
| SI-8 main button | "Share" (system sheet) | "Copy link" (STORY-066 AC-2) |
| SI-5 | Network failure on refresh: stays where it is, offline banner. Refused refresh: wipes the saved copy, then SI-5 "Please sign in again. Your saved reports are still on this phone." or, after a wipe, "Please sign in again. For your safety, the reports saved on this phone were removed. They come back when you sign in." (`m.signin.again.wiped`) | The web caches nothing (OD-007; ADR-006 item 8), so there is nothing to keep or wipe, and no sentence about saved reports appears anywhere on web; `m.signin.again.wiped` is never used on web. A refused refresh simply goes to SI-1 "Welcome" with the banner "Please sign in again. Nothing about your records is saved in this browser." (built as catalogue key `signin.status.again`, design name `w.signin.again.body`). A network failure on refresh shows the offline banner and the page stays where it is |
| SI-6 copy | "...Your records saved on this phone have been removed." | `w.signin.removed.body`: "The owner removed you from this family." (no wipe sentence) |
| Google button | Native account chooser | One "Continue with Google" button; Google's own sign-in window or page opens. Cancel returns to SI-1 with no error dialog (STORY-085 AC-3). Which web mechanism is used (Google Identity Services ID token, which `prepare-invite` needs per ADR-003, or a redirect) is for ADR-003. The design needs only: one button, no other method |
| Third-party script | n/a | The Google script loads only on SI-1 and on the last consent screen CN-4 (SI-2 no longer signs in), and on the public pages only after "Continue with Google" is pressed (`public-pages.md`, calm-mode.md W-5b). Reason: a privacy page should not tell Google it was opened. I did not verify Google's branding rules for the button today; react-developer reads them before building (https://developers.google.com/identity/branding-guidelines, not opened) |

## Screens and layout

All screens: one main action, the same titles as NAVIGATION section 3. No app shell (no rail, no tabs) on SI-1 to SI-6: they are outside the app. SI-7 to SI-9 are inside the app shell (More, Family, Invite someone).

### SI-1 Welcome, SI-2 Invite to join family, SI-4, SI-5, SI-6 (full-page, signed out)

| Width | Layout |
|---|---|
| 360 | One column, side padding `space.4`. Order: app name (`type.headline`), body (`type.body`, three paragraphs, identical to mobile), main button "Continue with Google" (56 px high, full width, "G" mark beside the words), text link "Read how your data is used" (48 px target, opens `/privacy`). Body text scrolls; the button is not pinned on web (the page is short; at 200% zoom it follows the text and stays reachable by Tab) |
| 768 | Same single column centred, `max-width: 38rem`, top padding `space.7`. Button width 24rem, not full width (a full-width bar across 768 px is hard to aim at) |
| 1280 | Two columns inside a 72rem container: left column app name and body (38rem), right column a plain `surfaceContainer` card (`radius.md`, `space.5` padding) holding the button, the privacy link and the line "You will sign in with Google. We get your name, your email and the link to your profile picture." Reading order stays: name, body, card. No illustration with text in it. For SI-2 the right card holds role line and "Join" |

SI-2: title `Invite to join family "<family name>"`; body from `invite-preview` as above (inviter first name; the number of people stands on the consent page, STORY-122). While it loads and when it fails the title is "Join a family"; the tab title is that at all times, so the family's name is not in the browser's history; role line with meaning; the line "This invite is for someone 18 or older."; main "Join" (starts CN-1, not Google). The 1280 right-hand card holds the role line and "Join". Handover variant per mobile. SI-3 (invite problem) and SI-4 use the same page frame, error icon plus words, main "Back". Except SI-3 already-a-member (design section 171, 25 Dec 2026): no error icon and no error colour, the title words unchanged, then "If this invite is from your own family, you do not need it. Nothing has changed." and "Back". Copy identical to mobile (keys `m.signin.*`), except the web-only rows in the table above.

### SI-7 Invite someone, SI-8 Invite ready, SI-9 Open invites (owner, standard mode, inside the shell)

Slice 3 additions (all Standard scale, OD-023):
- SI-7 age confirmation (STORY-066 AC7; CONSENT.md 4.2): a checkbox row "This person is 18 or older" (`m.signin.new.adult`), unticked, after the role list and the optional switch, directly above "Create invite" (order as mobile SI-7). "Create invite" stays `aria-disabled` until it is ticked; the reason line names the first thing missing: "Choose a role first", then "Tick that this person is 18 or older" (mobile words and keys `m.signin.new.reason.role|reason.adult`). The server refuses a request without the confirmation. SI-2 says "This invite is for someone 18 or older." (B3; below the role line, same text size, `signin.invite.adultOnly` (shared with mobile; the words are the same)), so the person sees the rule before consent. "Copy link" copies only the link. The handover picker lists only people who are 18 or older today (STORY-065 AC9).
- SI-7 handover email (mirrors mobile): after a managed person is picked in the optional switch, a field "Their Google email" (`signin.new.email.label`) appears between the picker and the age checkbox, label above, help line "Use the Google account {name} will sign in with." (`signin.new.email.help`, linked with `aria-describedby`). Required, `type="email"`, `autocomplete="off"`, `inputmode="email"`. Errors on blur or on submit, under the field and in the error summary: "Add their Google email" (`signin.new.email.error.empty`) and "Check this email" (`signin.new.email.error.invalid`). Reason line order for "Create invite": "Choose a role first", then "Add their Google email" (`signin.new.reason.email`), then "Tick that this person is 18 or older". The email is never shown again: not on SI-8, not in SI-9 (which shows "For <name>"), and it is not kept in the page after creation. When someone opens a handover invite with a different Google account, SI-3 "This invite can't be used" is shown with no hint about why.
- SI-7 roles: Caregiver, Member and Viewer only. There is no Owner radio and no way to create an owner invite (STORY-066 AC4, L6; owners come only from the bootstrap script). A help-card line at 1280: "There is one owner of the family." (`w.signin.new.oneOwner`).
- SI-9 `under_18` result (STORY-066 AC5; CONSENT.md 4.2): an invite the server marked used with reason `under_18` stays in the list as a row with an alert icon and the words "This person could not join. They must be 18 or older. You can add them as a child instead." (STORY-066 AC5 and CONSENT.md 4.2, word for word; `m.signin.open.under18`) and a link "Add a person" (to FS-3, where a date of birth under 18 leads to FS-4; FS-4 has no address of its own). The row holds no name, date of birth or age (the server kept none). At 768 and up the text sits in the "For" and "Expires" cells as one spanning cell. It stays listed until the invite's expiry date, like an open invite (N4), then goes. Other used or expired invites are not listed.

| Width | SI-7 | SI-8 | SI-9 |
|---|---|---|---|
| 360 | Roles as a radio list, 72 px rows; optional switch; "This person is 18 or older" checkbox; "Create invite" below, reason line under it | QR (240 px square, white, quiet zone) above the link text; "Copy link" full width; "See open invites" text button | List of rows, each: role, who for, "Expires on <date>" |
| 768 | Same, in a 38rem column beside the sidebar | QR and link side by side (QR left 240 px, link and lines right); "Copy link" under the link | Real table: Role, For, Expires. Header cells are `th scope="col"` |
| 1280 | Form left (38rem), a short help card right: the four role meanings as a definition list (the same sentences as NAVIGATION section 7), no new information | As 768 with more padding; link text on one line | Same table, wider columns |

SI-8 details: the QR is an image with no text baked in; alt text "QR code for the invite link; use Copy link instead". "Copy link" copies the exact link; success is announced in a live region (`role="status"`) and the button text changes to "Copied" (the live region is for screen readers only, so the word is not on the page twice; a failed copy is shown to everyone; STORY-122) for the time the focus stays on it, then returns (no timer-only meaning: the live region carries it). If the clipboard is blocked: the link text is already selectable and a line says "Could not copy. Select the link instead." (`w.signin.ready.copyFailed`). No "Share" on web (the browser share sheet is not reliable on desktop; not offered).

## Keyboard flow and focus order

- Skip link is not shown on SI-1 to SI-6 (no repeated navigation). Inside the shell (SI-7 to SI-9) the first Tab stop is "Skip to main content", then the shell (person button, navigation, account), then main.
- Focus on arrival: the page `h1` (tabindex -1) so a screen reader announces the title first; the visible ring is not drawn on the heading (it is not interactive) but the page title in the tab also changes (`document.title` = screen title + app name). If the heading holds a person's name, a report's kind or date, or health data, the tab uses a fixed word instead (the browser keeps tab titles in its history).
- SI-1 order: h1, body, "Continue with Google", "Have an invite link?" field and "Use this link", "Read how your data is used". SI-2: h1, body, role line, the 18 line, "Join". SI-3 to SI-6: h1, text, main button.
- SI-7 order: h1, role radio group (one Tab stop; arrow keys move and select, per WAI-ARIA radio pattern), switch (if shown), "This person is 18 or older" checkbox, "Create invite". Disabled "Create invite" stays focusable (`aria-disabled="true"`) so the reason line ("Choose a role first" or "Tick that this person is 18 or older") is reachable and read (it is also `aria-describedby`).
- SI-8 order: h1, link text, "Copy link", "See open invites". The button's accessible name stays "Copy link" (the visible "Copied" is announced by the live region and the name returns on blur), so a second press is announced again. After "Create invite" succeeds, focus moves to the SI-8 h1.
- Enter and Space activate buttons; Escape does nothing on these pages (no dialogs).
- Focus ring: tokens section 6 (3 px `color.primary`, 2 px offset, 1 px surface gap, `:focus-visible`). Never removed; in forced-colors mode the system focus colour is used.

## States (all six)

| State | SI-1 to SI-6 | SI-7 to SI-9 |
|---|---|---|
| Empty | not applicable; SI-9 "No open invites" | SI-7 no managed people: the switch is hidden |
| Loading | Button shows the words "Signing in..." (no spinner needed; if a spinner is drawn it is static under reduced motion) and is `aria-disabled`; accept step "Joining..." | "Creating invite..." on the button |
| Error | No connection: "You need internet to sign in" with "Try again". Google failure or blocked sign-in window: banner (`errorContainer`) "Could not sign you in. Try again." plus web line "Your browser may be blocking the Google sign-in window." (`w.signin.error.blocked`). Cancelled: back to SI-1, no dialog | Creation fails: no link shown, banner "We could not make the invite. Try again." |
| Offline | The browser reports offline (`navigator.onLine` false, and any failed request): banner "Offline. This page needs a connection." (`w.common.offlineBanner`; the phone's wording about saved data does not apply). The button stays enabled and fails with "You need internet to sign in" (the browser's flag can be wrong, so we try) | "Needs a connection" on the button, disabled with that reason line |
| Locked | Not applicable. The web app has no app lock in the MVP (OD-004, decided 19 Dec 2026: lock on Android only). What applies instead: a session whose refresh is refused goes to SI-1 with the "Please sign in again" banner (see the SI-5 row above) | Same |
| No permission | A signed-in person with a valid invite but already in a family: SI-3 "You're already in a family" | Owner sees SI-7 to SI-9 (owner invites cannot be created). Caregiver, Member, Viewer: the "Invite someone" row is not shown (hidden, not greyed). A stale link to `/family/invite`: "Only the owner can invite people" with "Back" |

Page-level "no permission" for a signed-out visitor on any app URL: redirect to SI-1; the address is kept and used after sign-in (only the path, never the invite token).

## Calm Mode on web

SI-1, SI-2, SI-3, SI-4, SI-5 (sign-in again) and SI-6 are seen before the person has chosen a look, so they use the STANDARD scale for everyone: `type.body` (18 px), the Standard type tokens, 56 px main button, one main button per screen. No `.page-calm` class is used on them. Owner decision of 20 Dec 2026 ("option B"). Reason: no standard requires larger sizes (WCAG 2.2 sets no minimum text size; the WCAG 2.2 target minimum is 24 x 24 CSS px), text still scales with browser zoom to 200%, and the owner found the Calm sizes bigger than needed. This supersedes design review B5, which had asked the web to match mobile's Calm scale on these screens, and the earlier line "built at the Calm scale for everyone (design-manager approved)". A person who has chosen Calm and then sees SI-5 (session ended) still sees the Standard scale there (and on SI-6), because the page is outside the app. SI-7 to SI-9 do not exist in Calm Mode.

## Zoom, motion, language

- 200% zoom: a 1280 px window becomes about 640 px wide and uses the 360 layout; nothing is clipped, no horizontal scroll, the button follows the text. 400% (reflow, 320 CSS px): the same single column.
- Reduced motion (`prefers-reduced-motion: reduce`): no transition, no spinner animation; progress is words only. There is no animation on these screens otherwise (tokens section 7).
- All strings through i18n; Hindi arrives in v1.1 and the column widths are in `rem` so longer words wrap rather than clip.
- Disclaimer footer is not required here (no lab values).

## Open points (for the team lead; all inherit mobile decisions)

- O1 is settled by position 1 (preview shows family name, inviter first name and count only). O2 to O4 as in the mobile file. Web adds: W1, what the web uses for Google (ADR-003), no design impact beyond the table row above.
