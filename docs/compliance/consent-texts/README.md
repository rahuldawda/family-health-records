# Consent texts (exact words shown to people)

Owner: compliance-reviewer. Draft of 19 Dec 2026. This is compliance guidance, not legal advice. A qualified Indian privacy lawyer must review these texts before friends' families are invited or any public release.

Every file here is the exact text a person saw when they agreed. `consent_records.text_version` points at one of them, so "what did this person see on that day" can always be answered (DPDP Act s.6(10), our reading; CONSENT.md section 6). One exception: the line with the number of people (`consent.family.count_*`) shows only to a person who joins with an invite, not to a member who agrees again.

## Versions

| `consent_records.kind` | `text_version` | Screens that show it |
| --- | --- | --- |
| `privacy_notice` | `privacy-<8 hex>` | CN-1 "What we keep" and CN-3 "Where your data lives" (the screens before Google), the public page `/privacy`, the delete-account page, Settings > Your privacy |
| `family_visibility` | `family-<8 hex>` | CN-2 "Your family can see this" (the one with the tick box) |
| `managed_adult` | `managed-<8 hex>` | FS-6: the caregiver reads it aloud to a managed adult (C2, C3, C4, C6 in one script); keys `consent.managed.*` |
| `parental` | `parental-<8 hex>` | FS-4 / C10: the parent's two ticks for a child profile; keys `consent.parental.*` |

The managed and parental texts (`consent.managed.*`, `consent.parental.*`; `{{name}}` is the person's name) need counsel review. Publish them with `--kinds all`. Seed rows go in `backend/supabase/seed.sql` only, never a migration.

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

3. Put the new string in `packages/core/src/consent-versions.ts` (`CONSENT_VERSIONS`) and publish it: on a hosted database the owner runs `node backend/supabase/scripts/publish-consent-texts.ts` (dry run) and then `--apply` (it checks hash, format, placeholders, catalogue equality and that the file is committed, then inserts idempotently). `--apply` also refuses a version that has no committed compliance sign-off line in `docs/compliance/consent-signoffs.txt`; a migration is used only for a text that must exist on every database (the disclaimer did). Local and CI databases get versions from `backend/supabase/seed.sql`. Never remove an old row.
4. Make the catalogue equal to the file.
5. Once any person has agreed to a version, that file is never edited and never deleted. A change is a new file. While a version has no placeholder in it, an older one may stay in this folder.
6. A version that still contains a placeholder (a bracketed OPEN marker) must never be published to `consent_text_versions` for real use. The release gate test fails on any such file in this folder, on purpose. Replace the draft file instead of keeping both.

People are asked to agree again before a change that affects what we keep or who can see it (OD-032). The privacy text says so. Building it is STORY-110, and it must be built before the text is published. Such a change always needs a new text version, and the change must not apply to a person's data until that person has agreed.

## When each promise becomes true

The four conditions of 25 Dec 2026 (auto-accept live, contact values set, hosted set-up checked, test amendment applied) are met since 1 Jan 2027. Every sentence was then checked against the app
(`../SENTENCE_CHECK_2027-01-01.md`), and the versions here hold the corrected words. The fixes F1 to F4 of that page reach `main` in the same pull request as the sign-off lines (`../consent-signoffs.txt`). The texts are true in full once that `main` is deployed. No real person may agree before that, or before the texts are published (`../../PROD_SETUP.md` 13a).

One purpose is stated that the app only partly helps with: "show them to a doctor" (there is no Doctor Mode; the person shows their own screen). The sentence about Indian law in `consent.parental.body` is gone (OD-048).

## Status of the drafts

No file holds a placeholder. The owner approved the words on 25 Dec 2026 (OD-045) and the changed ones on 1 Jan 2027 (OD-048, OD-049, OD-051). All four are signed off (1 Jan 2027, `../consent-signoffs.txt`). Nobody had agreed to the versions of 25 Dec (nothing was published for real use), so their files were replaced; they are in git history. The same holds for `privacy-5a0eaba0` and `family-dfeb4538` of 1 Jan 2027, in which one more sentence each was corrected (OD-051).
