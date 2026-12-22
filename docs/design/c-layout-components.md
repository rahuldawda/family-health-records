# Layout C: components that change (web and Android)

Owner: mobile-designer. Status: DRAFT for design-manager review. Date: 22 Dec 2026. Owner decision: OD-034.
Values: `docs/design/tokens.md`. Appearance setting: `docs/design/appearance.md`.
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
| 7 | Settings and More | Outlined buttons become grouped rows; sign out stays a text button. Adds the Appearance row | `SettingsScreen.tsx`, `MoreScreen.tsx`, `.calm-settings` | `SettingsScreen.tsx`, `MoreScreen.tsx`, `LockSettings.tsx` |
| 8 | Family and people lists | Grouped lists | `FamilyScreen.tsx`, `PeopleAndRolesScreen.tsx`, `OpenInvitesScreen.tsx`, `LeaveRequestsScreen.tsx`, `ActivityScreen.tsx`, `person/PersonSheet.tsx` | same names |
| 9 | Status pill | tokens section 3 | `RangeStatus.tsx`, `.range-status`, `.range-chip`, `.chip` | `RangeStatus.tsx`, `kit.tsx` `Chip` |
| 10 | Tab indicator | Pill and weight (tokens 6.0) | `AppNav.tsx`, `.appnav-item`, `CalmShell.tsx`, `.calm-tab-link` | `kit.tsx` `TabBar`, `CalmShell.tsx`, `CalmIcons.tsx` colour |
| 11 | Buttons and fields | `radius.lg` instead of the pill; outlined uses 1.5 dp `outline`. Heights unchanged | `.btn*`, `.field`, `.ec-input`, `.ec-select`, `.ec-button` | `kit.tsx` `Button`, `Field`; the Look row in `SettingsScreen.tsx` |
| 12 | Banners, dialogs, sheets, snackbar | Colours, `radius.md`, sheets `radius.xl` top | `.banner`, `.dialog-card`, `.dialog-native`, `.snackbar` | `kit.tsx` `Banner`, `Sheet`, `Snackbar` |
| 13 | Range line | New (tokens 4.3): `rangeLineLayout` in `packages/core` plus one view per app | new `RangeLine.tsx` | new `RangeLine.tsx` (`react-native-svg`, already a dependency) |
| 14 | Value rows | Name, value, pill, range line, range text, change | Home `SummarySlot.tsx` (empty today), Trends, report values | `home/SummarySlot.tsx` (empty today), Trends, report values |
| 15 | Trend and Values to check | `type.hero` value, chart in a group, colours; VR-2 layout | with S5-B7/B9 and S5-A11 screens | the same |
| 16 | Appearance screen | New, CM-7 | new screen and route | new screen |

The Doctor Mode, emergency card and print layouts do not change in structure; they pick up colours and font.
Show Doctor keeps its size and place. QR (`.qr-svg`, `QrCode.tsx`) must stay dark on white in every set:
check it.

## 2. Suggested PRs (in order; the team lead decides)

| PR | Rows | Needs | Note |
|---|---|---|---|
| C1 | 1, 3 | | Colours and type change everywhere at once; no layout change |
| C2 | 2, 16, and the row in 7 | C1 | The Appearance setting; includes native code |
| C3 | 4, 5, 6, 11, 12 | C1 | Shared parts in `kit.tsx` and `styles.css` |
| C4 | 7, 8 | C3 | Screen by screen |
| C5 | 9, 10 | C1 | |
| C6 | 13, 14, 15 | C3, C5, and the S5 screens merged | |

One writer per shared file (`tokens.ts`, `styles.css`, `kit.tsx`): run C1, C3, C5 one after another.

## 3. Tests that may notice

From a search of the tests on 22 Dec 2026; QA confirms before each PR.

| Watch | Why |
|---|---|
| `color.light.*`, `type.*` by name (STORY-090) | Safe while `color` stays Cool and names stay |
| `--color-on-surface-variant`, `--type-*-size`, `--space-5`, `--space-7` (STORY-090 web) | Safe while names stay |
| 56, 64, 72 heights; 18, 20, 22 sp; `.btn` and `.field` `min-height: 56px` (STORY-072, 073, 100, 101) | Sizes are unchanged; keep them |
| Disabled or offline `opacity: 0.7` | Unchanged |
| Settings row order (STORY-068 web) | Filters to the ids it knows, so a new `settings-appearance` row should not break it; run it |
| Contrast of status and series (`packages/ui` STORY-074) | The new values satisfy the thresholds by the checker; run `pnpm test` |
| Layout boxes in `pnpm e2e:web` | NOT checked: grouped lists and padding move things |

## 4. Each PR's design check

Screenshots in all four sets, Standard and Calm, at 360 wide and at 200% text; `pnpm e2e:web` with axe.
