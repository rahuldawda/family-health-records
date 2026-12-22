# Appearance: colours and light or dark (web and Android)

Owner: mobile-designer. Status: DRAFT for design-manager review. Date: 22 Dec 2026. Owner decision: OD-030.
Tokens: `docs/design/tokens.md` section 2. No story or requirement ID exists yet (requirements-analyst).

Purpose: each person sets how the app is coloured on their own phone or browser. The one main action is
choosing an option; there is no Save button.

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
- Anything unreadable or unknown is treated as the default; it never causes an error screen.

## 2. Screen CM-7 "Appearance" (level 3 in Calm; from CM-5 Settings, and More in Standard)

Entry: a row in Settings, directly after "How the app looks": icon `palette` and "Appearance", second line the
current choice, for example "Cool, same as phone". Row name for TalkBack and screen readers: "Appearance,
Cool, same as phone". Every role has it. (Icon name UNVERIFIED, as for all Material Symbols names.)

Regions, top to bottom:
1. Back row ("Back").
2. Large title "Appearance".
3. Group heading "Colours". A grouped list with two radio rows, "Cool" then "Warm". Each row: radio mark, the
   word, the word "Selected" on the chosen row, and a preview.
4. Group heading "Mode". A grouped list with three radio rows: "Same as phone", "Light", "Dark".
5. Note in `type.bodySmall`: "Saved on this phone only. Signing out keeps it."

**Preview**: a drawn sample, about 96 x 56 (Calm 112 x 64): a `surface` box, a `surfaceContainer` card in it,
a range line and a `primary` pill. It is drawn from the tokens of **that row's palette** in the mode now in
effect, so it changes when Mode changes. It holds no text and no real data, is not an image file, and is
hidden from screen readers: the word carries the choice.

A choice applies at once to the whole app, with no confirm step and no snackbar; choosing the other row is
the undo. Focus stays on the chosen row. No crossfade.

| Key | English |
|---|---|
| appearance.title | Appearance |
| appearance.row.value | {{palette}}, {{mode}} |
| appearance.colours.heading | Colours |
| appearance.colours.cool | Cool |
| appearance.colours.warm | Warm |
| appearance.mode.heading | Mode |
| appearance.mode.system | Same as phone |
| appearance.mode.systemInline | same as phone |
| appearance.mode.light / .dark | Light / Dark |
| appearance.selected | Selected |
| appearance.note | Saved on this phone only. Signing out keeps it. |
| appearance.saveFailed | We could not save this choice. It will change back when you close the app. |

Web strings that differ: `appearance.mode.systemWeb` "Same as device", `appearance.mode.systemWebInline`
"same as device", `appearance.note.web` "Saved in this browser only. Signing out keeps it." The task asked for
"Same as phone"; on a computer that would be untrue, so the web wording is a proposal for the design-manager.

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
- Focus order: Back, title, Cool, Warm, Same as phone, Light, Dark, note.
- The whole row is the target: at least 56, Calm 72. Text wraps at 200%; the preview moves under the words.
- Calm: Calm type and row sizes; the same two groups and words. Nothing is removed.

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
2. Colours for all four sets come from a **static stylesheet** generated from `@fhr/ui` at build time:
   `:root` (Cool light), `@media (prefers-color-scheme: dark) :root` (Cool dark), then
   `[data-palette="warm"]` and `[data-mode]` overrides, each setting `color-scheme`. Today `main.tsx` sets the
   colours from a deferred module, which is too late. `applyTokens` keeps setting type and space.
3. In the built page the stylesheet must be a `<link>` in `<head>` (render-blocking). The dev server injects
   CSS by script, so judge flashing on a build.
4. A change in Settings updates the attributes and the key; other open tabs follow through the `storage` event.
5. Sign-out and deletion code must not remove `fhr.appearance`.

Check: built app, Warm and Dark saved, OS set to light; Playwright reads the background before the app module
runs (block the module request) and finds Warm dark `surface`. Tests that list every `localStorage` key may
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
   `MODE_NIGHT_YES`; the system persists it for the app [A1]. For "Same as phone" pass `MODE_NIGHT_AUTO`:
   UNVERIFIED that this follows the phone (the documentation describes AUTO as location based); confirm on a
   device before relying on it.
4. Mode, older Android: apply React Native `Appearance.setColorScheme('light' | 'dark' | 'auto')` at start,
   before the first render (it maps to `AppCompatDelegate.setDefaultNightMode`, which does not persist; read
   in the installed React Native 0.88.2 source).
5. Palette, start-up window: a config plugin adds colour resources for both palettes (`values` and
   `values-night`). `MainActivity.onCreate` reads the preference and sets the window background to that
   `surface`. On API 31+ also call `getSplashScreen().setSplashScreenTheme(...)`, which the system persists [A2].
6. Status and navigation bar icons follow the **resolved app mode**, not the phone (`_layout.tsx` uses
   `StatusBar style="auto"` today).
7. A mode change must not recreate the activity and lose an unsaved form: check on an emulator.

Known limit: on Android 11 and older the system draws its starting window before any app code, in the phone's
own light or dark, so a person who chose the opposite mode may see one brief frame of it at a cold start.
Check on the oldest family phone. Cold starts in all combinations go into the Maestro or manual checks.

Sources, accessed 22 Dec 2026: [A1] https://developer.android.com/reference/android/app/UiModeManager
(`setApplicationNightMode`, API 31, "Sets and persist the night mode for this application").
[A2] https://developer.android.com/reference/android/window/SplashScreen (`setSplashScreenTheme`, API 31,
"overrides and persists").
