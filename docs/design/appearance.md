# Appearance: colours and light or dark (web and Android)

Owner: mobile-designer. Status: DRAFT for design-manager review. Date: 22 Dec 2026. Owner decision: OD-035.
Tokens: `docs/design/tokens.md` section 2. Story: STORY-102.

Purpose: one place for how the app looks: colours, light or dark, and Calm or Standard. It has one name,
**Appearance**; the Settings row "How the app looks" is dropped (team lead, 22 Dec 2026). Colours and Mode apply
when chosen; Calm or Standard keeps its Save button (STORY-072).

## 1. What is stored

| Setting | Values | Default |
|---|---|---|
| palette | `cool`, `warm` | `cool` |
| mode | `system`, `light`, `dark` | `system` |

- Saved **on the device only**. Never sent to the server, never in logs, analytics, errors or the data export.
- Holds no health data and no account id. One choice per device or browser, not per person: on a shared phone
  everyone sees the same colours. This differs from Calm or Standard, which is saved on the account.
- **Kept across** sign-out, sign-in as someone else, removal from the family and account deletion. Any code
  that wipes local data must leave it. It is lost when the app is uninstalled or its data (or the browser's
  site data) is cleared.
- A stored value the app cannot read resets **only that setting**: an unknown or missing palette reads as `cool`
  and keeps the mode; an unknown or missing mode reads as `system` and keeps the palette. Only if the whole
  stored text cannot be parsed are both unreadable. It never causes an error screen.

## 2. Screen CM-7 "Appearance" (level 3 in Calm; from CM-5 Settings, and More in Standard)

Entry: **one** row in Settings, where "How the app looks" was, with the same icon (`look`), test id
`settings-look` and web route `/settings/look`. Words: "Appearance"; second line the look ("Calm" or
"Standard", `settings-look-current`); third line the colours and mode, "Cool, same as device". Row name for
TalkBack and screen readers: "Appearance, Calm, Cool, same as device". Every role has it.

Regions, top to bottom:
1. Back row ("Back").
2. Large title "Appearance".
3. Group heading "Colours": radio rows "Cool" then "Warm". Each: radio mark, the word, the word "Selected" on the
   chosen row (visible only; left out of the accessible name, so it is not read twice), and a preview.
4. Group heading "Mode": radio rows "Same as device", "Light", "Dark".
5. Note in `type.bodySmall`: "Saved on this device only. Signing out keeps it."
6. Group heading "Size and layout": the two look cards of CM-1 (`mobile/calm-mode.md`), "Calm (simple, large)"
   and "Standard", then their "Save" button. This choice is saved on the account, not the device, and needs a
   connection; its states and behaviour are CM-1's, unchanged. Choosing colours does not clear an unsaved
   choice here.

The setup step CM-1 ("How would you like the app to look?") is unchanged and has no colour choices.

**Preview**: a drawn sample, about 96 x 56 (Calm 112 x 64): a `surface` box, a `surfaceContainer` card in it,
a range line and a `primary` pill. It is drawn from the tokens of **that row's palette** in the mode now in
effect, so it changes when Mode changes. It holds no text and no real data, is not an image file, and is
hidden from screen readers: the word carries the choice.

A colour or mode choice applies at once to the whole app, with no confirm step and no snackbar; choosing the other row is
the undo. Focus stays on the chosen row. No crossfade.

| Key | English |
|---|---|
| appearance.title | Appearance (also the value of the existing `calm.look.row`) |
| appearance.row.value | {{palette}}, {{mode}} (third line of the row) |
| appearance.colours.heading | Colours |
| appearance.colours.cool | Cool |
| appearance.colours.warm | Warm |
| appearance.mode.heading | Mode |
| appearance.mode.system | Same as device |
| appearance.mode.systemInline | same as device |
| appearance.mode.light / .dark | Light / Dark |
| appearance.look.heading | Size and layout |
| appearance.selected | Selected |
| appearance.note | Saved on this device only. Signing out keeps it. |
| appearance.saveFailed | We could not save this choice. It will change back when you close the app. |

Web string that differs: `appearance.note.web` "Saved in this browser only. Signing out keeps it." The mode label is
"Same as device" on both web and Android (team lead, 22 Dec 2026): it is also right on a tablet or a computer.

### States

| State | Behaviour |
|---|---|
| Empty, loading | None: the value is read before the first screen and always has a default |
| Error (cannot save, e.g. browser storage blocked) | The choice applies for this session; `appearance.saveFailed` shows under the group, announced politely |
| Offline | Works fully |
| Locked | The lock screen uses the saved appearance; the setting is behind the lock |
| No permission | None: all roles |
| Signed out | Sign-in, invite and consent screens use the saved appearance; the setting itself is in Settings only |

### Accessibility and Calm Mode

- Android: each list is `accessibilityRole="radiogroup"` with its heading as label; rows are `radio` with
  `accessibilityState.checked`. Web: `fieldset` and `legend` with native radio inputs; arrow keys move within
  a group, Tab moves between groups.
- Focus order: Back, title, Cool, Warm, Same as device, Light, Dark, note, Calm, Standard, Save.
- Radio, preview frame and focus-ring colours: tokens 6.0. The preview has a 1 dp `outline` frame.
- The whole row is the target: at least 56, Calm 72. Text wraps at 200%; the preview moves under the words.
- Calm: Calm type and row sizes; the same groups and words. Nothing is removed.

## 3. Where colours apply

- Every screen, including Doctor Mode, the lock screen, dialogs and public web pages.
- Status colours do not change with the palette.
- Not affected: print and PDF (black on white), document page images, QR codes (dark on white).

## 4. No flash of the wrong theme

The first pixel drawn by our code must already use the saved choice.

### Web

1. `apps/web/public/appearance-boot.js`: a small classic script (not a module, not inline) linked in `<head>`
   of `index.html` before any stylesheet. The CSP already allows `script-src 'self'`; it is not weakened.
   It reads `localStorage['fhr.appearance']` (`{"palette":"warm","mode":"dark"}`) inside `try`, and sets
   `data-palette` on `<html>`, sets `data-mode` only for `light` or `dark`, and updates the
   `color-scheme` meta. No network, no other keys.
2. Colours for all four sets come from a **static stylesheet** generated from `@fhr/ui` at build time, with
   exactly these rules in this order. `data-palette` is `warm` or absent/`cool`; `data-mode` is `light`, `dark`
   or absent (system). Each rule sets every colour property and `color-scheme`.

   | # | Selector | Inside `@media (prefers-color-scheme: dark)` | Set |
   |---|---|---|---|
   | 1 | `:root` | no | Cool light |
   | 2 | `:root` | yes | Cool dark |
   | 3 | `:root[data-palette="warm"]` | no | Warm light |
   | 4 | `:root[data-palette="warm"]` | yes | Warm dark |
   | 5 | `:root[data-mode="light"]:not([data-palette="warm"])` | no | Cool light |
   | 6 | `:root[data-mode="dark"]:not([data-palette="warm"])` | no | Cool dark |
   | 7 | `:root[data-palette="warm"][data-mode="light"]` | no | Warm light |
   | 8 | `:root[data-palette="warm"][data-mode="dark"]` | no | Warm dark |

   Rules 5 to 8 are more specific than 1 and 2 and at least as specific as 3 and 4 while coming later, so a
   forced mode always wins. **Calm is not part of colour**: `data-ui-mode="calm"` (and `.range-status--calm` and
   the other Calm classes) set sizes only and never a colour property, so there is no palette x Calm rule.
   Today `main.tsx` sets the colours from a deferred module, which is too late. `applyTokens` keeps type and space.
3. In the built page the stylesheet must be a `<link>` in `<head>` (render-blocking). The dev server injects
   CSS by script, so judge flashing on a build.
4. A change in Settings updates the attributes and the key; other open tabs follow through the `storage` event.
5. Sign-out and deletion code must not remove `fhr.appearance`.

Check: on the built app with the module request blocked, all 12 combinations (2 palettes x 3 modes x system
light or dark) show the expected `surface` and `color-scheme`. Tests that list every `localStorage` key may
need to know this one (not checked).

### Android

1. A local Expo module `apps/mobile/modules/fhr-appearance` (like the existing `fhr-*` modules) keeps the two
   values in its own `SharedPreferences` file and offers **synchronous** `get()` and `set()`. No new
   dependency. Not `expo-secure-store`: native start-up code has to read the values before JavaScript runs.
   The file is excluded from backup like the rest of the app and is not touched by any wipe.
2. JavaScript: one provider reads `get()` for its initial state, so the first React render is right.
   `useColors()` returns `palettes[palette][resolvedMode]`; without a provider it returns Cool and follows the
   phone, so existing tests and test doubles keep working. Replace the direct `color[useColorScheme()...]`
   reads in `app/_layout.tsx`, `HomeScreen.tsx` and `emergency/EditEmergencyCard.tsx`.
3. Mode, Android 12 (API 31) and newer: `UiModeManager.setApplicationNightMode` with `MODE_NIGHT_NO` or
   `MODE_NIGHT_YES`; the system persists it for the app [A1]. For "Same as device" pass `MODE_NIGHT_AUTO`:
   UNVERIFIED that this follows the phone (the documentation describes AUTO as location based). **C2 merge gate:**
   check it on a device. If it does not follow the phone, do not use this API at all: use step 4 on every
   version and accept the same first-frame limit as older phones.
4. Mode, older Android: apply React Native `Appearance.setColorScheme('light' | 'dark' | 'auto')` at start,
   before the first render (it maps to `AppCompatDelegate.setDefaultNightMode`, which does not persist; read
   in the installed React Native 0.88.2 source).
5. Start-up window: a config plugin adds colour resources for both palettes (`values` and `values-night`). The
   theme's window background is the neutral `surface` (Cool), so the system's starting window is as quiet as
   possible; `MainActivity.onCreate` then reads the preference and sets the window background to the chosen
   palette's `surface`. On API 31+ also call `getSplashScreen().setSplashScreenTheme(...)`, which the system
   persists [A2].
6. Status and navigation bar icons follow the **resolved app mode**, not the phone (`_layout.tsx` uses
   `StatusBar style="auto"` today).
7. A mode change must not recreate the activity: check on an emulator that an unsaved form keeps its text and,
   with TalkBack on, that focus stays on "Dark" after choosing it.

Accepted known limit (team lead, 22 Dec 2026): on Android 11 and older the system draws its starting window
before any app code, in the phone's own light or dark, so a person who chose the opposite mode may see one frame
of the phone's mode at a cold start. Check on the oldest family phone.

Sources, accessed 22 Dec 2026: [A1] https://developer.android.com/reference/android/app/UiModeManager
(`setApplicationNightMode`, API 31, "Sets and persist the night mode for this application").
[A2] https://developer.android.com/reference/android/window/SplashScreen (`setSplashScreenTheme`, API 31,
"overrides and persists").
