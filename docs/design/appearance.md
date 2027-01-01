# How the app looks: colours and light or dark (web and Android)

Owner: mobile-designer. Status: DRAFT for design-manager review. Date: 22 Dec 2026. Owner decision: OD-035.
Tokens: `docs/design/tokens.md` section 2. Story: STORY-102. ("appearance" is only the internal name: this file,
string keys, storage key and module.)

**Since STORY-132 the colours are Green (default), Wine, Blue and Graphite** (`docs/design/look/components.md` sections 1 and 3), not Cool and Warm; a stored Cool or Warm is read as Green. Where this file says Cool or Warm,
the rules about storing, applying and following the device still hold.

Purpose: one place for how the app looks. The single name people see is **"How the app looks"**, the row and
screen that already exist (STORY-072; team-lead ruling, 22 Dec 2026). Colours (Cool / Warm) and Mode (Same as
device / Light / Dark) are added inside that screen, under the Calm or Standard cards. There is no separate
"Appearance" row, screen or label.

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

## 2. The "How the app looks" screen (the Settings form of CM-1; level 3 in Calm)

Entry: the existing Settings row "How the app looks" (icon `look`, test id `settings-look`, web route
`/settings/look`). Line 2 stays the look, "Calm" or "Standard" (`settings-look-current`, that word only). A new
line 3 gives colours and mode, "Cool, same as device". Every role has it. No new row anywhere.

Regions, top to bottom:
1. Back (existing).
2. Title "How the app looks" (the existing `calm.look.row` string), so the screen is named like its row.
3. Group heading "Size and layout": the two existing cards, "Calm (simple, large)" and "Standard".
4. Group heading "Colours": radio rows "Cool" then "Warm". Each: radio mark, the word, the word "Selected" on the
   chosen row (visible only; left out of the accessible name, so it is not read twice), and a preview.
5. Group heading "Mode": radio rows "Same as device", "Light", "Dark".
6. Note in `type.bodySmall`, under Mode: "Saved on this device only. Signing out keeps it."
7. "Save", last on both web and Android (on Android the pinned footer button, as today). It applies to the Calm or
   Standard cards only (saved on the account; needs a connection; states and behaviour as CM-1, unchanged).

Choosing a colour or mode does not clear an unsaved card choice, and needs no Save. Pressing Save or Back keeps
the colours as chosen.

The cards come first so that they are on screen when it opens: the approved Android Maestro flow (STORY-072) taps
"Standard" without scrolling.

The setup step CM-1 ("How would you like the app to look?") is unchanged and has no colour choices. The approved
STORY-072 tests that were read (setup variant, Settings variant, Settings row) do not conflict with this: the
new groups exist only in the Settings form and the row keeps its name and its second line. Not run.

**Preview**: a drawn sample, about 96 x 56 (Calm 112 x 64): a `surface` box, a `surfaceContainer` card in it,
a range line and a `primary` pill. It is drawn from the tokens of **that row's palette** in the mode now in
effect, so it changes when Mode changes. It holds no text and no real data, is not an image file, and is
hidden from screen readers: the word carries the choice.

A colour or mode choice applies at once to the whole app, with no confirm step and no snackbar; choosing the other row is
the undo. Focus stays on the chosen row. No crossfade.

| Key | English |
|---|---|
| calm.look.row (existing, unchanged) | How the app looks |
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
| Locked | The lock screen uses the saved colours; the setting is behind the lock |
| No permission | None: all roles |
| Signed out | Sign-in, invite and consent screens use the saved colours; the setting itself is in Settings only |

### Accessibility and Calm Mode

- Android: each list is `accessibilityRole="radiogroup"` with its heading as label; rows are `radio` with
  `accessibilityState.checked`. Web: `fieldset` and `legend` with native radio inputs; arrow keys move within
  a group, Tab moves between groups.
- Focus order, web and Android: Back, title, Calm, Standard, Cool, Warm, Same as device, Light, Dark, note, Save.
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
2. Colours for all four sets come from a **static stylesheet** generated from `@fhr/ui` at build time. The exact
   selectors, their order and the previews are in **one place only: `web/appearance.md` section 9**. In short:
   palette and forced mode are attributes on `<html>`, a forced mode always beats the system setting, and **Calm
   is not part of colour** (`data-ui-mode` and the Calm classes set type and size only, never a colour property).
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
3. Mode, behaviour (the Android API is android-developer's choice): "Same as device" follows the phone's dark mode, also
   when the phone changes while the app is open; "Light" and "Dark" ignore the phone. The choice holds from the first
   screen the app draws (the known limit below apart). **Merge gate:** the emulator run in CI. **Before
   the first release:** checked on two real phones, one on API 31 or newer and one older (gate G27). Candidates read on 22 Dec 2026, neither proven for "Same as device": `UiModeManager.setApplicationNightMode`
   [A1] (`MODE_NIGHT_AUTO` is described as location based; UNVERIFIED that it follows the phone) and React Native
   `Appearance.setColorScheme`.
4. **Test builds only:** `appearance-state`, an element whose text is "<colours>-<mode>-<resolved mode>" (for example
   "warm-system-dark"), so a test can read what is in effect. It is never in a release build, and nothing else depends on it.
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
