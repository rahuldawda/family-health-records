# ADR-011: Charts on web and Android

- **Status:** Accepted, option A (team lead, 21 Dec 2026). Drafted by the security-engineer for TL-12. The build side (react-developer,
  android-developer) is checked in `chore/s5-deps-chart`, which must also list the transitive licences of `react-native-svg` (not verified here).
- **Plan:** `docs/stories/SLICE5_6_PLAN.md` S5-B7 (TL-12). The dependency lands in `chore/s5-deps-chart` before S5-B7.
- **Requirements it must meet:** `docs/design/mobile/trends.md` line 76 and `docs/design/web/slice5-6-addendum.md` line 115, both summarised here:
  - a pattern per line (solid, dashed, dotted, dash-dot) and a direct label at the end of each line;
  - markers: circle, triangle up and down, diamond, hollow, and a link-off badge;
  - a stepped reference band per report, with dashed edges and labels;
  - offset markers when two values share one date;
  - a sideways scroll at 56 dp or px per year, with a fixed value axis;
  - 48 dp or px hit areas (Calm 56);
  - real text labels, and per-marker keyboard focus and an accessible name;
  - no animation;
  - Doctor sizes (24 labels, 20 markers, 3 dp lines);
  - forced-colors mode on the web;
  - no network.
  Also: STORY-026 AC4, 6, 8; STORY-027 AC1, 2; STORY-084 AC1, 3, 5; STORY-094 AC2. The web CSP on `main` is `default-src 'none'; script-src 'self';
  style-src 'self'; ... connect-src 'self'` (`apps/web/public/_headers`).

## Context
No chart library or approach is chosen anywhere (TL-12). The series, bands, statuses and display units are already pure functions in
`packages/core/src/insights/**` (S5-B6). What remains is drawing them. The drawing has to work in Standard, Calm and Doctor Mode, on React 19.3.0 with
Vite 8.4.4 (web) and React Native 0.88.2 with Expo 58.1.4 (Android).

## Options
Facts below were read on 21 Dec 2026 from the npm registry (`https://registry.npmjs.org/<name>` and `/<name>/latest`) and from the licence file inside
each published tarball (`https://registry.npmjs.org/<name>/-/<name>-<version>.tgz`). For a package, that file is the official licence source: it is
what we would ship. "Unpacked" is the registry's `unpackedSize`. It is **not** the minified bundle cost, which `chore/s5-deps-chart` measures with
`vite build` and the APK size diff.

| Option | Packages (latest, release date) | Licence (verified how) | Platforms | Unpacked | Fit with the design requirements |
| --- | --- | --- | --- | --- | --- |
| **A. Our own SVG renderer**: geometry in core, two thin draw layers | web: none (DOM `<svg>`). Android: `react-native-svg` **15.16.0**, the version Expo 58.1.4 bundles (`expo/bundledNativeModules.json` in our `node_modules`). Latest is 15.16.2 (30 Nov 2026) | MIT: `LICENSE` in the 15.16.0 tarball ("The MIT License (MIT) Copyright (c) [2015-2016] [Horcrux]"). Its dependencies `css-select` 5.x (BSD-2-Clause) and `css-tree` 1.1.3 (MIT), as declared in the registry metadata. The transitive tree is **not yet verified** (see Consequences) | both, one shared geometry | 3.8 MB (react-native-svg) | All of them, because we draw every mark ourselves: patterns, every marker shape, stepped bands, offsets, scroll, hit areas, real `<text>`, focus order, forced colors, no animation |
| B. `react-native-svg` + `d3-scale` / `d3-shape` | as A, plus `d3-scale` 4.0.3 (3 Nov 2026) and `d3-shape` 3.2.1 (3 Nov 2026), with `d3-array`, `d3-format`, `d3-interpolate`, `d3-time`, `d3-time-format` and `d3-path` | ISC: `LICENSE` in both tarballs ("Copyright 2010-2026 Mike Bostock. Permission to use, copy, modify, and/or distribute ..."). Transitive d3 packages not read | both | 95 KB + 178 KB, plus six more packages | As A. d3 only saves writing a linear and a time scale, which are about 40 lines in core |
| C. `uplot` (web) + another library on Android | `uplot` 1.6.32 (14 Mar 2025) | MIT: `LICENSE` in the tarball ("Copyright (c) 2022 Leon Sorokin") | web only (canvas) | 545 KB | Canvas: no real text and no per-marker focus, so a full accessible duplicate would be needed. Needs its own CSS file (`style-src 'self'` allows a file, not inline). Two code bases |
| D. `recharts` (web) | `recharts` 3.11.3 | MIT: `LICENSE` in the tarball | web only (SVG) | 8.9 MB; pulls in `@reduxjs/toolkit`, `react-redux`, `immer`, `reselect`, `es-toolkit`, `victory-vendor` | Line patterns and custom dots are possible. Stepped per-report bands, offsets, fixed-axis scroll and per-marker focus need custom code anyway. Android still needs another library |
| E. `chart.js` (web) | `chart.js` 4.6.3 | MIT: `LICENSE.md` in the tarball | web only (canvas) | 6.6 MB | Canvas, so the same text and focus gap as C |
| F. `victory-native` (Android) | `victory-native` 45.0.0 (16 Dec 2026) | `MIT` in the registry metadata only. **The tarball has no licence file**, so it is not verified from the package itself | Android (Skia) | 2.1 MB | Peers: `react-native-skia` >=2.15.5 <3, `react-native-reanimated` >=4.5, `react-native-worklets` >=0.10, `react-native-gesture-handler` >=2.32. Expo 58 bundles `@shopify/react-native-skia` 2.14.0, which is a **different package name** than the peer. See the note on Skia |
| G. `echarts` | `echarts` 6.1.0 | Apache-2.0 (registry metadata; tarball not read) | web | 60 MB | Far too large for what we need. Canvas by default |

**Skia note.** The registry has two packages: `react-native-skia` (3.15.0, 21 Dec 2026, repository `github.com/wcandillon/react-native-skia`) and
`@shopify/react-native-skia` (2.14.0, 1 Oct 2026, repository `github.com/Shopify/react-native-skia`). Both tarballs carry the same `LICENSE.md` (MIT text,
"Copyright 2026-present, William Candillon / Copyright 2021-2026, Shopify Inc."). Whether the project really moved to the unscoped name could not be
confirmed from the project's own repository (github.com is not reachable from this session): **UNVERIFIED**. Two names for one native library is a
supply-chain trap (plan review). Option A avoids Skia altogether.

**Not checked:** the libraries' websites and GitHub repositories (not reachable from this session). Advisories: the npm bulk advisory endpoint was not
queried for this draft; `chore/s5-deps-chart` runs `pnpm audit` on the exact pins (the CI gate does too).

## Decision
**Option A: our own SVG renderer.**
1. **Geometry in core.** `packages/core/src/insights/chart-geometry.ts` (Track B's folder) turns the S5-B6 series into plain shapes: points with x and
   y, the marker kind, the line pattern, band steps, label positions, hit rectangles, the year ticks and the scroll width. It is pure and unit-tested, with
   no platform code. The linear and time scales are written here; no d3.
2. **Two thin draw layers** with the same props, in `packages/ui` or the apps' `trends/**` (the react-developer's call):
   - web: React DOM `<svg>` with `<path>`, `<rect>`, `<text>`, `<g role="...">`. Patterns use `stroke-dasharray`; forced colors use `currentColor`
     and system colours;
   - Android: the same shapes with `react-native-svg` 15.16.0 (`Svg`, `Path`, `Rect`, `G`, `Text`). Pin it exactly at the version Expo 58.1.4 bundles,
     because Expo checks this.
3. **Accessibility is part of the chart, not an extra:**
   - every point is a focusable element with an accessible name built by core ("<marker> <value> <unit>, <status word>, report range <low> to <high>,
     <date>", plus "unverified" and "source deleted" as they apply; STORY-074 AC3, STORY-084 AC3);
   - a **"Show as table"** control opens a real table of the same points, built from the same core series (date, value, unit, status, source).
     On Android this is a list with TalkBack labels. This is also the text alternative of STORY-026 AC8;
   - no animation; marker shapes and line patterns differ, not only colours (STORY-026 AC5, STORY-027 AC5).
4. **No network:** the web layer has no fetch and no external resources (the CSP already blocks them). The Android layer imports only the drawing elements it needs from
   `react-native-svg` (`Svg`, `G`, `Path`, `Line`, `Rect`, `Circle`, `Polygon`, `Text`, `TSpan`, `ClipPath`, `Defs`). It never imports the
   components that fetch, load files or parse SVG strings: `SvgUri`, `SvgCssUri`, `SvgWithCssUri`, `SvgFromUri`, `SvgXml`, `SvgFromXml`, `SvgCss`,
   `LocalSvg`, `WithLocalSvg` (exported by 15.16.0, read in the tarball). It also never imports `Image` or `FeImage` (they load an `href`). A lint rule
   (`no-restricted-imports` with those names) enforces it, and so does a test that scans the imports.
5. **Style under the current CSP:** colours and sizes come from tokens as SVG attributes or classes in our stylesheet. No `<style>` element and no
   `'unsafe-inline'`.

### Why
- Every listed design requirement is met. B to G each need custom code for at least the stepped bands, offsets, fixed-axis scroll and per-marker
  focus, so they would add a dependency and still not save that code.
- One geometry for both platforms means one set of unit tests, and the same chart in Standard, Calm and Doctor Mode.
- The smallest dependency surface: nothing new on the web, and on Android one MIT native library that Expo already ships a tested version of. That
  means fewer licences, fewer CVEs to track and no Skia name question.
- SVG gives real text and real focus. Canvas (C, E) would need a duplicate accessible layer.

### Costs
- We write and maintain the drawing (estimated at a few hundred lines per platform; not measured). Zoom, pan gestures and tooltips are ours to
  build. The design asks for no animation and only sideways scroll, which keeps this small.
- Android performance with many points is not measured. A family has tens of values per marker, not thousands, so it is not expected to matter. S5-B7
  measures a 15-year, 3-series chart on the CI emulator.

## Consequences
- `chore/s5-deps-chart` adds `react-native-svg@15.16.0` (exact pin) to `apps/mobile` only, and pastes:
  - `pnpm licenses list --filter @fhr/mobile` for the new packages (the transitive tree, including `css-select`, `css-tree` and their dependencies, has
    not been verified yet);
  - `pnpm audit`;
  - the APK size before and after.
  The web gets no dependency.
- If the team lead prefers B, add `d3-scale` and `d3-shape` with exact pins and the same licence listing.
- If any design requirement turns out to be impossible with A, it goes back to the design-manager (the specs say so) before this ADR is accepted.
- Security review of S5-B7 checks rules 3 to 5 above (`docs/security/S5-B7-plan.md`).

## Sources (read 21 Dec 2026)
- npm registry metadata: `https://registry.npmjs.org/` + `react-native-svg`, `d3-scale`, `d3-shape`, `uplot`, `recharts`, `chart.js`, `victory`,
  `victory-native`, `react-native-skia`, `@shopify/react-native-skia`, `echarts`, `@visx/xychart`, `css-select`, `css-tree`.
- Licence files in the tarballs: `https://registry.npmjs.org/react-native-svg/-/react-native-svg-15.16.0.tgz`, `.../d3-scale/-/d3-scale-4.0.3.tgz`,
  `.../d3-shape/-/d3-shape-3.2.1.tgz`, `.../uplot/-/uplot-1.6.32.tgz`, `.../recharts/-/recharts-3.11.3.tgz`, `.../chart.js/-/chart.js-4.6.3.tgz`,
  `.../victory-native/-/victory-native-45.0.0.tgz` (no licence file), `.../react-native-skia/-/react-native-skia-3.15.0.tgz`,
  `.../@shopify/react-native-skia/-/react-native-skia-2.14.0.tgz`.
- Expo's bundled versions: `node_modules/.pnpm/expo@58.1.4*/node_modules/expo/bundledNativeModules.json` (`react-native-svg` 15.16.0,
  `@shopify/react-native-skia` 2.14.0, `react-native-reanimated` 4.7.1).
- The network-using modules of `react-native-svg` 15.16.0: `src/xml.tsx`, `src/css/css.tsx` and `src/utils/fetchData.ts` (they call `fetch`), read in
  the tarball.
