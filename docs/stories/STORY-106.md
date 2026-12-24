# STORY-106: Status pills and a clearer selected tab

- **Role:** a parent with colour-vision deficiency reading "High" on a result; a doctor glancing at the summary for 30 seconds; a parent in Calm Mode who needs to know which of the three tabs is open.
- **Goal:** each value's status sits in a small rounded pill with its icon and word, and the selected tab is marked by shape and weight as well as colour, in every colour set.
- **Reason:** OD-034 (22 Dec 2026): direction C "status pills". REQ-028 "high/low/in range by icon, colour and words". Spec: `docs/design/tokens.md` section 3 ("Status pill") and 6.0 ("Tab indicator"); `docs/design/c-layout-components.md` rows 9 and 10.
- **Linked:** OD-034, REQ-028, REQ-015, REQ-016, REQ-032 ("Source deleted"), REQ-027 (Calm tabs); STORY-074 (the `RangeStatus` component this restyles), STORY-084 (source deleted), `docs/design/contracts/SIGNED-VALUES.md` ("Can't tell if High or Low"), STORY-073 (Calm shell), STORY-103 (colours)
- **Slice:** not placed yet; the team lead places it. PR C5 in `docs/design/c-layout-components.md` section 2. Needs STORY-103 (C1) and the signed results (SIGNED-VALUES.md, which bring the seventh label); runs after C3 (one writer per shared file). **Release:** v1.
- **Size:** one PR (C5): `RangeStatus` and the chips on both apps, the tab bar and the Calm tabs or side rail.

## Acceptance criteria
1. **Pill for every status. Given** each of the seven labels (High, Low, In range, Unverified, Source deleted, No range on report, Can't tell if High or Low), **then** `RangeStatus` draws a pill with `radius.full`, the status `container` fill, the status icon (tokens.md section 3) at 18 dp (Calm 24) in the status `fg`, and the word from `status.<name>` in the status `onContainer`, `type.bodySmall` weight 700. The icon is hidden from screen readers and the word is read. "Can't tell if High or Low" (`status.unclear`) takes the No range colours and the same pill sizes. Its icon is `help_outline`, a ring with the mark inside; the Unverified icon is `help`, a filled disc with the mark cut out; the two are drawn differently on both apps. **Given** a source-deleted value that shows a range state (High, Low, In range, No range on report, Can't tell), **then** there is one pill in that state's colours with both words ("High, Source deleted") and no second Source deleted pill; the test id for "Source deleted" sits on those words. **Given** no range state is shown, **then** "Source deleted" is a pill of its own in the `status.sourceDeleted` colours. *(unit: `packages/ui/test/STORY-106.status-pill.test.tsx`; UI-web: `apps/web/test/STORY-106.status-pill.test.tsx`; UI-mobile: `apps/mobile/test/STORY-106.status-pill.test.tsx`)*
2. **Never colour alone. Given** the pills rendered in greyscale, **then** the seven labels are still told apart by icon and word, Unverified and Can't tell included, (STORY-074 AC1 to AC3 pass unchanged, including the screen reader label). *(unit: existing `packages/ui/test/STORY-074.range-status.test.ts` and the new pill file)*
3. **Same in Cool and Warm. Given** a status and a mode, **then** the pill's colours are identical in Cool and Warm. *(unit: `packages/ui/test/STORY-106.status-pill.test.tsx`, rendered with each palette)*
4. **Wraps, never truncates. Given** 200% text on a 360-wide screen, **then** a pill's word wraps and is never truncated or ellipsised, and a pill that does not fit at the end of its row moves onto its own line. *(UI-web and UI-mobile: pill files above)*
5. **Not a control. Given** a pill, **then** it is not focusable and not touchable on its own; it is part of its row's label. *(UI-web and UI-mobile: pill files above)*
6. **Chips. Given** the other chips (web `.range-chip`, `.chip`; Android kit `Chip`), **then** they take the pill shape and the set's colours, and keep their words, test ids and targets. *(UI-web and UI-mobile: pill files above)*
7. **Selected tab. Given** the tab bar (web `AppNav.tsx`; Android kit `TabBar`) and the Calm tabs (`CalmShell.tsx`, the web Calm tab links), **then** the selected tab has a `primaryContainer` pill with `radius.full` behind its icon (in the Calm side rail, behind the whole item), its icon in `onPrimaryContainer` and its label in `primary` at weight 700; unselected tabs are `onSurfaceVariant` at weight 400. The selection is exposed to assistive technology (web `aria-current="page"`; Android `accessibilityState.selected`). *(UI-web: `apps/web/test/STORY-106.tab-indicator.test.tsx`; UI-mobile: `apps/mobile/test/STORY-106.tab-indicator.test.tsx`)*
8. **Tab selection without colour. Given** the tab bar rendered in greyscale, **then** the selected tab differs from the others by the pill shape and the label weight. *(UI-web and UI-mobile: tab files above)*
9. **Every set. Given** a screen with all seven labels (seeded, fictional values; Source deleted both inside a range pill and as its own pill) and the tab bar, in each of the four sets, Standard and Calm, **then** axe reports no violations (web). *(e2e: `e2e/web/STORY-106-pills-tabs.spec.ts`)*

## Edge cases
- Empty: a value with no status shows no pill; "No range on report" is a status and has its pill.
- Error: none new.
- Source deleted in v1: nobody can delete a report in the app (OD-039), so it comes about only when the operator removes a report on request (STORY-112 AC7). Tests make it with seeded data.
- Offline: no change.
- Permissions: pills and tabs look the same for every role.
- Older user: the Calm icon size is 24 in pills and the Calm tab marker is larger (AC1, AC7).
- Doctor: the pill uses the same colour for a status on every family phone (AC3). A value that is both auto-accepted and source-deleted follows STORY-084 AC5.

## Out of scope
- New statuses or words; "Can't tell if High or Low" and its rule come with SIGNED-VALUES.md, this story only draws the pill.
- Range lines and value-row layout (STORY-107).
- Doctor Mode sizes (v1.1).
