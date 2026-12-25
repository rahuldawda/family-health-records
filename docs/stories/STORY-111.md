# STORY-111: Install guide for the family

- **Role:** a parent who gets a link on WhatsApp and has never installed an app outside the Play Store; the relative who helps them by phone.
- **Goal:** install the app, join the family and update later by following short written steps.
- **Reason:** release gate G22 "Install guide present for the release"; ADR-009: the guide "covers it in plain words with screenshots"; TEAM_LEAD.md delivery order 10.
- **Linked:** REQ-036, REQ-025; ADR-009; STORY-089 (release and update check), STORY-067 (joining), `docs/compliance/STORE_CHECKLIST.md` A5.
- **Slice:** 10 (release), proposed; the team lead places it. The words and the app name (OD-043) are in the guide. The web address and the pictures come last. The pictures show the finished app on an emulator: the release run checks that they are there, so they cannot come from its APK. **Release:** v1.
- **Size:** one PR: one guide in English, its pictures, and a check that keeps it complete.

## Acceptance criteria
Checked by `ops/test/STORY-111.install-guide.test.ts` (unit, reads the guide), unless another test is named.
1. **Complete. Given** the guide, **then** it has these parts in this order: what you need; download and install; join your family; if something does not work; update later; and where to ask for help.
2. **Download. Given** the download step, **then** its only download link is the project's GitHub Releases page over `https`, and the step says to use only that link.
3. **The phone's warning. Given** the install step, **then** it explains in plain words that Android asks once for permission to install from this browser, what to press, and how to switch the permission off again afterwards.
4. **Joining. Given** the join step, **then** it says that an invite is needed, that it works once and for 7 days (STORY-066), and that sign-in uses the person's own Google account.
5. **Updating. Given** the update step, **then** it says that "Update available" appears in the app, that installing the new version keeps the person signed in and their data, and that they should not uninstall first.
6. **No app for iPhone. Given** the guide, **then** it says there is no iPhone app yet and gives the web address.
7. **No leftovers. Given** a release run (`FHR_RELEASE_GATES=1`), **then** the guide has no placeholder, and the app name in it equals the name in `apps/mobile/app.config.ts`. In a PR run this check is reported as skipped.
8. **Pictures. Given** each picture, **then** the file exists in the repository, has alternative text, and the step beside it can be followed without it. Pictures show invented names only; the reviewer checks that by eye.
9. **Easy to follow. Given** each numbered step, **then** it holds one action and at most 25 words.

## Edge cases
- Empty: not applicable.
- Error: "App not installed", "blocked" and "not enough space" each have one plain action in "If something does not work".
- Offline: the guide says that a connection is needed for download, joining and saving.
- Permissions: the same guide for every role.
- Older user: real text, not text inside pictures; it can be printed.
- Doctor: not needed.
- Wording differs by phone maker: the guide says so. The exact Android words are UNVERIFIED until someone follows the guide on a family phone; that manual check is part of G22.

## Out of scope
A video, Hindi (v1.1), Play Store steps, and any change to the app.

## Still open (25 Dec 2026)
The app name is answered: "Family Health Records" (OD-043).

| What | Who | Needed for |
| --- | --- | --- |
| The web address | Owner: Cloudflare shows it when the project is made (`docs/OWNER_RELEASE_SETUP.md`, part 1). It is not a secret; the team writes it into the guide | AC6, AC7 |
| Pictures of the finished app, with invented names only | Team, on an emulator, before the release run | AC7, AC8 |
| Part 3, step 2 says that the invite "opens in your web browser". With the App Link on (STORY-067 AC10) and the app installed in part 2, the link opens the app, and steps 14 to 16 are not needed | Team: new words before the release that turns the App Link on | A correct guide; no criterion names it |
| Following the guide once on a family phone, and noting the exact Android words | Owner or a relative, by hand | G22; no criterion of this story |

## Questions for the team lead
Neither is a question for the owner. The guide is built as recommended in both; the team lead's confirmation is missing.
- **IG-Q1 Which way of installing?** ADR-009 says "allow installs from this browser". STORE_CHECKLIST.md A5 says that the guide describes the Android Developer Console invitation. The second needs an account that the owner may choose not to create (PROD_SETUP.md step 11, optional). A) browser. B) console invitation. Recommendation: A, which works without the account. AC3 is written for A.
- **IG-Q2 Where does the guide live?** A) a file in the repository, `docs/INSTALL_GUIDE.md`, linked from the release notes. B) a public page of the web app, easier to open from WhatsApp. No document asks for B. Recommendation: A now.
