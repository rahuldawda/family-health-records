# Web flow: Appearance (colours, and light or dark)

Owner: web-designer. Status: DRAFT for design-manager review. Date: 22 Dec 2026. Owner decision: OD-035.
Starting point: `docs/design/appearance.md` (screen CM-7, strings `appearance.*`, stored values). Names and words come from
there; if the mobile-designer renames the screen or a group, the web takes the new English under the same key. This file
adds the web layout, storage, first paint and CSS. Tokens: `docs/design/tokens.md`. Shared layout C rules:
`docs/design/web/layout-c.md`. Story: STORY-102.

## 1. Where it is

Route `/settings/appearance`, `document.title` "Appearance - <app name>". Entry: the row "Appearance" in Settings, directly
after "How the app looks", in Standard and Calm, for every role. Icon `palette` plus the word; second line
`appearance.row.value` ("Cool, same as device"); chevron. Signed-out pages use the saved choice but have no setting.

## 2. Layout

Regions in DOM, reading and Tab order: "Back", h1 "Appearance", group "Colours" (Cool, Warm), group "Mode" (Same as
device, Light, Dark), save-failed line (when shown, directly under its group), note.

| Width | Layout |
|---|---|
| 360 | One column, side padding `space.4`. Two grouped lists, `space.5` apart. Row: radio mark, then the word with "Selected" under it, then the preview at the end (96 x 56; Calm 112 x 64). If the words and preview do not fit (200% text), the preview wraps under the words |
| 768 | Same, one 38rem column beside the rail |
| 1280 | Same 38rem column. No second column and no larger preview: desktop adds no feature, and the whole app is the preview, because a choice applies at once |

No Save, no confirm, no snackbar, no transition.

## 3. Controls

- Each group is a `fieldset` with a visible `legend` (the group heading, `type.bodySmall`, `onSurfaceVariant`) around one
  grouped list. Each row is a `label` around a native `input type="radio"` (`name="palette"` / `name="mode"`), so the whole
  row is the target: at least 56 px, Calm 72 px.
- Radio mark: 24 px; unchecked ring 2 px `color.outline`; checked ring and 12 px dot `color.primary`. In forced-colors mode
  the native control is restored (`appearance: auto`).
- The visible word "Selected" is `aria-hidden="true"`: the radio's own checked state already says it.
- Preview: inline SVG, `aria-hidden="true"`, `focusable="false"`, no text, no data: a `surface` box with a 1 px `outline`
  frame, a `surfaceContainer` block, a range line and a `primary` pill. It carries `data-preview="cool|warm"` and is
  coloured only by the variables of section 6, in the mode now in effect.

## 4. Keyboard and focus

- On arrival: focus on the h1. Tab: "Back", the Colours group (the checked radio), the Mode group (the checked radio).
  Arrow keys move and select inside a group, and the choice applies on each move (native radio behaviour; harmless,
  because the other arrow undoes it). Space selects.
- Focus stays on the chosen radio while the colours change. The ring is drawn on the row (`:focus-within` with
  `:focus-visible`), inset (layout-c.md section 2).
- No single-key shortcuts. Escape does nothing. "Back" and browser Back return to Settings, focus on the Appearance row.

## 5. Copy

All keys are those of `docs/design/appearance.md` section 2, in `packages/i18n`; no new web key. The web differs only in the
note: `appearance.note.web` "Saved in this browser only. Signing out keeps it."

## 6. States

| State | Behaviour |
|---|---|
| Empty, loading | None: the value is read before first paint and always has a default (Cool, Same as device) |
| Error: cannot save (`setItem` throws: storage blocked or full) | The choice applies in this tab; `appearance.saveFailed` under that group, in a live region (`role="status"`) that exists before the message, with `info` icon and words. A reload returns to the stored or default value |
| Error: unreadable value | The default for that field; no message |
| Offline | Works fully; the offline banner shows as on every screen but disables nothing here |
| Locked | No web app lock (OD-004) |
| No permission | None: all roles |
| Signed out | A visit to the route goes to SI-1 as any app route does; SI-1 is drawn in the saved colours |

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
blocked; print emulation with Warm and forced Dark; CM-7 previews in all 12.

## 10. Zoom and motion

200% zoom: the 360 layout; previews wrap under the words; no horizontal scroll. Reduced motion: nothing moves anyway; no
crossfade between themes, for anyone.

## Open points

- STORY-102 AC3 also lists the row "in More (Standard)". The web More page has no "How the app looks" row to follow: on
  web the row is in Settings only, which More opens. requirements-analyst to scope that clause to Android, or the team lead
  to ask for both rows on web More.
- Design-manager finding 1 on PR #128 may rename "Appearance" and "Mode"; the web follows `docs/design/appearance.md`.
