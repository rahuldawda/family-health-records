# S5-0b web e2e contract: the render-crash proof (STORY-096 AC4)

Owner: web-qa. Written 20 Dec 2026 before the build, on `test/s5-0b-shell` (12f2921). Unit contract: `docs/testing/s5/S5-0b.md`. Spec: `e2e/web/STORY-096-error-boundary.spec.ts`. The builder follows the hook and ids below; a change goes through web-qa.

## The crash hook (E2E build only)
- Exists only when the build has `VITE_E2E_STANDIN=1` (the existing E2E flag; the one the positive control of `scripts/ci/check-release-artefacts.mjs --expect-found` already requires). The code is written so a production build drops it: `if (import.meta.env.VITE_E2E_STANDIN === '1') { window.__FHR_E2E_CRASH__ = ... }`, with nothing else referring to the name.
- `window.__FHR_E2E_CRASH__({ message?: string, code?: unknown })`: makes a component inside the outermost `ErrorBoundary` (web `main.tsx`) throw during its next render, once: `Object.assign(new Error(message ?? 'synthetic crash'), code === undefined ? {} : { code })`. One shot: after "Try again" the app renders normally.
- No other hook, and the hook never reads or sends data.

## Ids and words (from `docs/testing/s5/S5-0b.md`, plus one)
`error-boundary`: exactly "Something went wrong. Please try again." `error-retry`: "Try again". **New:** `error-code`: the screen's one visible code, the same string the log line carries (`render_error` unless the error has an own `code` of the shape `[a-z0-9_]{1,64}`). No message, name, stack, file name or value is on the screen, in the DOM or in an attribute.

## What the spec checks
1. A crash with a message and a code made of synthetic health-like text ("Hemoglobin 13.2 g/dL", "Total Cholesterol 182"), signed in as the owner: the screen shows the generic message, `error-code` is `render_error` (the code was not code-shaped), and neither text appears anywhere in the page (text, HTML), the address, or storage.
2. Everything the page printed after the crash (every console type) is exactly one line, `{"event":"render_failed","errorCode":"render_error"}`; no uncaught page error. (React 19 prints a caught render error with `console.error` by default, in production too: the root needs `onCaughtError` and `onUncaughtError` that do nothing, which this test fails without.)
3. A crash whose `code` is code-shaped (`sync_failed`) shows and logs that code, nothing more.
4. "Try again" returns to the app (Home) and the boundary is gone; the hook crashed once only.
5. **Production build has no hook:** a build made with no `VITE_E2E_*` variable contains no `__FHR_E2E_CRASH__` in any file (raw and UTF-16LE); the positive control is the E2E build in `FHR_WEB_DIST` (exported by `scripts/ci/test-local.sh`) or `apps/web/dist`, which must contain it. Suggested for the team lead: also add the name to `MARKERS` in `scripts/ci/check-no-standin-in-artefacts.ts` (protected, so not changed here), which then guards every release build.
