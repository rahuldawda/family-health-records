# Layout C: components that change (web and Android)

Owner: mobile-designer. Status: DRAFT for design-manager review. Date: 22 Dec 2026. Owner decision: OD-034.
Values: `docs/design/tokens.md`. Colour and mode setting: `docs/design/appearance.md`.
Read from `main` at 9595cfb. Screens still in flight (S5-A7 to A11, S5-B4 to B9, OD-026) may add rows: the
builder of each checks what has merged. File names are as they are on that commit.

No behaviour, copy or focus order changes unless a row says so. Test IDs and string keys stay.

## 1. Components

| # | Component | Change | Web | Android |
|---|---|---|---|---|
| 1 | Tokens | Four palettes; `color` = Cool; `chartBandFill`; type `label`, `title`, `hero`, Calm `title`, `hero`; `radius.md` 16 | `packages/ui/src/tokens.ts`, `apps/web/src/tokens-css.ts` | `packages/ui`; `kit.tsx` |
| 2 | Theme plumbing | Palette and mode, no flash (appearance.md section 4) | `main.tsx`, `index.html`, `public/appearance-boot.js`, static colour CSS | new `fhr-appearance` module, provider, `app/_layout.tsx`, `kit.tsx` `useColors`, `HomeScreen.tsx`, `emergency/EditEmergencyCard.tsx`, `app.config.ts` plugin |
| 3 | Font | System stack; drop "Noto Sans" | `styles.css` `html` | nothing (default face) |
| 4 | Large title | `type.headline`, left, scrolls | `Heading.tsx`, `.page-title`, `.home-title` | `kit.tsx` `Title` |
| 5 | Grouped list | One rounded block, inner separators, chevron, no underline on rows | `.rows`, `.row`, `.row-link`, `.row-button`, `.person-row`, `.upload-rows`, `.upload-row` | `kit.tsx` `NavRow`, `RadioRow`, `CheckRow`; new `Group` |
| 6 | Cards | Become groups: `radius.md`, no shadow | `.block`, `.leave-card`, `.ec-item`, `.look-card` | new `Group`; `LeaveScreen.tsx`, emergency views, `LookChoiceScreen.tsx` |
| 7 | Settings and More | Outlined buttons become grouped rows; sign out stays a text button. Third line on the "How the app looks" row | `SettingsScreen.tsx`, `MoreScreen.tsx`, `.calm-settings` | `SettingsScreen.tsx`, `MoreScreen.tsx`, `LockSettings.tsx` |
| 8 | Family and people lists | Grouped lists | `FamilyScreen.tsx`, `PeopleAndRolesScreen.tsx`, `OpenInvitesScreen.tsx`, `LeaveRequestsScreen.tsx`, `ActivityScreen.tsx`, `person/PersonSheet.tsx` | same names |
| 9 | Status pill | tokens section 3: three sizes; one pill for Source deleted; "Can't tell" in noRange colours; Unverified and Can't tell icons differ | `RangeStatus.tsx`, `.range-status`, `.range-chip`, `.chip` | `RangeStatus.tsx`, `kit.tsx` `Chip` |
| 10 | Tab indicator | Pill and weight (tokens 6.0) | `AppNav.tsx`, `.appnav-item`, `CalmShell.tsx`, `.calm-tab-link` | `kit.tsx` `TabBar`, `CalmShell.tsx`, `CalmIcons.tsx` colour |
| 11 | Buttons and fields | `radius.lg` instead of the pill; outlined uses 1.5 dp `outline`. Heights unchanged | `.btn*`, `.field`, `.ec-input`, `.ec-select`, `.ec-button` | `kit.tsx` `Button`, `Field`; the Look row in `SettingsScreen.tsx` |
| 12 | Banners, dialogs, sheets, snackbar | Colours, `radius.md`, sheets `radius.xl` top | `.banner`, `.dialog-card`, `.dialog-native`, `.snackbar` | `kit.tsx` `Banner`, `Sheet`, `Snackbar` |
| 13 | Range line | New (tokens 4.3): `rangeLineLayout` in `packages/core` plus one view per app | new `RangeLine.tsx` | new `RangeLine.tsx` (`react-native-svg`, already a dependency) |
| 14 | Value rows | Name, value, pill, range line, range text; change on Home only (tokens 4.3) | Home `SummarySlot.tsx` (empty today), Trends, report values | `home/SummarySlot.tsx` (empty today), Trends, report values |
| 15 | Trend and Values to check | TR-2: `type.hero` value, chart in a group, colours. Values to check keeps `type.value`; VR-2 layout is tokens 6.0b | with S5-B7/B9 and S5-A11 screens | the same |
| 16 | "How the app looks" | Settings form gains a title, group headings, Colours and Mode groups; the row gains line 3 | `LookChoiceScreen.tsx` (Settings form), `/settings/look`, `SettingsScreen.tsx`, `RadioRows.tsx` | `LookChoiceScreen.tsx`, `SettingsScreen.tsx`, `kit.tsx` `RadioRow` |
| 17 | Doctor Mode | Not built (v1.1). When built: Doctor pill size, `type.doctor.*`, colours from the provider; no range line | none now | none now |
| 18 | Upload | Shared parts from C3 (dialog, rows, buttons); nothing else screen-specific. `UploadReview` shows no value pill or range line in v1 | `upload/UploadDialog.tsx`, `UploadPerson.tsx`, `UploadReview.tsx`, `UploadSaved.tsx`, `UploadRefused.tsx`, `UploadNotAllowed.tsx`, `pages/PageImage.tsx` (image itself untouched) | `DocumentUpdateApp.tsx`: shared parts only |
| 19 | Emergency card | Cards become groups; large title; Show and Call buttons keep size | `emergency/EmergencyCardView.tsx`, `WhoseCard.tsx`, `EmergencyFlow.tsx`, `home/EmergencySlot.tsx`, `.ec-*` | the same names |
| 20 | Before a look is chosen, and lock | Large title, buttons and fields from C3; Standard sizes; saved colours apply; nothing else | `SignInScreen`, `Invite*`, `ConsentFlowScreen`, `ChildConsentScreen`, `RecordAgreementScreen`, `disclaimer/`, `AboutYouScreen`, `PublicPages` | the same, plus `GateScreens`, `LockScreen` (CM-6) |
| 21 | Settings sub-screens | Shared parts from C3; lists become groups (C4). Destructive buttons keep `error` | `ConsentSettings`, `ExportScreen`, `ExportPage`, `DeleteAccountScreen`, `DeletionPendingScreen`, `WithdrawConsentDialog`, `TransferOwnershipScreen` | the same, `WithdrawConsentScreen`, `LockSettings` (web has no app lock) |
| 22 | Home parts | Show Doctor and person button take `radius.lg` and `primary`; FAB per tokens 6.0; ValuesToCheck row is a group; disclaimer colours only | `home/ShowDoctorSlot.tsx`, `person/PersonBar.tsx`, `home/ValuesToCheckSlot.tsx`, `DisclaimerFooter.tsx`, `home/AddReportFab.tsx` | the same names |
| 23 | Shared web parts | Radio colours, dialog radius, snackbar, fields: C3 | `RadioRows.tsx`, `ModalDialog.tsx`, `Snackbar.tsx`, `DateFields.tsx`, `InviteLinkField.tsx` | covered by `kit.tsx` |
| 24 | Crash screen | Must draw even if the appearance provider failed: Cool, following the device | `ErrorBoundary.tsx` | `ErrorBoundary.tsx`: read no context |

The Doctor Mode, emergency card and print layouts do not change in structure; they pick up colours and font.
Show Doctor keeps its size and place. QR (`.qr-svg`, `QrCode.tsx`) must stay dark on white in every set:
check it.

## 2. PRs, in this order

**C1, C2, C3, C5, C4, C6.** One at a time, because `tokens.ts`, `styles.css`, `kit.tsx` and `SettingsScreen.tsx`
have one writer each.

| Order | PR | Story | Rows | Writes the shared files |
|---|---|---|---|---|
| 1 | C1 | STORY-103 | 1, 3 | `tokens.ts`, `styles.css` |
| 2 | C2 | STORY-102 | 2, 16 | `kit.tsx` (`useColors`), `SettingsScreen.tsx` (row line 3), `LookChoiceScreen.tsx`, `styles.css` |
| 3 | C3 | STORY-104 | 4, 5, 6, 11, 12, 19, 20, 23 | `kit.tsx`, `styles.css` |
| 4 | C5 | STORY-106 | 9, 10 | `kit.tsx`, `styles.css` |
| 5 | C4 | STORY-105 | 7, 8, 21, 22. Restyles the Settings rows, "How the app looks" included | `SettingsScreen.tsx`, `styles.css` |
| 6 | C6 | STORY-107 | 13, 14, 15; needs the S5 value screens merged | new files |

Rows 17, 18 and 24 need no PR of their own (24 goes with C2). C1 moves layout a little (title weight and size,
`radius.md`, system font), so run `pnpm e2e:web` on it too.

## 3. Tests that may notice

From a search of the tests on 22 Dec 2026; QA confirms before each PR.

| Watch | Why |
|---|---|
| `color.light.*`, `type.*` by name (STORY-090) | Safe while `color` stays Cool and names stay |
| `--color-on-surface-variant`, `--type-*-size`, `--space-5`, `--space-7` (STORY-090 web) | Safe while names stay |
| 56, 64, 72 heights; 18, 20, 22 sp; `.btn` and `.field` `min-height: 56px` (STORY-072, 073, 100, 101) | Sizes are unchanged; keep them |
| Disabled or offline `opacity: 0.7` | Changes: opacity 1 with the disabled colours (tokens 2.2); no test on this branch was found to pin 0.7 (searched by the story owner) |
| Settings row order (STORY-068 web) | No row is added |
| "How the app looks" (STORY-072 web, mobile, e2e web, Maestro) | Name, row and Save stay; the new groups are only in the Settings form, so no amendment is expected (read, not run) |
| Contrast of status and series (`packages/ui` STORY-074) | The new values satisfy the thresholds by the checker; run `pnpm test` |
| Layout boxes in `pnpm e2e:web` | NOT checked: grouped lists and padding move things |

## 4. Each PR's design check

Screenshots in all four sets, Standard and Calm, at 360 wide and at 200% text; `pnpm e2e:web` with axe.
