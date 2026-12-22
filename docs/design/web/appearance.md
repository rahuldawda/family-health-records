# Web flow: How the app looks (colours, light or dark, Calm or Standard)

Owner: web-designer. Status: DRAFT for design-manager review. Date: 22 Dec 2026. Owner decision: OD-035.
Starting point: `docs/design/appearance.md` (strings `appearance.*`, stored values) and CM-1 in `calm-mode.md`. Tokens:
`docs/design/tokens.md`. Shared layout C rules: `docs/design/web/layout-c.md`. Stories: STORY-102, STORY-072.

**Name (team-lead ruling on PR #128, 22 Dec 2026):** the one user-facing name is the existing "How the app looks"
(`calm.look.row`). There is no "Appearance" row, title or label. This replaces that word in `docs/design/appearance.md`
and STORY-102 for the web; file names and `appearance.*` key names stay (`appearance.title` is not used).

## 1. Where it is

The existing screen at `/settings/look`, `document.title` "How the app looks - <app name>". Entry: the existing Settings row
(`settings-look`), in Standard and Calm, for every role: icon `look`, "How the app looks", second line the look ("Calm" or
"Standard", `settings-look-current`, unchanged), third line `appearance.row.value` ("Cool, same as device"), chevron.
The setup step CM-1 ("How would you like the app to look?") is unchanged and has no colour choices. Signed-out pages use
the saved colours but have no setting. Text size has no separate control: Calm is the larger size, and browser zoom and
text settings apply.

## 2. Layout

DOM, reading and Tab order, the same as Android: "Back", h1 "How the app looks", group "Size and layout"
(`appearance.look.heading`; the two CM-1 cards, Calm and Standard), group "Colours" (Cool, Warm), group "Mode" (Same as
device, Light, Dark), note, "Save" last. A save-failed line, when shown, is directly under its group. The cards come first
so they are on screen when it opens. "Save" is at the end so that nobody is sent Home before seeing Colours; it applies to
the cards only.

| Width | Layout |
|---|---|
| 360 | One column, side padding `space.4`, groups `space.5` apart. Colour rows: radio mark, the word with "Selected" under it, the preview at the end (96 x 56; Calm 112 x 64), which wraps under the words at 200% text. Calm and Standard cards stacked, then the colour rows; "Save" full width at the end |
| 768 | 38rem column beside the rail; the two look cards side by side |
| 1280 | Same 38rem column. No second column or larger preview: the whole app is the preview |

Colours and Mode apply when chosen: no Save, confirm, snackbar or transition. "Save" belongs to Calm or Standard only
(CM-1 behaviour: saved on the account, then Home). Choosing colours neither saves nor clears an unsaved look choice.

## 3. Controls

- Colours and Mode are each a `fieldset` with a visible `legend` (`type.bodySmall`, `onSurfaceVariant`) around one
  grouped list. Each row is a `label` around a native `input type="radio"` (`name="palette"` / `name="mode"`), so the whole
  row is the target: at least 56 px, Calm 72 px.
- The look cards are the existing CM-1 radio group (`name="look"`), with the visible legend "Size and layout" on this
  screen only.
- Radio mark: 24 px; unchecked ring 2 px `color.outline`; checked ring and 12 px dot `color.primary`. In forced-colors mode
  the native control is restored (`appearance: auto`).
- The visible word "Selected" is `aria-hidden="true"`: the radio's own checked state already says it.
- Preview: inline SVG, `aria-hidden="true"`, `focusable="false"`, no text, no data: a `surface` box with a 1 px `outline`
  frame, a `surfaceContainer` block, a range line and a `primary` pill. It carries `data-preview="cool|warm"` and is
  coloured only by the variables of section 9, in the mode now in effect.

## 4. Keyboard and focus

- On arrival: focus on the h1. Tab: "Back", Calm or Standard (checked radio), Colours (checked radio), Mode (checked
  radio), "Save". Arrow keys move and select inside a group; a colour or mode applies on each move (the other arrow undoes
  it), a look only on "Save". Space selects.
- Focus stays on the chosen radio while the colours change. The ring is drawn on the row, inset (layout-c.md section 2).
- No single-key shortcuts. Escape does nothing. "Back" and browser Back return to Settings, focus on the row. An unsaved
  look choice is dropped; colours and mode are already saved.

## 5. Copy

Title `calm.look.row` "How the app looks". Headings and rows: the `appearance.*` keys of `docs/design/appearance.md`
section 2 ("Size and layout", "Colours", "Cool", "Warm", "Mode", "Same as device", "Light", "Dark", "Selected",
`appearance.saveFailed`); cards and "Save": `calm.look.*`. Web note: `appearance.note.web` "Saved in this browser only.
Signing out keeps it." It sits under Mode, so it is not read as covering Calm or Standard.

## 6. States

| State | Behaviour |
|---|---|
| Empty, loading | Colours and mode are read before first paint and always have a default (Cool, Same as device); the look is known once signed in |
| Error: cannot save colours (`setItem` throws) | The choice applies in this tab; `appearance.saveFailed` under that group, in a live region (`role="status"`) that exists before the message, with `info` icon and words |
| Error: unreadable stored value | The default for that field; no message |
| Error or offline: Calm or Standard | As CM-1: applies in this tab, retried while the tab is open |
| Offline: colours and mode | Work fully |
| Locked | No web app lock (OD-004) |
| No permission | None: all roles |
| Signed out | The route goes to SI-1 as any app route does; SI-1 is drawn in the saved colours |

## 7. Storage

- One key, `localStorage['fhr.appearance']`, value `{"palette":"cool|warm","mode":"system|light|dark"}`. Nothing else:
  no health data, no account id, no name, no date. Never sent, logged or exported. No cookie.
- One value per browser profile and origin, shared by everyone who uses it.
- Kept through sign-out, account switch, removal and account deletion. No wipe path may use `localStorage.clear()` or
  remove this key.
- Unknown or missing field: that field's default. Invalid JSON or a non-object: both defaults. Extra fields are ignored and
  dropped at the next save.
- Another open tab follows through the `storage` event (a removed key or a cleared store means the defaults).

## 8. First paint, no flash

The brief asked for a small inline head script. The page's policy is `script-src 'self'` with no inline script
(`apps/web/public/_headers`, STORY-102 AC12), so the script is a **small same-origin classic file linked in `<head>`**,
which blocks parsing in the same way. The policy is not weakened and no hash is added.

`index.html` head, in this order: charset, viewport, referrer, `<meta name="color-scheme" content="light dark">`,
`<script src="/appearance-boot.js"></script>` (no `type="module"`, no `defer`, no `async`), then every stylesheet as a
`<link>`.

```js
// apps/web/public/appearance-boot.js
(function () {
  var p, m;
  try {
    var v = JSON.parse(localStorage.getItem('fhr.appearance'));
    p = v.palette; m = v.mode;
  } catch (e) { /* blocked, missing or invalid: defaults */ }
  var h = document.documentElement;
  h.setAttribute('data-palette', p === 'warm' ? 'warm' : 'cool');
  if (m === 'light' || m === 'dark') {
    h.setAttribute('data-mode', m);
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', m);
  }
})();
```

The script reads nothing else and never touches the address (`main.tsx` takes the invite token and Google return from it).
On a later change the app sets the same attributes and meta (removing `data-mode` and restoring `light dark` for "Same as
device"). "Same as device" needs no script: CSS follows `prefers-color-scheme`, also while the page is open. `applyTokens`
stops setting colours **and** `root.style.colorScheme` (an inline value would override the stylesheet). Judge flashing on
a build, not the dev server.

With JavaScript off the public pages show Cool in the device's mode.

## 9. CSS: palette x mode x Calm

A static stylesheet generated from `@fhr/ui` holds every colour variable. Three independent attributes on `<html>`:

| Axis | Attribute | Set by | Changes |
|---|---|---|---|
| Palette | `data-palette="cool|warm"` | boot script, then the app | colour variables |
| Mode | `data-mode="light|dark"`, absent for Same as device | boot script, then the app | colour variables, `color-scheme` |
| Calm | `data-ui-mode="calm|standard"` (exists) | the app, from the account | type and size only, **never colour** |

So there are 4 colour sets, each also usable in Calm, and no colour selector mentions `data-ui-mode`. Blocks, **in this
order** (the order and the specificity both matter):

| # | Media | Selector | Set | color-scheme |
|---|---|---|---|---|
| 1 | all | `:root, [data-preview="cool"]` | Cool light | light |
| 2 | dark | `:root, [data-preview="cool"]` | Cool dark | dark |
| 3 | all | `:root[data-palette="warm"], [data-preview="warm"]` | Warm light | light |
| 4 | dark | `:root[data-palette="warm"], [data-preview="warm"]` | Warm dark | dark |
| 5 | all | `:root[data-mode="light"], :root[data-mode="light"] [data-preview="cool"]` | Cool light | light |
| 6 | all | `:root[data-mode="dark"], :root[data-mode="dark"] [data-preview="cool"]` | Cool dark | dark |
| 7 | all | `:root[data-palette="warm"][data-mode="light"], :root[data-mode="light"] [data-preview="warm"]` | Warm light | light |
| 8 | all | `:root[data-palette="warm"][data-mode="dark"], :root[data-mode="dark"] [data-preview="warm"]` | Warm dark | dark |

"dark" is `@media (prefers-color-scheme: dark)`. After these come `@media (forced-colors: active)` rules, then print:
`@media print { :root:root:root:root { ...black on white... } }`. The repeated `:root` is needed so print beats blocks 7
and 8; without it a dark screen could print light text. The QR code and document page images use no theme variable.

Checks (web-qa): the 12 cases of STORY-102 AC11 (2 palettes x 3 modes x system light or dark) with the module request
blocked; print emulation with Warm and forced Dark; the previews in all 12.

## 10. Zoom and motion

200% zoom: the 360 layout; previews wrap under the words; look cards stack; no horizontal scroll. Reduced motion: nothing moves anyway; no
crossfade between themes, for anyone.

## Open points

- Not built or run. web-qa to check keyboard order, 200% zoom and the 12 colour cases on the build.
