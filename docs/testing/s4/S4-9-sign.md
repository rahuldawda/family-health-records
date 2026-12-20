# S4-9 `sign-export`: acceptance contract (STORY-087 AC7, AC9; SR-17, SR-21, SR-62; plan review P-L1)

Owner: qa-lead. Written 20 Dec 2026 from security's design (`sec-s4-9-design.md`, sections 1 to 4). Depends on PR #48 (`record_export()`, the `export` action, migration 20261221110000). A test may not be weakened or deleted.

## Files (propose for protection)
| File | What | Level |
| --- | --- | --- |
| `backend/supabase/functions/tests/STORY-087.sign-export.int.test.ts` | the function: who, window, limits, eligibility, links, no `view`, log | integration (MinIO, functions server, `FUNCTIONS_LOG_FILE`) |
| `packages/core/test/STORY-087.sign-client.test.ts` | `openFile` is `no-store`; nothing signed when `record_export` fails; family export uses `sign-export`, own export `sign-download`; batch at most 25 | unit (9 cases) |
| `apps/web/test/STORY-087.csp-storage.test.ts` | the storage origins in `connect-src`, the build failing, the generated `_headers` | unit (38 cases) |

## The function (`POST /functions/v1/sign-export`, body `{ document_ids: [uuid] }`)
- 401 `unauthorized` for no or a bad session; 405 for any other method; 400 `bad_request` for ids in the query, a non-JSON body, extra keys, no ids, more than 25, a non-UUID.
- 403 `not_allowed` for any caller who is not an owner (even one holding an `export` entry of their own).
- 403 `export_not_started` for an owner with no `export` entry of their own newer than 60 minutes.
- 429 `rate_limited` when the owner has more than three `export` entries in the last hour, and when the window has signed 2 x eligible + 25 links. Eligible = ready, not trashed, `encryption_version = 0`, in the family; duplicates in a call count once; refused calls count nothing.
- 200 `{ links: [{ document_id, url }], expires_in }`. Ids that are not eligible (another family, trashed, `uploading`, `encryption_version` other than 0, unknown) are left out with no reason, and each kind alone gets the same status and body.
- Links: presigned GET only, `expires_in` = `SIGNED_URL_TTL_SECONDS` and at most 300, `response-content-disposition: attachment; filename="document.<ext>"`, signed headers `host` only. A PUT or DELETE with the link is refused, and the link stops working after its life.
- No `view` entry and no entry of any kind per link.
- Function log: `export.sign` with `count` (links signed) and `export_not_started`, nothing else, never an id, URL, signature, object key, token or name. Both events to be registered in `packages/core/src/log-codes.json`.

## Client
- `createExportSource(...).openFile` sends `cache: 'no-store'`, `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, GET, no `authorization`.
- When `record_export` fails the family export ends with `log_failed` and no request goes to `sign-export`, `sign-download` or the storage host; when it succeeds the record request comes first. The family source signs through `sign-export` (POST, only `{document_ids}`, 1 to `SIGN_EXPORT_BATCH` <= 25 ids, nothing in the URL); the own export keeps `sign-download`.
- `apps/web/csp.ts` exports `parseStorageOrigins(raw, { production })`, `cspFor(supabase, storage)` and **`renderHeaders(template, csp)`** (the CSP line of `_headers`, today inline in `vite.config.ts`: extract it).
  - Production needs `VITE_STORAGE_ORIGINS`: one or two exact lowercase `https://host` origins. A missing value, a wildcard, a path, a port, `http`, a query, userinfo, a scheme alone, `data:`, `blob:`, `'self'`, upper case or an injected directive fails the build.
  - Outside production a missing value falls back to **one** `http://host:port` origin (the MinIO stand-in), because the CI e2e runs on a build; with a value, `http` with a port is allowed there.
  - The generated `_headers` differs from the checked-in template in the CSP line only; `connect-src` is exactly `'self'`, the Supabase origin, then the configured origins; every other directive is unchanged.

## Against the builders' code (feat/s4-9-export @ c2ec687, tests copied in, nothing else changed)
- `sign-client`: 9 of 9 pass; removing `cache: 'no-store'` turns 2 red.
- `csp-storage`: 34 of 38 pass. The 4 that fail are two real gaps: (1) no cleartext MinIO fallback outside production (`parseStorageOrigins` returns `[]`, so a CI web build blocks the storage origin); (2) `renderHeaders` is not exported.
- The int test could not be run here (no MinIO or functions server): typechecked and linted only. It needs `record_export` (PR #48) and the new function.
- Choices I made that security or the team lead may overrule: a lone ineligible id answers 200 with an empty list rather than 404; an `export` entry older than an hour does not count toward the three windows; a document the owner reads under withdrawn consent is signed.
