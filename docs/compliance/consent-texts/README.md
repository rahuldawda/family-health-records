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

3. Put the new string in `packages/core/src/consent-versions.ts` (`CONSENT_VERSIONS`) and publish it: on a hosted database the owner runs `node backend/supabase/scripts/publish-consent-texts.ts` (dry run) and then `--apply` (it checks hash, format, placeholders, catalogue equality and that the file is committed, then inserts idempotently). `--apply` also refuses a version that has no committed compliance sign-off line in `docs/compliance/consent-signoffs.txt`; a migration is used only for a text that must exist on every database (the disclaimer did). Local and CI databases get versions from `backend/supabase/seed.sql`. Never remove an old row.
4. Make the catalogue equal to the file.
5. Once any person has agreed to a version, that file is never edited and never deleted. A change is a new file. While a version has no placeholder in it, an older one may stay in this folder.
6. A version that still contains a placeholder (a bracketed OPEN marker) must never be published to `consent_text_versions` for real use. The release gate test fails on any such file in this folder, on purpose. Replace the draft file instead of keeping both.

People are asked to agree again before a change that affects what we keep or who can see it (OD-032). The privacy text says so. Building it is STORY-110, and it must be built before the text is published. Such a change always needs a new text version, and the change must not apply to a person's data until that person has agreed.

## When each promise becomes true

The texts describe the finished product, and several of their sentences are not true yet. No real person may agree until every row below is closed: the promise is built, or the sentence is reworded and published as a new version. `publish-consent-texts.ts --apply` refuses a version without a compliance sign-off (`docs/compliance/consent-signoffs.txt`), and the compliance-reviewer signs only then. The release test checks two of these promises (download and deletion); it is not enough on its own.

State read on main on 23 Dec 2026.

| Text key | Promise | State | Story |
| --- | --- | --- | --- |
| `policy.changes.body` | Agree again before a change (OD-032) | Not built | STORY-110 |
| `privacy.complainBody`, `policy.who.body`, `policy.choices.complain`, `deleteAccount.ask` | The administrator's name and email are shown in the app (OD-029) | Not built | STORY-109 |
| `policy.what.p3` | Blank, graph and summary pages are removed | Not true: removal thresholds are not set | STORY-007 |
| `consent.what.b3`, `policy.what.p4` | Test results are read from reports | Not on main | STORY-108 |
| `consent.where.noAi.body` | Gemini Nano helps on some phones | Not built (v1.1) | STORY-019 |
| `consent.where.backup.body`, `policy.keep.p2` | Trash for 30 days | No delete or Trash in the app | STORY-081 |
| `consent.where.phone.body` | A locked copy of your own records | Only emergency cards | STORY-079 |
| `consent.what.b2`, `policy.what.p5`, `policy.family.body`, `consent.family.body` | Medicines and insurance | Not built, apart from emergency-card medicines | STORY-052 to 055 |
| `consent.what.why`, `policy.what.why` | Show results to a doctor | No Doctor Mode or visit summary | STORY-029 to 032 |
| `policy.choices.c1` | See or download everything | Download lacks consent records, page text, picture link | STORY-087 |
| `policy.choices.c2`, `consent.role.member.meaning` | Correct anything; members change their own | Emergency card only; values in PR 125 | STORY-059, 014 |
| `consent.where.backup.body`, `policy.keep.p4` | Nightly backup kept 7 days | Job skipped: settings missing | STORY-098 |
| `policy.keep.p3` | Unfinished sign-ins removed after 24 hours | Daily job: can take about 48 hours | STORY-091 |
| `policy.keep.p5` | Activity record kept 12 months | Built | STORY-070 |
| `policy.keep.p6`, `deleteAccount.kept` | Deletion record holds only dates and a number, 12 months | Also holds the channel; marker with account id (DATA_INVENTORY row 30); purge in migration `20261222090000` | STORY-088 |
| `deleteAccount.body`, `deleteAccount.told`, `policy.keep.p1`, `consent.family.withdraw`, `policy.choices.c3` | Delete in the app, 7 days to change your mind, gone in 30 days | Built; needs the marker secrets and lifecycle rule on the hosted project | STORY-088 |
| `deleteAccount.b4` | Your family will see that you have left | The person disappears; no notice | STORY-088 |
| `policy.children.adult` | A managed adult has heard these texts | The caregiver reads the managed script | STORY-064 |
| `consent.family.leave` | The Activity list shows who looked | Screen built; story finishes in PR 113 | STORY-071 |
| `consent.where.regions` | Files kept in Europe | Owner set-up | OD-030 |
| `consent.managed.withdraw`, `consent.parental.withdraw` | Profile hidden and information deleted on withdrawal | Built; these two texts still hold placeholders | STORY-101 |

If a feature slips, replace the sentence with wording that is true and publish a new version before anyone agrees.

## Status of the drafts

The privacy and family texts have no placeholder but are not signed off (table above). `managed-985a8bdb.md` and `parental-2ce4c48d.md` still hold placeholders, so they cannot be published.
