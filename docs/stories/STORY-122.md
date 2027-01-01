# STORY-122: Each page says a thing once

- **Role:** everyone who opens the app; most of all an older parent, for whom every extra line is one more thing to read before the button.
- **Goal:** no page repeats itself, explains what the person already knows, or shows a sentence with a hole in it.
- **Reason:** the owner, 1 Jan 2027: the pages repeat themselves and "can be made much simpler". The design manager then read every page for this (the text sweep, rows 2 to 29).
- **Linked:** `docs/design/web/` and `docs/design/mobile/` (the quoted words), `docs/design/contracts/S5-A8.md`, `S5-A11.md`, `S5-A12.md`, `S5-B9.md`; REQ-004 and OD-013 (sizes, removed pages); STORY-006, 007, 008, 013, 014, 051, 057, 062, 068, 085, 087, 093, 108.
- **Release:** v1, web and Android. **Size:** one PR.

## Acceptance criteria
Tests: `apps/web/test/STORY-122.simpler-words.test.tsx` and `apps/mobile/test/STORY-122.simpler-words.test.tsx`. Words pinned by the tests of older stories are changed there (`docs/testing/s5-protected-amendments/amend-s122-simpler-words.mjs`).
1. **Home. Given** a signed-in person, **then** the title is "Home" and no sentence says what the app is. The browser tab says "Home - Family Health Records". *(UI-web; browser and Android: the STORY-093 and STORY-085 tests)*
2. **Approve a child. Given** the adult who added the child is no longer in the family, **then** there is no "Added by" line, and declining does not say who will not be told. *(UI-web, UI-mobile)*
3. **Emergency card, Android. Given** no connection and no card saved on the phone, **then** the title is "Emergency card", never empty. *(UI-mobile: `STORY-122.emergency-title.test.tsx`)*
4. **Report page. Given** a report with a date, **then** the type, the date and the person are each said once, and "Added by <name> on <date>" ends the facts. **Given** no date, **then** "Date of report: not found" stays. Removed pages stay (OD-013). *(UI-web, UI-mobile)*
5. **Check before saving. Then** the kept and removed pages are one line ("3 pages kept, 2 blank pages removed."), each number with its own singular; a size is said only when the file got smaller; a photo says only that the app cannot read it yet; the type has "Suggested" and "Change", with no line that repeats them; on Android the two "Change" buttons are spoken as "Change person" and "Change type", as on the web. *(UI-web, UI-mobile; the type: the STORY-011 upload suggestions tests)*
6. **Saved. Then** the title says whose reports ("Saved" when the name is not known). **Given** a report with a date whose values all wait, **then** one sentence gives the number and what to do. Mixed cases and reports without a date keep their sentences. The button says "Check it" for one value and "Check them" for more, here, on the Home card and in the two waiting panels (Home, Trends). *(UI-web, UI-mobile; the lines: the STORY-108 value lines tests)*
7. **Values to check. Then** the card's heading is the count; the page's title is the count too ("91 values to check") and no other line repeats it: each report's row says how many are checked. Loading, error, offline and all done keep the title "Values to check", and so does the browser tab; "left in all" is said only when more than one report waits; the next report with one value says "1 value". *(UI-web, UI-mobile; the card: the STORY-013 browser test)*
8. **Export. Given** it failed, **then** "We could not finish" and "Try again" are each said once. **Given** some reports are missing, **then** the first line says so and nothing says "Saved." alone. *(the STORY-087 export screen tests, web and Android)*
9. **Invites. Then** the sign-in box says once what to do with a link and once whom to ask; "This app is invite-only" does not say it again. *(UI-web, UI-mobile)*
10. **Family. Then** "Leave requests" has a number only from 1; a person's relationship and age are one line; the owner who wants to leave reads one sentence. *(UI-web, UI-mobile)*
11. **Invite ready, web. Given** the link was copied, **then** the button says "Copied" and the second "Copied" is for screen readers only. *(UI-web)*
12. **Nothing legal moved. Then** the consent texts, the privacy texts and the disclaimer are the same, with the same version ids. *(the consent version tests)*
13. **The right person, always. Given** the reader changes the person while answers are still on their way, **then** a late answer never draws the earlier person's values under the new name, a late "could not be saved" never takes back a newer choice, and a report opened from one person's chart does not stay open over another's. **Given** an address is opened before the choice was saved, **then** the page shows the earlier person under their own name. *(core: `STORY-122.STORY-058.late-answers.test.ts`; UI-web, UI-mobile: `STORY-122.STORY-058.person-changes.test.tsx`; browser: `STORY-122-late-answers.spec.ts`)*

## Edge cases
- Empty: 0 leave requests, 0 removed pages, no relationship, no name: what would be empty or "0" is left out.
- Error: the "Values to check" card that could not be read keeps its name as heading, because there is no count.
- Long names: the title "Saved to <name>'s reports" wraps. The browser tab stays "Saved", so the name does not stand in the browser's history.
- Calm: the same words.

## Out of scope
The invite page and the sidebar (STORY-121). The sweep's rows 22 and 27 and the label "Emergency contact (not a user of this app)", which compliance reads first. Every consent, privacy and owner-approved text (rows 30 to 41).
