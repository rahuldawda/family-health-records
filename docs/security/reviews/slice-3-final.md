# Security re-review: slice 3 final (fixes for PR 3 and PR 4-5, R13 email binding, `qr`)

Reviewer: security-engineer · Date: 20 Dec 2026 · Branch `int/s3` at `c3c03d7` (draft PR #13). Commits reviewed:
- `210fac0`: H1, M2, L8, L9.
- `d5a1089`: L10, L11, I12, I13.
- `da30765` and `0d914f5`: R13.
- the `qr` 0.7.2 dependency.

Earlier reviews: `slice-3-pr1-2.md`, `slice-3-pr3.md`, `slice-3-pr4-5.md`.

## Verdict

**Approved. Nothing blocks on security grounds.** One condition: the CI jobs `db` and `functions` on PR #13 must finish green.

When I checked (REST API, 20 Dec 2026), `security`, `CodeQL`, `unit`, `lint-types`, `golden` and `changes` had passed. `db`, `functions`,
`web-e2e` and `android` were still running. `functions` runs `STORY-100.audit-log.int.test.ts`, and that is the only proof of H1 against real
Auth, so treat a red `functions` job as blocking.

R13 now reads as **mitigated (Low)** in the threat model.

## How it was checked

- I read the diffs.
- I applied all ten migrations to a throwaway **PostgreSQL 16** database (synthetic ids, not committed). It had the Supabase roles and default
  privileges, and a stub `auth` schema that includes `audit_log_entries` with a `json` payload, as in GoTrue.
- Not run here: real Auth and the Edge runtime. CI covers both.

## Fixes

| Finding | Result |
| --- | --- |
| H1 Auth audit rows | `save_about_you` deletes rows by `payload->>'actor_id'` and by `payload->'traits'->>'user_id'` before deleting the auth user; the orphan purge does the same. On the scratch DB, a refusal left 0 rows naming the person and kept the other person's row. Real-Auth proof: `functions` job. |
| M2 founder profile | Only a claimed profile **with** `managed_by` is detached. The founder's profile is deleted. |
| L8 | `app.my_age_gate_open()` takes no arguments. `app.age_gate_open(uuid)` is revoked from clients: a client call gets `permission denied`. |
| L9 | `purge_rate_limit_hits` (with the clock guard) and `purge-rate-limit-hits` (`x-job-secret`) exist, and `purge.yml` has its own "Purge rate-limit hits" step. |
| L10 | Cap of 50 profiles without an account per family, with the group row locked, and 20 an hour per account. Both are checked after every other check. Codes 409 `too_many_profiles` and 429 `rate_limited`. |
| L11 | `app.managed_profile_visible(p_profile)` reads the row itself and answers only inside the caller's family. For another family's profile it returned null, and the policy's `coalesce` makes that false; the owner of the profile's family gets true. |
| I12, I13 | Comment corrected. `create-profile` answers 500 when the status can't be read. |

After all ten migrations:
- every `SECURITY DEFINER` function has an empty `search_path`;
- in `public`, anon can execute only `ping()`;
- clients can execute only `ping()`, `withdraw_my_consent()` and the zero-argument (or family-scoped) `app` helpers.

## R13: the email-bound handover invite

How it works:
- **The binding.** `create-invite` requires a well-formed `handover_email` exactly when `claim_profile_id` is given, and refuses one
  otherwise. It sends the database only the HMAC (key `RATE_LIMIT_HMAC_KEY`, input `handover-email:` + lower-cased, trimmed email).
- **The invite.** `create_handover_invite` runs every `create_invite` check, then stores the 32-byte hash, all in one transaction. On the
  scratch DB, a short hash gave `invalid_email` and left 0 invite rows.
- **The check.** `prepare-invite` computes the hash of the email Google verified, and `invite_email_matches` compares it. The function
  returns:
  - true for the exact hash;
  - false for another or a null hash;
  - true for an unbound invite;
  - true for an unknown token, which `prepare_invite_claim` then refuses anyway.

  A mismatch answers `invite_unusable`, the same as an unknown token. The check runs only after the ID token and the per-subject rate limit,
  so it gives no oracle.
- **Why that is enough.** The claim is written only after the match. `redeem_invite` needs that claim, for the same email and the same Google
  subject, and the Before User Created hook needs a live claim. So a forwarded link cannot create an account.
- **Integrity.** The CHECK constraint stops a hash on a non-handover invite. A trigger clears the hash once `used_at` or `refused_reason` is
  set (checked: null after use), and the nightly job clears expired ones.

Accepted:
- **The key is shared with the rate limiter**, with a different input prefix. Without the key, a database dump cannot be turned back into
  emails, and only open handover invites (at most 7 days) carry a hash. Rotating the key invalidates open handover invites; the owner
  reissues. Add that sentence to the key's rotation note in `docs/OWNER_SETUP.md`.
- **`service_role` can still make an unbound handover invite with SQL `create_invite`.** The bootstrap founder's invite is one, and a holder
  of that key can do anything anyway. The HTTP boundary is pinned by tests.

What remains is in R13 (a) to (e) in the threat model:
- (a) the owner types the wrong email;
- (b) a Gmail address typed differently from the one Google returns fails closed, so the invite screen should say "the address they sign in
  to Google with";
- (c) a key rotation invalidates open handover invites;
- (d) the unbound SQL path above;
- (e) the rightful person can still hide their own record by withdrawing consent. An owner "undo handover" remains a slice 4 proposal.

## New, non-blocking

- **L12 (Low): Auth audit rows written during the refusal may survive.** A token refresh that Auth runs at the same moment as the refusal
  can commit an audit row after the delete. The orphan purge only looks at existing auth users, so nothing would ever remove that row.

  Fix: in `remove_orphan_auth_users`, also delete `auth.audit_log_entries` rows whose `actor_id` (or `traits.user_id`) is not an existing
  `auth.users` id and that are older than an hour. This also covers slice 4's account deletion.
- **I14 (slice 4): deleting a managed profile with an open bound invite will fail.** `invites.claim_profile_id` is `on delete set null`, but
  the new CHECK forbids a hash without a claim, so the deletion errors out. It fails closed: no data is lost, the delete just does not
  happen. Slice 4's profile deletion must first delete the profile's open invites, or clear their hash.
- **I15 (devops): the deploy smoke misses three functions.** `ops/deploy-smoke.ts:19` does not list `create-profile`,
  `approve-child-profile` or `decline-child-profile`. They are deployed (no `--only` list), but the smoke does not check them.

## `qr` 0.7.2 (landed)

| Check | Result |
| --- | --- |
| Pin and integrity | `packages/core/package.json:21` has exactly `"qr": "0.7.2"`. `pnpm-lock.yaml:3261-3262` has the integrity I recorded from the registry (`sha512-yovYRuac…Kz8y7A==`), with no dependencies. |
| Import | The only import is `packages/core/src/qr-matrix.ts:3` `import encodeQR from 'qr'` (the self-contained encoder), with `'raw'` output. Each app draws the matrix itself, so no DOM, canvas or camera code is used. |
| FLAG_SECURE | `family` is in `SECURE_SCREENS` (`apps/mobile/src/secure-screens.ts:10`), so the invite-ready screen under it is covered. |
| Licence notices | **Open, app-wide, not specific to `qr`.** Neither app ships third-party notices for any dependency. React, React Native, Expo and `qr` are all MIT (`qr` is MIT OR Apache-2.0), and MIT asks for the copyright notice in copies. Hermes/Metro builds drop comments. For the web build, whether Vite keeps the `/*! */` header in the bundle is **unverified**: I did not build it; check the built JS for "Paul Miller". Proposal for devops-release before the first release (slice 10): generate `THIRD_PARTY_NOTICES` from `pnpm licenses list --prod --json` at build time, and ship it in the APK assets and on the web origin, linked from Settings > Privacy. Not a security blocker. |

## Requested follow-ups

| Owner | Item |
| --- | --- |
| CI | `db` and `functions` green on PR #13 (condition of this approval) |
| backend-engineer | L12. I14 noted for slice 4 |
| owner and devops-release | `RATE_LIMIT_HMAC_KEY` rotation note (invalidates open handover invites). Third-party notices. I15 |
| react-developer | Invite screen hint for the handover email ("the address they sign in to Google with") |
| slice 4 | R13 (e) "undo handover". I14 |
