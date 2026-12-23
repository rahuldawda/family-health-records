# Security reviews of 23 Dec 2026

Reviewer: security-engineer. One row per reviewed commit, then what is still to do. A verdict is for the named commit only; a later commit needs a new look.
"Run" means tested by the reviewer in a throwaway setup with synthetic data. No review here used a phone, an emulator or the hosted project.
The repository is public, so open findings are described only as far as the fix needs.

## Verdicts

| Change | Commit | Verdict |
| --- | --- | --- |
| #105 trends (S5-B7) | `fa0db847` | Approved |
| #113 reports list and report page (S5-B9) | `13fedaaa` | Approved, M1 before a release to the family |
| #114 health summary on Home (S5-B8) | `7f998487` | Approved. This is the first PR-stage security review on record for #114 |
| #119 publishing the consent texts | `98f4c768` | Approved, M2 before the first production deploy |
| #120 auto-accept floors | `27f2d08a` | Approved for that commit, but see C1 |
| #121 duplicate check (S5-A9) | `d88756b2` | Approved |
| #120 and #121, merge of main | `3f9babea` | `post()` in `family-api.ts` only: right |
| #125 values to check (S5-A11) | `b60dcc08` | **Changes required: C1** |
| #136 start without an answering network | `98a7ff03` | Approved after one fix (first look at `e784c0d8`) |
| #144 unitless markers | `b94d69f9` | Approved |
| #145 Android flows checkout | `f1fec152` | Approved |
| S5-A12 saving read values | `edd70b2e` | **Changes required.** Findings are recorded here after they are fixed |
| STORY-051 emergency card with an expired session | `47ed548d` | Approved. The owner decides how long saved cards stay readable offline |
| STORY-058 people after an offline start | `d3f4a1df`, then `1f49c7c1` | Approved |
| STORY-067 lost invite link | `5e5c8a69` | Approved |
| STORY-067 lost join answer | `541a5f37` | Approved |
| STORY-067 paste the whole message | `9ffb452e` | Approved |
| Auth outage answers 503 | `75a0fbbb` | Approved |
| Request time limits | `f5b663bf` | Approved, L1 best fixed before the merge |
| CI: release build settings | `3160144d` | Approved |
| CI: nightly flake ledger | `094c4a40` | Approved |
| CI: Android flows in parallel | `9e4fec07` | Approved |
| CI: own package id for the test build | `63ccaca1` | Approved |
| CI: text gates on the web deploy | `c8febdc8` | Approved |

## To do

### Before a merge
- **C1, Medium (#120, #125, S5-A12).** The team lead decided on 23 Dec 2026 that automatic acceptance of read values ships switched off, on the device and on the server. Migration
  `20261222080000_slice5_auto_accept_on.sql` switches it on, and a merge to main applies it to the hosted project. An applied migration never runs again, so editing it later changes nothing there.
  Fix: change the line before the first of these branches merges; if one has already been deployed, add a new migration.
- **L1, Low (request time limits).** `loadGroupState` in `packages/core/src/family-api.ts` must read the memberships first and the leave requests after them, not both at once. Otherwise an approved leave
  can be mistaken for a removal in a very short window.

### Before a release to the family
- **M1, Medium (#113).** "Open file" on the web saves the report on the computer, because the link sends it as a download (which is right). The page must say so, and say to delete the file on a shared computer;
  or the button stays hidden until the page view of S5-B10.
- **M2, Medium (#119).** The script never publishes a text without a sign-off, and nobody can join without a published privacy and family text (run). The release and production web gates check
  placeholders, not sign-offs. Fix: they also require a line in `docs/compliance/consent-signoffs.txt` for every current version. Also: refuse a new migration that publishes a text without a
  sign-off, and accept only sign-offs that are on main.

### Later, all Low
- #125: drop a report that finishes downloading after the check was closed (`apps/web/src/review/pictures.ts`). It stays in memory only. Best in the same change as C1.
- #113: after Back from a report, read the list again quietly. A refused read, or an answer with no membership, must empty the list. Handle a blocked new tab.
- #114: on the web, treat a session that the server refused as "forbidden", not as "failed".
- STORY-058: show the "gone" message also when the person sheet finds that the shown person can no longer be chosen; leave people whose status is unknown out of "Everyone".
- STORY-058 and the time limits: a failed list of withdrawn people should keep the last known list on the Family screens.
- Time limits: a caller's own abort signal must keep working in `api-fetch.ts`.
- Join: accept only our own error codes as a refusal; offer sign-out when a join was interrupted; the "already used" text should tell a person who has joined to sign in.
- Auth outage: a slightly shorter limit for the Auth check, and a test that no new function reads the token by itself.

## Decision note: a limit on the token refresh

Question: refresh tokens are single use. What if the app gives up on a refresh that the server did carry out?

Checked in the source of GoTrue v2.199.0 (`internal/tokens/service.go`, https://github.com/supabase/auth, tag v2.199.0, read 23 Dec 2026) and run on that image, with rotation on and a reuse interval of 10 s:

- The same token sent again gives the same new token, however late, as long as that new token has not been used itself. So giving up and trying again is safe.
- A request the app hung up on can also simply be repeated.
- A token two steps old, used after the reuse interval, ends the whole sign-in. The person signs in again.
- The version and these settings of the hosted project are not verified.

Decision proposed to the team lead:

1. 15 s per attempt in both apps. The server stops a request after 10 s by default. Running out of time counts as "no connection", never as a refusal.
2. Web (`packages/core/src/session.ts`): save a refreshed session only if the stored refresh token is still the one that was sent and nobody signed out. This must come together with the limit.
3. Web: sign-out waits at most 10 s in total, then clears the browser.
4. Phone (`apps/mobile/src/supabase.ts`): the limit goes on the refresh request only. The library then answers "no session" for up to 60 s after a failure, and that must never be read as signed out.
