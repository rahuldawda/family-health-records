# Consent texts (exact words shown to people)

Owner: compliance-reviewer. Draft of 19 Dec 2026. This is compliance guidance, not legal advice. A qualified Indian privacy lawyer must review these texts before friends' families are invited or any public release.

Every file here is the exact text a person saw when they agreed. `consent_records.text_version` points at one of them, so "what did this person see on that day" can always be answered (DPDP Act s.6(10), our reading; CONSENT.md section 6).

## Versions

| `consent_records.kind` | `text_version` | Screens that show it |
| --- | --- | --- |
| `privacy_notice` | `privacy-<8 hex>` | CN-1 "What we keep" and CN-3 "Where your data lives" (the screens before Google), the public page `/privacy`, the delete-account page, Settings > Your privacy |
| `family_visibility` | `family-<8 hex>` | CN-2 "Your family can see this" (the one with the tick box) |
| `managed_adult` | `managed-<8 hex>` | FS-6: the caregiver reads it aloud to a managed adult (C2, C3, C4, C6 in one script); keys `consent.managed.*` |
| `parental` | `parental-<8 hex>` | FS-4 / C10: the parent's two ticks for a child profile; keys `consent.parental.*` |

Slice 3 drafts (20 Dec 2026): `managed-985a8bdb` and `parental-2ce4c48d`. Both contain `[OPEN: ...]` placeholders (grievance contact, bucket regions), so the release gate fails on them on purpose, and both need counsel review. They are not yet in `CONSENT_VERSIONS` or the catalogue: the catalogue key checker fails on unused keys, so the frontend adds the `consent.managed.*` and `consent.parental.*` keys (string equal to the file, `{{name}}` is the person's name) in the PR that uses them. Seed rows go in `backend/supabase/seed.sql` only, never a migration, until the placeholders are filled.

The disclaimer (CN-4, STORY-090) is an acknowledgement, not a consent record, and has its own catalogue text. It is not in these files.

## File format

- File name: `<label>-<hash>.md`, label `privacy` or `family`.
- Encoding: UTF-8, ASCII characters only, LF line ends, no BOM, one final newline. Do not let an editor reformat the file: one changed byte means a new hash.
- Body: a list of entries. Each entry is a line `## <catalogue key>`, then one line with the exact string, then a blank line. The key is the key in `packages/i18n/locales/en/*.json` written with dots (`consent.what.b1` is `consent.what` > `b1` in `consent.json`; `policy.*` is `policy.json`; `deleteAccount.*` is in `policy.json`; `privacy.complainBody` is in `consent.json`).
- The string in the catalogue must equal the string in the file, character for character, including `{{count}}` markers. Catalogue keys not listed here (button labels, "Step {{n}} of 4", page titles, the disclaimer) are not part of the consent texts.
- The file holds no header, date or hash of its own, because the hash is computed over the whole file. Provenance lives in git history and in this README.

## How the hash is computed

The version string is `<label>-` plus the first 8 hex digits of the SHA-256 of the file's bytes:

    sha256sum docs/compliance/consent-texts/<label>-<hash>.md | cut -c1-8

CI check (already written, `ops/test/STORY-091.release-texts.test.ts`): for every version in `CONSENT_VERSIONS` the file `<version>.md` exists and its SHA-256 prefix equals the hex part. A catalogue-equals-file check is recommended (parse the entries as described above and compare with the catalogue); it is not written yet.

## How to change a text

1. Edit the file in place (for example to fill a placeholder).
2. Compute the new hash and rename the file:

        f=docs/compliance/consent-texts/privacy-OLD.md
        h=$(sha256sum "$f" | cut -c1-8)
        git mv "$f" docs/compliance/consent-texts/privacy-$h.md

3. Put the new string in `packages/core/src/consent-versions.ts` (`CONSENT_VERSIONS`) and publish it: on a hosted database the owner runs `node backend/supabase/scripts/publish-consent-texts.ts` (dry run) and then `--apply` (it checks hash, format, placeholders, catalogue equality and that the file is committed, then inserts idempotently); a migration is used only for a text that must exist on every database (the disclaimer did). Local and CI databases get versions from `backend/supabase/seed.sql`. Never remove an old row.
4. Make the catalogue equal to the file.
5. Once any person has agreed to a version, that file is never edited and never deleted. A change is a new file. While a version has no placeholder in it, an older one may stay in this folder.
6. A version that still contains a placeholder (a bracketed OPEN marker) must never be published to `consent_text_versions` for real use. The release gate test fails on any such file in this folder, on purpose. Replace the draft file instead of keeping both.

Whether people must agree again after a new version is not decided (SLICE2_ACCEPTANCE.md, "Re-consent after a new policy version"). Until it is, the app must not tell people it will ask again (see the placeholder about changes in the privacy file).

## When each promise becomes true

The texts describe the finished product on purpose, so one version can serve from the first real consent (a re-worded text is a new version and every earlier consent would point at the older words). Until the features exist, some sentences are not yet true. The team lead's release gate must stop any real person agreeing until they are built.

| Text key | Promise | Built by |
| --- | --- | --- |
| `consent.family.withdraw`, `policy.choices.c3` | Delete or withdraw in the app, one tap | STORY-088 |
| `policy.choices.c1` | See or download everything we keep about you | STORY-087 |
| `deleteAccount.body`, `deleteAccount.told`, `policy.keep.p1` | 7 days to change your mind; the app shows the completion date | STORY-088 |
| `consent.where.backup.body`, `policy.keep.p4` | Nightly backup kept 7 days; Trash 30 days | backup and trash jobs |
| `policy.keep.p3` | Sign-ins that never join removed after 24 hours | `remove-orphan-auth-users` |
| `policy.keep.p5` | Activity record kept 12 months | activity-log purge |
| `policy.who.body`, `policy.complain`, `privacy.complainBody`, `deleteAccount.ask` | The app administrator's name and email are shown on the Privacy page and in Settings, Your privacy (OD-029; public build values, not in git) | not built: follow-up story |
| `policy.changes.body` | The app tells people and asks them to agree again before a change that affects what we keep or who can see it (OD-032) | not built: follow-up story |
| `policy.keep.p6` | Deletion record removed 12 months after it completes (OD-031) | migration `20261222090000` |
| `consent.managed.withdraw`, `consent.parental.withdraw` | Profile hidden and information deleted when consent is withdrawn | owner removes by hand until STORY-088 (team lead decision, 20 Dec 2026); the release gate must cover the gap |

If the gate is dropped, or a feature slips, replace the sentence with wording that is true today and publish a new version before anyone agrees.

## Status of the drafts in this commit

Both files are drafts with placeholders (privacy only; the family text has none). The version strings in this commit are therefore temporary: they change when the privacy file is edited. The lead's list of open items is in the commit report, not in this folder.
