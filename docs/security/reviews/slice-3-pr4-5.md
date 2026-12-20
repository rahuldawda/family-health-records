# Security review: slice 3 PR 4 (managed people) and PR 5 (handover), and the `qr` dependency

Reviewer: security-engineer · Date: 20 Dec 2026 · Branch `int/s3` at `ff1df5a`. Commits reviewed:
- `ede72ca` (PR 4): migration `20261220130000_slice3_managed_people.sql`, Edge Functions `create-profile`, `approve-child-profile` and
  `decline-child-profile`, `seed.sql`.
- `0204ad3` (PR 5): migration `20261220140000_slice3_handover.sql`, `redeem-invite`.

Standards: OWASP ASVS 5.0 level 2 (V8 authorization, V2 business logic, V15 secure coding and dependencies).

## Verdict

**Approved. No High or Critical.** The handover risk is materially worse than an ordinary intercepted invite, but only for one person's
record. I have recorded it as residual risk R13 in the threat model, at Medium, with two proposals for the team lead (below). Two Low findings
and some notes are below.

H1 and M2 from the PR 3 review are not in this range yet (`ff1df5a` has no `audit_log_entries` delete and no `managed_by` rule). PR 3 stays
blocked on H1 until they land.

## How it was checked

- I read both migrations, the three new functions and the `redeem-invite` change.
- I applied all eight migrations to a throwaway **PostgreSQL 16** database (synthetic ids, not committed). It had the Supabase roles and
  default privileges and a stub `auth` schema (`users`, `identities`, `sessions`, `refresh_tokens`).
- I ran the scenarios below there. Not run: the Supabase stack, the Edge runtime and the `.int` files. The team lead reports the full local
  pgTAP run passed (1056 tests).

## What holds (checked)

| Item | Result |
| --- | --- |
| Definer functions | Every `SECURITY DEFINER` function in `public` and `app` has an empty `search_path`. In `public`, anon can execute only `ping()`. The four new public functions, and the replaced `create_invite` and `redeem_invite`, can be executed by service_role only. `app.child_for_owner` can be executed by nobody but its owner. |
| `verify_jwt = false` | The three new functions use `authedPost`: the session is checked by Auth, the actor comes from the session, and bodies are strict at both levels (`consent` too). Wrong types go to the database as null, so its fixed order decides the code. No logging. |
| Who may create | `create_managed_profile` uses `group_of` (consent and age gate), then owner or caregiver only. The kind is decided on the server from the date of birth in India. The consent text version must exist for that kind, and the method must match the kind. The profile and consent row are written in one transaction. |
| Who reads a waiting child | Checked: the owner 1, the creating caregiver 1, a member 0. A managed adult with live consent is visible to the family. After a handover the profile follows the new account's own consent, and the creator's right ends (`case when p_account is not null`). |
| Approve and decline | Owner only (a member gets `forbidden`). A child only: declining a managed adult gives `invalid_target`, and a profile with an account is refused. Decline deletes the consent row, then the profile, and writes nothing else (S3-Q1). |
| Handover at create | The profile must be in the actor's family with no account (`handover_invalid`, one code for all three cases), and its date of birth must be 18 or over in India (`under_18`). Then the L5 limits apply. |
| Handover at redeem | The profile row is locked; `handover_invalid` and then `under_18` are checked before anything is written. `join` and `handover` entries are written with ids only. A second handover invite for the same profile fails with `handover_invalid` once the first is used. |

## Handover: is it materially worse than an ordinary invite?

**Yes, for the one person whose profile is handed over. It does not increase the risk to anyone else.** Evidence from the scratch database:
1. A caregiver creates a managed adult. The owner makes a handover invite for them.
2. A different Google account (the "interceptor") redeems it.
3. Before FS-1, `get_about_you` returns the saved name and date of birth.
4. FS-1 shows that date, so the interceptor confirms it: `saved`.
5. The interceptor calls `withdraw_my_consent()`. Afterwards the profile is visible to **nobody**: the owner 0, the creating caregiver 0, a
   member 0. The caregiver's `managed_adult` consent row is still live. The interceptor's membership is hidden from the owner too, so the
   owner can't see them in the member list; Activity shows `invite`, `join`, `handover`.

Compared with an ordinary intercepted invite:
- **Same:** reading the family's profiles (R8: everyone sees everyone).
- **Worse:**
  - The interceptor becomes the subject of the record. They can see it even if the caregiver's consent was withdrawn.
  - They can hide it from the whole family, owner included. Only a database admin can recover it.
  - From slice 4 on, they will act as the data subject over that person's documents.

The team lead's reasons for keeping S3-Q3 still hold: no lockout for older people who mistype, and the owner sees every join. I have recorded
the risk as **R13 (Medium)** in `docs/security/THREAT_MODEL.md`. Two proposals that avoid a typed-date check:
1. **Bind a handover invite to an email.** The owner enters the person's Google email when making a handover invite, and `prepare-invite`
   (which already reads the verified email from Google's ID token) refuses any other email. Nothing is typed by the older person. The cost is
   that the owner must know the address.
2. **"Undo handover" for the owner, before slice 4 adds documents.** It detaches the account and returns the profile to its caregiver, with
   the managed consent unchanged. Slice 4's remove and account-deletion stories must also detach, not delete, a handed-over profile.

## Findings

### L10 (Low): no limit on creating managed profiles

`20261220130000_slice3_managed_people.sql:41-95`, `create-profile/index.ts`. Any caregiver, or a stolen caregiver session, can create profiles
without limit, filling the database and the activity screens. This is the same class as L5.

Fix: reuse the account-keyed counter `sha256('create_profile:' || p_actor)`, at 20 an hour, plus a cap per family (proposal: 50 profiles
without an account). Errors `rate_limited` (429) and `too_many_profiles` (409). Team lead to confirm the values; I will record them as F12
was.

### L11 (Low): `app.managed_profile_visible` answers for any profile id

`20261220130000_slice3_managed_people.sql:10-28`. `authenticated` can execute it, and it takes the profile id, account, creator and approval
time as arguments. For any profile id in any family, it says whether a live managed-adult or parental consent exists. It cannot be reached
today (`app` is not exposed through the API), but it is the same pattern as L8.

Fix, together with L8: let the helper read the row itself and check the family.
```sql
create function app.managed_profile_visible(p_profile uuid) ... as $$
  select exists (select 1 from public.profiles p where p.id = p_profile and p.group_id = (select app.my_group_id()) and (...same rule...))
$$;
```
The policy then becomes `using (group_id = (select app.my_group_id()) and app.managed_profile_visible(id))`.

### Informational

- **I8: a caregiver can skip the owner's approval for a child.** The date of birth decides the kind, so typing an adult date for a child
  avoids the approval and the parental consent. No activity entry is written when a profile is created. This is self-declaration, as the age
  gate itself is; recorded as **R14 (Low)**. If the team lead wants the owner told, an `edit` entry with `profile_id` on creation would use an
  existing action word.
- **I9: approve and decline at the same time.** Neither locks the profile (`app.child_for_owner` is `stable`), so both can succeed and the
  child ends up deleted. Only the owner can do either, so this is harmless.
- **I10: an existence probe inside the family.** Within one family, `forbidden` (the profile exists) and `not_found` (it does not) let a
  member test whether a profile id they cannot see exists. Ids are random and only appear in `handover` entries. Accept.
- **I11: future handover of orphaned profiles (slice 4).** A profile whose account is deleted keeps its row with `account_id` null (STORY-056
  AC2). It would then pass the handover check and could be handed to someone else. No path deletes an account that way today; slice 4's
  account deletion must delete or tombstone the own profile.
- **I12: stale comment.** The comment at `20261220140000_slice3_handover.sql:6-7` still says the founder's profile is detached; after M2 it is
  deleted.
- **I13: status fallback.** If the `managed_profile_status` call fails, `create-profile` answers `active` for a waiting child. This is a
  display issue only, because approval is enforced on the server; prefer 500.

## The `qr` dependency (pre-review; it has not landed on `int/s3` yet)

I checked `qr@0.7.2` from the npm registry on 20 Dec 2026. The tarball was downloaded into an isolated scratch folder and nothing was run.

| Check | Result |
| --- | --- |
| Licence | `(MIT OR Apache-2.0)`; `LICENSE` and `LICENSE-MIT` are in the tarball. `scripts/ci/check-licenses.mjs` parses OR expressions, so it passes. |
| Install scripts | None (no `preinstall`, `install` or `postinstall`; only test and build scripts, which are not run on install). |
| Dependencies | None (no dependencies, optional or peer dependencies). |
| Publisher and provenance | Published 28 Sep 2026 through npm trusted publishing (GitHub Actions OIDC, approver paulmillr), with an SLSA v1 provenance attestation. Integrity `sha512-yovYRuacJBJkG9fWSwcB2bKZhr58c04DpOXguDU+rAAoJZdi6/J3DtlomkKqdd1MutIptIK+kigWmT7LKz8y7A==` (my own SHA-512 of the tarball matches). |
| What gets bundled | 13 files, 539 KB unpacked: `index.js` (encoder, 44 KB, "self-contained (no imports)"), `decode.js` (148 KB) and `dom.js` (49 KB, camera helpers), plus `src/*.ts`. With `"sideEffects": false` and ES modules, importing only `qr` bundles `index.js` alone. |
| Code scan | In all three `.js` files, no `fetch`, `XMLHttpRequest`, `WebSocket`, `eval`, `new Function`, `process.env`, `localStorage` or cookie access. The one match is `fetch('/qr.gif')` in a doc comment in `dom.js`. |

When the PR lands, I will check:
1. `package.json` pins exactly `"qr": "0.7.2"` (no `^`), and `pnpm-lock.yaml` has the integrity above.
2. The app imports only `qr` (the encoder), never `qr/decode.js` or `qr/dom.js`. The bundle report shows no `decode`/`dom` code.
3. MIT notices: web builds keep `/*! ... */` comments by default. For the Android (Metro/Hermes) build, add `qr` to the app's third-party
   notices if it has a list.
4. CI's `pnpm audit` and licence jobs stay green.
5. The QR screen shows a bearer secret. Its screen is not yet in `SECURE_SCREENS` (`apps/mobile/src/secure-screens.ts`), so decide whether
   to add it. Showing the code to another person is the point, so this is a team-lead/design call.

## Requested follow-ups

| Owner | Item |
| --- | --- |
| team lead | R13: decide on the email-bound handover invite and the "undo handover" action. L10 values. Whether I8 needs an activity entry |
| backend-engineer | L10, L11 (with L8), I12, I13. H1 and M2 from the PR 3 review |
| slice 4 owners | R13 point 2 (remove and delete detach a handed-over profile). I11 |
| react-developer | `qr` pin, import path and notices (pre-review above). FLAG_SECURE question on the QR screen |
