# S5-A3 web e2e contract: hostile PDFs in the browser (STORY-001 AC9 runtime, AC10), served with the real headers

Owner: web-qa. Written 20 Dec 2026 before the engines exist, on `test/s5-a3-engines` (9539e97). Core and unit contract: `docs/testing/s5/S5-A3.md`; design: ADR-010 D1 and D2, `docs/design/web/upload-and-share.md` (UP-1, UP-2, UP-6, UP-7). The builder follows the ids and messages here; a change goes through web-qa.

## Files
| File | What |
| --- | --- |
| `e2e/support/headers-server.ts` | static server for the built app that applies `dist/_headers` to every response; exports a Playwright `test` whose `baseURL` is that server |
| `e2e/web/STORY-001-headers-server.spec.ts` | self-test of the server (3 tests): the CSP and the other headers reach pages, scripts and unknown routes; a missing asset is a 404 |
| `e2e/web/STORY-001-upload-file.spec.ts` | AC9 runtime (no CSP violation in the page or a worker over the hostile and the report fixtures) and AC10 (canary never runs), refusals |

## How the others use the server
Import `test` and `expect` from `e2e/support/headers-server.ts` instead of `@playwright/test`. Nothing else changes: the config's `vite preview` stays for every other spec. The server serves `FHR_WEB_DIST` if set, else `apps/web/dist`; `scripts/ci/test-local.sh` exports `FHR_WEB_DIST` (its E2E build is outside the repository). The build must be the E2E build (`VITE_E2E_STANDIN=1`, as for every web spec).

## Test ids and messages the builder adds (E2E build only for the hook; the ids are normal)
| Id | What |
| --- | --- |
| `upload-open` | "Add a report" button (Home), enabled whenever the person may add |
| `upload-file-input` | the `<input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp">` (ADR-010 D3), in the DOM once UP-1 is open (it may be visually hidden) |
| `upload-person-screen`, `upload-person-own`, `upload-person-continue` | UP-2: a radio row for the signed-in person, and the Continue button |
| `upload-working` | UP-6, `role="status"`, "Reading page N of M" |
| `upload-ready` | UP-7 "Check before saving" root: the file was processed |
| `upload-refused` | the plain refusal root, with `data-reason` one of `encrypted unreadable too_many_pages too_many_objects too_large timeout verification_failed bad_pages`. Text is plain words only: no file text, no reason code, no "Error", "undefined", "null", or stack |
| `upload-close` | leaves `upload-ready` or `upload-refused` without saving; `upload-open` is enabled again. Nothing is stored (no `create-upload` request, no `documents` row) |

**Engine worker hook (only when built with `VITE_E2E_STANDIN=1`).** Every engine worker (inspector, editor) must:
1. on `message` `{ __fhr_e2e: 'probe' }` answer `postMessage({ __fhr_e2e: 'probe-result', canary: typeof globalThis.__fhr_canary })`;
2. on start register `self.addEventListener('securitypolicyviolation', (e) => postMessage({ __fhr_e2e: 'csp', directive: e.violatedDirective, blocked: e.blockedURI }))`.
The spec's init script wraps `window.Worker` to collect those messages (and the worker's script URL, which must be on our origin and not `blob:` or `data:`), and registers its own `securitypolicyviolation` listener on `document`. The page canary is read with `typeof globalThis.__fhr_canary`. No other test hook.

## What the spec fails on
Any `securitypolicyviolation` in the page or a worker; any console error or page error mentioning eval, `unsafe-eval` or the Content Security Policy; any request outside our origin and the Supabase origin; a worker script response without a `Content-Security-Policy` header or with `unsafe-eval` or `wasm-unsafe-eval` in it; fewer than two distinct worker scripts used over the run; any canary other than `undefined`; a hostile fixture that ends in neither `upload-ready` nor `upload-refused` within 30 s.
Expected outcomes: `clean`, every file of `fixtures/reports/*/report.pdf` -> `upload-ready`. `encrypted` -> refused `encrypted`; `manyPages(201)` -> refused `too_many_pages`; `flateBomb` -> refused with `too_large`, `too_many_objects` or `timeout`; `notPdf`, `truncated` -> refused `unreadable`. `hostileE1`, `namesInStream`, `namesInFlateStream`, `fontMatrixCanary`: processed or refused, either is fine, never a crash.
