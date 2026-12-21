# Design sign-off before build: S5-B3, emergency card in two taps with its offline copy

Reviewer: design-manager. Date: 21 Dec 2026. Plan row: `docs/stories/SLICE5_6_PLAN.md`, S5-B3.

Checked:
- `docs/design/mobile/emergency-card.md`: EC-1, EC-2, EC-4, and "Interim (slice 5-6)";
- `docs/design/web/emergency-card.md`;
- `docs/design/mobile/calm-mode.md`: CM-3, CM-4, and "Interim" Home slot 7;
- `docs/design/web/calm-mode.md`;
- `docs/design/NAVIGATION.md`: 11.2 and 11.3;
- OD-007 and OD-023;
- the S5-B2 build (`apps/*/src/emergency/EditEmergencyCard.tsx`, `packages/i18n/locales/en/emergency.json`).

The designs are complete on content, order and states. What was missing for a build is the exact keys, test ids, sizes under OD-023, the 200% text behaviour and the TalkBack text. Those are fixed below. Where this file and the two `emergency-card.md` files differ, this file wins for S5-B3.

## Verdict per item

| Item | Specified enough to build? |
|---|---|
| Home entry, Standard (slot 7, `EmergencySlot`) | Yes, with the OD-023 size fix in A |
| Home entry, Calm | Yes for the button. Open question Q1: which person tap 1 opens |
| EC-1 Whose? | Yes, with B (keys, ids, 200% text, TalkBack) |
| EC-2 card, online | Yes, with C. The read-only body is already built in S5-B2 (`EditEmergencyCard`, not editing) and is reused |
| EC-2 states: "Last updated <date>", "Available when online", "Not available offline yet" | Yes. The interim table in the mobile file gives the copy, and D gives keys and ids. "Not available offline yet" is the plan's name for the "Offline, nothing saved yet" state; its copy is the interim text, not those four words |
| EC-4 About (C7) | Open question Q2: a separate page, or the inline C7 text and tick already built in S5-B2 |

## A. Sizes (OD-023 replaces the "64 dp in both looks" lines)
- **Home "Emergency card" button** (outlined, icon emergency plus the word): Standard 56 dp/px (`size.targetMain`), Calm 64 (`size.targetCalm`). `mobile/calm-mode.md` CM-3 item 6 and the mobile Interim "EC-1 and the Home entry" say 64 dp in both looks; OD-023 (option B) makes Standard 56.
- **"Call <name>"** (filled, icon call): Standard 56, Calm 64. On Android it is pinned at the bottom in both looks; on web it follows the contact block, as the web file says.
- **EC-1 rows**: 72 dp/px minimum in both looks. Names are in `type.title` (Standard) or `type.calm.title` (Calm), with the initials circle in Calm only. The age is on its own line in `type.body` / `type.calm.body`.
- **EC-2**: the blood group value is `type.value` (36) or `type.calm.value` (44). Labels are `type.title` / `type.calm.title`; items are `type.body` / `type.calm.body`. "Last updated" is `type.body` / `type.calm.body` in `color.onSurfaceVariant`.

## B. EC-1 Whose?
- **Title.** `emergency.whoseTitle` = "Emergency card" (h1, `PageTitle` on web). Each row reads name, then `family.list.you` (own person, first), then `family.list.age`.
- **Offline row** (Android; another person who is not managed). It is drawn at `opacity 0.7`, not pressable, with the line `emergency.availableOnline` = "Available when online" under the age. It does not count as a tap target.
- **Test ids.** List `ec-whose`; row `ec-person-<profileId>`; offline line `ec-person-<profileId>-offline`. These are suggested names; the qa-lead may rename them in the S5-B3 contract.
- **200% text.** A row grows in height and never cuts the name. Whole words wrap (no mid-word break; the S5-B2 R1 rule). "(you)" stays with the name. Age and "Available when online" each take their own line.
- **TalkBack and screen readers.** The row is one element, a button on Android and a link on web. It reads "Asha (you), Age 72, button". An offline row reads "Ravi, Age 45, Available when online, disabled".
- **Skip rule.** When only one person can be reached (only person, or offline with only the own and managed cards saved), tap 1 opens EC-2 directly. On web, offline, EC-1 is not shown: the card needs a connection on the web (`w.emergency.offline`).

## C. EC-2 card
- **Order, top to bottom.**
  1. h1 = the person's name, with `family.list.age` under it.
  2. `emergency.lastUpdated` = "Last updated {{date}}". The date is the card's `updated_at`, written with `formatDate`, India day.
  3. Offline only: the banner (D).
  4. Blood group, Allergies, Conditions, Medicines and the contact block, as built in S5-B2. Every section label is a heading (S5-B2 review item 6).
  5. "Edit card" (editors, Standard only).
  6. `disclaimer.footer` last (NAVIGATION 11.3; on Android the scroll padding is the pinned bar's height plus `space.4`).
- **"Call <name>".**
  - Copy: `emergency.call` = "Call {{name}}". Accessible name: `emergency.callLabel` = "Call {{name}}, {{relationship}}"; when no relationship is recorded, "Call {{name}}". Test id `ec-call`.
  - With no contact phone recorded, there is no Call button and no pinned bar. The contact fields show "Not recorded".
  - Android with no dialler: `emergency.noDialler` = "This phone cannot make calls. The number is: {{number}}" (test id `ec-no-dialler`).
  - Web: `w.emergency.noCall` as in the web file; the phone number is selectable text.
- **Refresh with a saved copy (Android).** The saved copy is drawn at once; the server answer replaces it in one step. The pinned Call button never moves, so nothing moves under a finger. If the answer is the same card, nothing is redrawn.
- **Test ids.** Reuse S5-B2's (`ec-blood-group`, `ec-allergies`, `ec-conditions`, `ec-medicines`, `ec-contact-*`, `ec-edit`), plus `ec-title` and `ec-last-updated`.
- **200% text.**
  - Sections stack and the page scrolls. Allergy and medicine lines wrap at whole words.
  - The blood group value may take two lines ("Unknown" at 88 sp in Calm); it is never scaled down.
  - On Android the pinned Call button grows in height with its label and keeps the name whole: "Call" plus the name, wrapping onto two lines if needed.
- **TalkBack reading order** (one swipe each):
  1. name (heading);
  2. "Age 72";
  3. "Last updated 19 Dec 2026";
  4. offline banner text (offline only);
  5. "Blood group" (heading), "O+";
  6. "Allergies" (heading), then each item;
  7. Conditions and Medicines the same way;
  8. contact heading, name, relationship, phone number;
  9. "Edit card, button";
  10. disclaimer (plain text, not a heading);
  11. the pinned "Call Asha, daughter, button" (Android reads the pinned footer after the scroll content).

  The banner is not a live region when the screen opens: it is in the reading order. If the connection drops or returns while the card is open, the banner change is announced once (`accessibilityLiveRegion="polite"`; web `role="status"`).

## D. EC-2 states (Android; the web shows only online, loading, load failure, and offline `w.emergency.offline`)

| State | Keys | Test id |
|---|---|---|
| Offline, copy saved | `emergency.offlineBanner` = "Offline. This card is saved on your phone." (banner, not an error colour). "Last updated" shows the copy's date | `ec-offline-saved` |
| Offline, nothing saved yet ("Not available offline yet" in the plan) | `emergency.notSavedYet` = "This card is not saved on your phone yet." and `emergency.notSavedYetHelp` = "Connect to the internet once and open it, then it will work without internet." Only Back | `ec-not-saved` |
| Saved copy damaged | `emergency.damaged` = "This card could not be opened from your phone. Connect to the internet and try again." with `common.tryAgain`. Never partial data | `ec-damaged`, `ec-damaged-retry` |
| Could not write the copy | `emergency.couldNotSave` = "This card could not be saved on your phone. It will not open without internet." with `common.tryAgain`, under "Last updated" (`type.bodySmall`, icon info with the word). The online card is shown normally | `ec-copy-failed`, `ec-copy-retry` |
| Another person, offline | EC-1 row as in B | `ec-person-<id>-offline` |
| Locked | Lock screen (CM-6) first. EC-1 and EC-2 are FLAG_SECURE screens: add them to `SECURE_SCREENS` | n/a |
| Calm, no card | `emergency.emptyCalm` = "No emergency card yet. Ask {{name}} or switch to Standard to add one." `{{name}}` is the owner's name, or a caregiver's when the card is for someone they manage | `ec-empty` (as S5-B2) |

All new keys go in `packages/i18n/locales/en/emergency.json`. Reuse `family.list.you`, `family.list.age`, `common.tryAgain` and `disclaimer.footer`. Compliance owns the wording of `emergency.offlineBanner`, `emergency.notSavedYet*` and `emergency.couldNotSave`, because they state where health data is kept.

## Open questions (team lead)

**Q1. Calm: does tap 1 open EC-1, or EC-2 for the person shown on Home?**
- `mobile/calm-mode.md` CM-4 lists "the emergency card" among the screens that follow the stored Home person. The EC two-tap rule opens EC-1.
- Options:
  - A) Both looks open EC-1, own person first. The Calm person choice does not apply to the card.
  - B) Calm opens EC-2 for the Home person, with a "Someone else" button to EC-1.
- **Recommendation: A.** In an emergency the person to help is often not the one shown on Home, and A keeps two taps for anyone, the same in both looks. If A, remove "and the emergency card" from CM-4 (mobile-designer).

**Q2. EC-4: a separate page, or the S5-B2 inline text?**
- S5-B2 built the C7 text and the "I have told them" tick inside EC-3. That was approved in the S5-B2 review, item 9.
- The EC-4 spec is a separate page before the first save, with "Skip for now".
- **Recommendation: keep the inline version and do not build an EC-4 page in S5-B3.** "Skip for now" is covered by leaving the contact empty, which needs no tick.
- Compliance amended the C7 text on 21 Dec 2026 (CONSENT.md, commit b150788): "...It is saved on your phone so it works without internet. The saved copy is locked, and the app removes it when you sign out or leave the family."
- If Q2 is answered "inline", that amended body must appear in EC-3 on Android, before the tick, as a new key `emergency.c7Body`. S5-B2 shows only `c7Visible` and `c7Removal`.
- On web, the body is the web variant: the card is not stored in the browser.

Everything else in S5-B3 is signed off for build as specified above.
