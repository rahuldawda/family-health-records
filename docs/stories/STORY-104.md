# STORY-104: Large titles, grouped lists and calmer cards, buttons and dialogs

- **Role:** a parent with low tech confidence who needs to see at once what screen they are on and what can be tapped; a screen-reader user; a caregiver moving quickly through settings for a parent.
- **Goal:** every screen starts with one large, plain title, and things that belong together sit in one rounded group with clear rows, so the app looks calm and orderly and each row is one easy target.
- **Reason:** OD-034 (22 Dec 2026): direction C "grouped lists, large titles" is final. Spec: `docs/design/tokens.md` 6.0 and 10; `docs/design/c-layout-components.md` rows 4, 5, 6, 11 and 12.
- **Linked:** OD-034, REQ-028 (targets, labels, 200% text), REQ-027 (Calm sizes), REQ-019 (emergency card views become groups); STORY-103 (colours), STORY-105 (screens that adopt these parts)
- **Slice:** not placed yet; the team lead places it. PR C3 in `docs/design/c-layout-components.md` section 2. Needs STORY-103 (C1). One writer per shared file: runs after C1 and before C5. **Release:** v1.
- **Size:** one PR (C3): the shared parts in `apps/mobile/src/kit.tsx` and `apps/web/src/styles.css` and `Heading.tsx`, plus the card-to-group change in the files listed in row 6.

No behaviour, copy, focus order, test id or string key changes in this story (c-layout-components.md, opening rule).

## Acceptance criteria
1. **Large title. Given** any screen that has a title (web `Heading`, `.page-title`, `.home-title`; Android kit `Title`), **then** it uses `type.headline` (Calm `type.calm.headline`), is left aligned, is the first thing in the scrolling content under the back row or person button, scrolls with the content (no collapsing bar), and is the screen's heading for assistive technology (web: the page's single `h1`; Android: `accessibilityRole="header"`). **Given** 200% text on a 360-wide screen, **then** the title wraps and is never truncated or ellipsised, and its size is never more than 16% of the window width, so a word is not split (tokens.md 5.2). *(UI-web: `apps/web/test/STORY-104.large-title.test.tsx`; UI-mobile: `apps/mobile/test/STORY-104.large-title.test.tsx`)*
2. **Grouped list. Given** a list built with the grouped-list parts (web `.rows` and its row classes; Android `Group` with `NavRow`, `RadioRow`, `CheckRow`), **then** its rows sit in one `surfaceContainer` block with `radius.md`, inset `space.4` from the screen edges; rows are separated by a 1 dp `outlineVariant` line, with none after the last row; and an optional group heading above uses `type.bodySmall` in `onSurfaceVariant`. *(UI-web: `apps/web/test/STORY-104.grouped-list.test.tsx`; UI-mobile: `apps/mobile/test/STORY-104.grouped-list.test.tsx`)*
3. **One row, one target. Given** a row in a grouped list, **then** the whole row is a single target at least 56 tall (Calm 72), with no underline on its text; a row that opens something ends in a chevron that is hidden from screen readers; and the row's accessible name and role are the same as before this story. *(UI-web and UI-mobile: grouped-list files above)*
4. **Cards become groups. Given** the views in c-layout-components.md row 6 (web `.block`, `.leave-card`, `.ec-item`, `.look-card`; Android `LeaveScreen.tsx`, the emergency card views, `LookChoiceScreen.tsx`), **then** each is a group of one or more rows with `radius.md` and no shadow (web computed `box-shadow: none`; Android elevation 0). *(UI-web and UI-mobile: grouped-list files above)*
5. **Buttons and fields. Given** filled, outlined and text buttons and the text fields (web `.btn*`, `.field`, `.ec-input`, `.ec-select`, `.ec-button`; Android kit `Button`, `Field`, the Look row in `SettingsScreen.tsx`), **then** they use `radius.lg` instead of the pill; outlined buttons have a 1.5 dp `outline` border (the VR-2 "No, change it" button keeps its 2 dp `primary` border); and heights are unchanged (56, Calm 72). *(UI-web: `apps/web/test/STORY-104.controls.test.tsx`; UI-mobile: `apps/mobile/test/STORY-104.controls.test.tsx`)*
6. **Banners, dialogs, sheets, snackbar. Given** these (web `.banner`, `.dialog-card`, `.dialog-native`, `.snackbar`; Android kit `Banner`, `Sheet`, `Snackbar`), **then** they take their colours from the set in effect, use `radius.md`, and sheets use `radius.xl` on the top corners only. *(UI-web and UI-mobile: controls files above)*
7. **Focus is visible. Given** keyboard focus on any part above, in each of the four sets, **then** a focus ring of at least 2 px in `focus.color` is visible and not clipped by the group's rounded corners. *(e2e: `e2e/web/STORY-104-layout-parts.spec.ts`)*
8. **Nothing else moves. Given** this PR, **then** every existing UI-web, UI-mobile, e2e web and Maestro test passes unchanged; where a test checks layout boxes that the grouped lists move, QA amends it before the PR and the amendment is named in the PR (c-layout-components.md section 3). Settings row order is unchanged (the STORY-068 web test passes). *(all existing UI and e2e suites)*
9. **Readable at 200% and in every set. Given** Settings, Family and the emergency card at 200% text on a 360-wide screen, in each of the four sets, Standard and Calm, **then** no text is truncated, no horizontal scroll appears, and axe reports no violations. *(e2e: `e2e/web/STORY-104-layout-parts.spec.ts`)*

## Edge cases
- Empty: a group with no rows is not drawn; the screen's empty-state text shows instead, as today.
- Error: error banners keep their icon and words; only shape and colour change (AC6).
- Offline: a control or row that is off because there is no connection looks like any other disabled one, on every screen: opacity 1 (no fade) with the disabled colours, and its reason line stays (tokens.md 2.2; team lead, 23 Dec 2026). *(UI-web and UI-mobile: grouped-list files above, one offline row and one offline button)*
- Permissions: which rows a role sees is not changed by this story; STORY-105 checks it per screen and role.
- Older user: rows are bigger targets than the old underlined links (AC3); Calm sizes stay (72).
- Doctor: Doctor Mode, the emergency card layout and print keep their structure (c-layout-components.md section 1); they pick up colours and font only.

## Out of scope
- Applying the parts screen by screen (STORY-105), status pills and the tab bar (STORY-106), range lines and value rows (STORY-107).
- A collapsing large-title bar (not in v1, tokens.md 6.0).
- Any change of copy, test id, string key or focus order.
