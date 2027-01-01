# Every sentence of the four consent texts, checked against the app (1 Jan 2027)

Owner of this page: compliance-reviewer. This is compliance guidance, not legal advice. No lawyer has read the texts.

**What was read:** `privacy-ccac321e`, `family-0f3fc767`, `managed-7fd51e33`, `parental-a8bb4b97` and the screen lines of OD-045, against the code of this branch (`main` at 83e94a4e plus documents).
**How:** by reading code, migrations, jobs and existing tests. No new test was run for this page, and nothing was looked at on the hosted project except what the owner confirmed (private storage, test mail, 1 Jan 2027).
**Tried against each sentence:** owner, caregiver, member, viewer; a managed adult; a child; the last member; offline; exports and saved copies; backups; server logs; the Trash; photo or PDF; Calm.

Verdicts: **true**; **part** (true for some people or cases only); **not true**; **approved** (not right today, the owner approved new words on 1 Jan 2027, see `TEXT_CHANGES_FOR_OWNER.md`); **by hand** (a promise a person keeps, no code can make it true).
Migrations are named by their number, in `backend/supabase/migrations/`. "P1" and so on point to the proposals below.

## The owner's answer and what was built
Owner, 1 Jan 2027: "I approve all 12 sentences, and yes, leave them out" (OD-049). P1 to P12 are in the versions `privacy-5a0eaba0`, `family-dfeb4538`, `managed-086e0dea`, `parental-fab506db`, on the screen Delete your account (P12) and in `TEXT_CHANGES_FOR_OWNER.md`, part D. Later the same day two sentences were corrected (part E there, OD-051): the versions are now `privacy-6ea4c30d` and `family-2de4dd76`.
The tables below are the check of the **old** texts, as it was done. They were not rewritten. A verdict with "P" or "approved" is answered by the new words; one with "F" waits for its fix.

## The proposals, all approved

### Needed: not right today

| No. | Key (text) | Old words | New words | Why | Could the app be made true instead? |
| --- | --- | --- | --- | --- | --- |
| P1 | `consent.managed.withdraw` (managed) | The profile is then hidden from the family and the information is deleted. | The profile is then hidden from the family, except from the owner and the person who added it, and the information is deleted. Copies that someone in the family saved earlier are outside this app. We cannot remove them: ask that person to delete them. | The owner and the person who added the profile can still read it until it is deleted (7 to 23 days): `app.managed_profile_visible`, 20261220130000:12. Saved copies: same gap as `policy.keep.p1` | First part yes, with a change of the database rules that STORY-101 (see and undo) also depends on. Not advised now. Saved copies: no |
| P1 | `consent.parental.withdraw` (parental) | {{name}}'s page is then hidden from the family and the information is deleted. | {{name}}'s page is then hidden from the family, except from the owner and the person who added it, and the information is deleted. Copies that someone in the family saved earlier are outside this app. We cannot remove them: ask that person to delete them. | Same | Same |
| P2 | `policy.children.body` (privacy) | A child has a profile only, managed by a parent or legal guardian who is an adult in the family. | A child has a profile only, added by a parent or legal guardian who is an adult in the family. | When that parent leaves, is removed or deletes the account, the child's profile stays and nobody is its manager (20261221050000:68; `managed_by` is `on delete set null`) | Yes, by forcing a handover first. Not advised: a hurdle before leaving |
| P3 | `policy.children.adult` (privacy), new last sentence | (nothing) | A child's profile stays when the child turns 18, until they take it over or ask us to remove it. | The sentence before says an adult's profile is kept "only after that adult has heard". Nothing happens by itself on the 18th birthday (STORY-092) | Yes, a new feature |
| P4 | `policy.keep.p3` (privacy), last sentence | No account, profile or record is stored before you agree and join. | Signing in alone does not add you to a family and makes no profile. (Changed by the team lead before the owner saw it; our first words were "makes no account, profile or record about you", which the sign-in notes of P6 contradict) | A person invited to take over their own profile already has a profile and reports here | No |
| P5 | `policy.what.never` (privacy), last sentence | No analytics company and no advertising company gets any data from this app. | No analytics service and no advertising service gets any data from this app. | Google, used for sign-in, is also an advertising company and learns of the sign-in. `policy.helpers.body` names Google | No |
| P6 | `policy.keep.p7` (privacy), new sentence at the end, after the approved one about invites | (nothing) | When you sign in and while you use the app, our sign-in system notes the time, your internet address and your kind of phone or browser. We delete these notes with your account at the latest. | Supabase Auth writes `auth.audit_log_entries` (email, name, internet address) in our own database, so "the companies keep their own logs" does not cover it. Nothing removes the rows of a live user; `purge_account` does (20261222095000:58). The kind of phone or browser is in `auth.sessions`: known from Supabase Auth, **not checked on the hosted project** | Partly: a nightly job could delete rows older than, say, 90 days. The sentence is needed anyway |
| P7 | `consent.family.count_one`, `consent.family.count_other` (family) | Your family has {{count}} person. / Your family has {{count}} people. | {{count}} person in your family can sign in to this app. / {{count}} people in your family can sign in to this app. | The number counts people with a sign-in only (`member_count`, 20261219130100:279), not children and adults without a phone. It should tell the reader who will see the reports | Yes, by counting everyone, but the number would then not say who can look |
| P8 | `deleteAccount.ask` (privacy), first sentence and the reply | To ask for deletion, write to the app administrator (the person who runs this app; the contact name and email are on the Privacy page and in Settings, Your privacy). We reply in 7 days. | To ask for deletion, open Settings, Your privacy, Delete my account, in the app or on this website. If you cannot sign in, write to the app administrator (the person who runs this app; the contact name and email are on the Privacy page and in Settings, Your privacy). We reply in 7 days and tell you the date by which everything will be gone. | The app and the website do it themselves; the page names only the slow way. A request by mail shows no date on a screen | No |
| P8 | `deleteAccount.told` (privacy) | How you are told it is done: when you ask, the app shows you the date by which everything will be gone. We do not send an email. | How you are told it is done: when you ask in the app or on this website, it shows you the date by which everything will be gone. We do not send an email. | Same | No |

### Advised: true today, something is missing

| No. | Key (text) | Old words | New words | Why |
| --- | --- | --- | --- | --- |
| P9 | `consent.where.regions` (privacy) | Where the storage companies keep your files: | Where the storage companies keep your files and backups: | The nightly database copy is at Backblaze in Europe; the text names the place for files only. The rest of the line stays |
| P9 | `consent.managed.where` (managed) | Every night the database is copied, locked with a secret key, and kept for 7 days at Backblaze. | Every night the database is copied, locked with a secret key, and kept for 7 days at Backblaze, outside India, in Europe. | Same fact; this person hears only this text |
| P10 | `policy.who.body` (privacy), new last sentence | (nothing) | If you write to us, we keep your message and our answer until your request is done, and at most 12 months. | The contact mailbox is not in any text and was not in the inventory. The owner must keep this promise by hand. 12 months is our choice, equal to `policy.keep.p6`, not a legal number |
| P11 | `policy.family.body` (privacy), new last sentence | (nothing) | The app administrator runs the database and the file storage, and could open what is kept there. | The text says this only about the email address (`policy.what.p1`). Files and the live database are not locked against the administrator. Today the administrator is in the family, so nobody new can look; it must be said before anyone outside the family joins |
| P12 | Screen Delete your account, in the app and on the web (`delete.json`, new line; not part of a text) | (nothing) | Copies that someone in your family saved earlier, for example the owner's copy of the whole family, are outside this app. We cannot remove them: ask that person to delete them. | The words approved for `policy.keep.p1`, where the person decides |

## Fix the app, keep the words

| No. | Sentence | What is wrong | What it takes |
| --- | --- | --- | --- |
| F1 | `policy.what.p3`: hidden details are removed | Photos inside a PDF keep theirs. **Needs branch `lead/pdf-photo-details`** (fixed there on 1 Jan 2027, not merged when this was written) | That branch, merged before the sign-off |
| F2 | `policy.keep.p3`: name and email gone within 3 days | `invite_claims` holds email, Google name and Google number. The nightly job removes a row only if a sign-in user with that email exists (20261220150000:114). If Google's sign-in to our server never completes, the row stays until someone else opens an invite (20261219130100:313) | A small migration: every night delete claims that expired more than 24 hours ago; one pgTAP test |
| F3 | `consent.where.browser.body`: nothing is saved in this browser | The box for an allergy, condition or medicine has no `autoComplete="off"` (`apps/web/src/emergency/EditEmergencyCard.tsx:204`), so a browser may remember what was typed. All other health boxes have it. Not tried in a browser | One attribute and a test |
| F4 | P1, and withdrawal as such | The owner's copy of the whole family does not leave out a person whose consent is withdrawn (`packages/core/src/export/index.ts` has no such check) | Leave them out, or the family is told of a deletion while a new copy is made. Decided by the owner (OD-049) |

## Privacy text

| Key | Sentence (short) | What makes it true | Tried | Verdict |
| --- | --- | --- | --- | --- |
| `consent.what.title` | What this app keeps about you | heading | | true |
| `consent.what.b1` | name, email, link to the picture | scope `openid email profile`, `apps/web/src/google-redirect.ts:22`; `accounts` | Google number is also kept as the sign-in key: part of "your Google account" | true |
| `consent.what.b2` | details and emergency card | `profiles`, `emergency_cards`; the forms have no other field | managed, child: same forms | true |
| `consent.what.b3` s1 | reports, results from PDFs | `documents`, `lab_values`, 20261220185000 | | true |
| `consent.what.b3` s2 | photos and scans are kept, not read | only the text layer of a PDF is read | scan inside a PDF: no text, not read | true |
| `consent.what.b4` s1 | record of who added, opened, changed, deleted | `activity_log`, 20261220100000:51; `sign-download/index.ts:39` | "opened" is a report's file only; the approved `consent.family.leave` says so | true |
| `consent.what.b4` s2 | what a result was before, who, when, reason | `change_history`, 20261222108000:6 | | true |
| `consent.what.b5` | record of what you agreed to | `consent_records`, 20261219130000:105 | | true |
| `consent.what.why` | why | purpose, nothing else is done with the data | | true |
| `consent.what.promise` s1-3 | no selling, no ads, no training | no advertising, analytics or AI package in the dependencies; the rest by hand | | true |
| `consent.what.adults` | accounts are for 18 or over | `save_about_you` refuses under 18, 20261220120000:89 | the date is what the person types; no proof of age | true |
| `consent.where.title`, `.files.title`, `.db.title`, `.phone.title`, `.browser.title`, `.backup.title`, `.noAi.title` | headings | | | true |
| `consent.where.files.body` s1 | private storage at Cloudflare, later Backblaze | owner checked the bucket is private, 1 Jan 2027 | | true |
| `consent.where.files.body` s2 | random name | `object_key` is a random id, 20261220185000 | | true |
| `consent.where.files.body` s3 | in the app, only the family; 5 minutes | `functions/_shared/storage.ts:36` refuses more than 300 s; row rules on `documents` | the link itself works for anyone who has it for 5 minutes; the administrator: P11 | true |
| `consent.where.db.body` | Supabase, Mumbai | project region, `docs/PROD_SETUP.md` | the encrypted nightly copy is elsewhere: P9 | true |
| `consent.where.phone.body` s1 | locked copy of your card and of people you look after | `my_offline_emergency_cards`, 20261222030000:6; encrypted store; no phone backup (`app.config.ts:59`, `with-data-extraction-rules.ts`) | owner: not everyone's card, only these | true |
| `consent.where.phone.body` s2 | wiped when you sign out | `offline/emergency-store.ts:93-115`, finished at the next start if it fails | offline; server ends the session; "Not now" | true |
| `consent.where.browser.body` s1 | nothing about your records is saved | reads are `no-store`, `apps/web/src/main.tsx:42`; only sign-in tokens, the look and the notice are stored | form memory of the browser: F3. A file the person downloads is their own act | part (F3) |
| `consent.where.browser.body` s2 | gone when you close the page | memory only | same | true after F3 |
| `consent.where.backup.body` s1 | nightly copy, locked, 7 days | `backup.yml:8`, `ops/backup.sh`, rule 5 + 1 days in `ops/setup/backblaze.mjs:27` | the last day depends on Backblaze's daily clean-up | true |
| `consent.where.backup.body` s2 | files are not backed up | the job copies the database only | | true |
| `consent.where.noAi.body` s1-2, `.noAiWeb` s1-2 | read on your phone or in this browser, never sent to an AI company | reading code is in `packages/core`, no outside address; the web page allows its own addresses only | | true |
| `consent.where.regions` | files outside India, in Europe | `backblaze.mjs`; the owner read Cloudflare's place in the bucket's Settings | backups: P9 | true (the owner read "Western Europe", 1 Jan 2027) |
| `policy.updated` | date | changes with the new version | | changes in step 2 |
| `policy.short.title` | heading | | | true |
| `policy.short.s1` | what we keep | as `consent.what.*` | a summary; the longer list follows | true |
| `policy.short.s2` | everyone sees everyone | row rules by family | a child not yet approved and a withdrawn person are seen by fewer: safe side | true |
| `policy.short.s3` s1-2, `.s4` s1-2, `.s5` | no selling, ads, training, AI company; 18 or over | as above | | true |
| `policy.what.title` | heading | | | true |
| `policy.what.p1` s1-4 | Google account data, nothing else | `google-redirect.ts:22` | | true |
| `policy.what.p1` s5 | email not shown to the family | `accounts_select_own`, 20261219130100:73 | owner's copy of the family: holds the owner's own email only | true |
| `policy.what.p1` s6-7 | administrator can see it; name seen by all | database access; family list | | true |
| `policy.what.p2` | name, date of birth, relation | `profiles` | | true |
| `policy.what.p3` s1 | reports you add | `documents` | | true |
| `policy.what.p3` s2 | hidden details, scripts, blank pages removed first | `packages/core/src/extraction/image-clean.ts:12`, `pdf/strip.ts`, `blank.ts`; a failed clean stops the upload | photo: true. Photo in a PDF: F1. A page that cannot be checked stays, and the app says so | part: **needs branch lead/pdf-photo-details** |
| `policy.what.p3` s3-4 | we keep the cleaned copy, not the original | `upload/ports.ts`, web and Android: no other way up | same | true after F1 |
| `policy.what.p4` s1-2 | words, results, unit, range, checked; type, date, lab, doctor | `documents`, `document_pages`, `lab_values`, 20261220185000 | | true |
| `policy.what.p4` s3-4 | sure results go in unchecked, marked Unverified | 20261222110000; mark in `RangeStatus.tsx` of both apps, summary, charts, report page | Calm: the summary card shows it too | true |
| `policy.what.p5` | the emergency card | `emergency_cards` | | true |
| `policy.what.p6` s1-2 | another person's name and number; tell them | the form | the contact person is not told by us | true |
| `policy.what.p7` s1 | who did what, joined, left, role | `activity_log` | downloads are in it too | true |
| `policy.what.p7` s2 | no results, no file names | the table has ids and action words, no text column | | true |
| `policy.what.p7` s3 | separate history | `change_history` | | true |
| `policy.what.p8` | agreement, display choice | `consent_records`, `accounts.ui_mode` | last person chosen was missing | approved |
| `policy.what.p9` s1-2 | app lock, colours: on the device; stays after sign-out | `fhr_applock`, `fhr_appearance`, `fhr.appearance` | | true |
| `policy.what.p9` s3-4 | fingerprint never leaves; only yes or no | the phone's own check returns a result only | | true |
| `policy.what.why` | why | purpose | | true |
| `policy.what.never` s1 | no location, contacts, messages, microphone, advertising ID | three permissions, all else blocked, `app.config.ts:62-63` | one contact person is typed by hand, not read from the phone | true |
| `policy.what.never` s2 | no analytics or advertising company | no such package | Google | **not true**: P5 |
| `policy.family.title` | heading | | | true |
| `policy.family.body` s1-3 | everyone sees; cannot hide; roles decide changes | row rules; `app.can_write_profile`, 20261220185000:133 | viewer, member; administrator: P11 | true |
| `policy.family.body` s4-5 | no list of corrections; all can read old results and reasons | `change_history_select_visible`, 20261222108000:28 | | true |
| `policy.where.title`, `policy.keep.title` | headings | | | true |
| `policy.keep.p1` s1 | gone within 30 days, backups included | delete by day 23, `purge.yml:7`, `purge_account` 20261222095000; backups 7 days | schedule switched off by GitHub: `ops/watchdog/worker.ts` turns it on again and warns | true |
| `policy.keep.p1` s2 | 7 days to change your mind | 20261221160000, 20261222106100 | | true |
| `policy.keep.p1` new s3 | saved copies | the owner's copy and downloads | | approved |
| `policy.keep.p2` s1-4 | no deleting in the app; administrator removes it; 7 and 30 days | `docs/ops/REMOVAL.md` | wrong person's chart; child; managed adult | by hand |
| `policy.keep.p2` s5-6 | one result stays printed; whole report | `REMOVAL.md` | | true |
| `policy.keep.p3` s1 | name and email removed within 3 days | `remove_orphan_auth_users`, 20261220150000:107 | sign-in broken off half-way: F2 | part (F2) |
| `policy.keep.p3` s2 | no account, profile or record before you join | | person taking over a profile | **not true** for them: P4 |
| `policy.keep.p4` s1 | invite works 7 days | 20261220110000:154 | | true |
| `policy.keep.p4` s2 | backups 7 days | as above | | true |
| `policy.keep.p5` s1 | opened: 12 months | `purge_activity_log`, 20261221125200:17 | | true |
| `policy.keep.p5` s2-3 | corrections as long as the person | deletes with the profile, 20261222108000 | | true |
| `policy.keep.p5` s4 | erased on removal; who and when stays | `erase_change_entry`, 20261222108000:53 | | true |
| `policy.keep.p5` s5 | your entry stays without your name | actor set to null | | true |
| `policy.keep.p6` s1-2 | short record, 12 months | `deletion_requests`, 20261221160000:13, 20261222090000 | | true |
| `policy.keep.p6` s3 | small file, about 30 days | `tombstones/` rule 30 + 1 days, `backblaze.mjs:28` | | true |
| `policy.keep.p6` s4-5 | own agreement deleted; others' stay without name | 20261222095000:50-53 | | true |
| `policy.keep.p7` s1-2 | companies keep security logs; we cannot delete them | the companies' own logs; "we do not read them" is by hand | sign-in records in our own database: P6 | true, incomplete |
| `policy.keep.p7` new s3 | invite address, scrambled, 2 days | inventory row 36 | | approved |
| `policy.helpers.title` | heading | | | true |
| `policy.helpers.body` s1 | the five companies | `ops/`, workflows, sign-in | | true |
| `policy.helpers.body` new s2 | monthly test | `restore-test` workflow, inventory row 39 | | approved |
| `policy.helpers.body` s3 | standard terms | no own contract exists | | true |
| `policy.helpers.body` s4-6 | update check at GitHub, address seen, nothing sent | `apps/mobile/src/update/useUpdateCheck.ts:15` | before sign-in | true |
| `policy.choices.title` | heading | | | true |
| `policy.choices.c1` s1-4 | download; corrections; owner's copy; ask for the rest | `packages/core/src/export/index.ts` | viewer can download too; offline: refused with a message | true |
| `policy.choices.c2` s1 | correct anything wrong | | viewer cannot | approved |
| `policy.choices.c2` s2 | write for the rest | contact | | by hand |
| `policy.choices.c3` s1-2 | withdraw or delete; means leaving | `withdraw_my_consent`, 20261222106100:106 | | true |
| `policy.choices.c3` s3-4 | owner, people looked after | 20261222106100:86-90 | caregiver is not stopped | approved |
| `policy.choices.complain` s1-2 | write; 7 and 30 days | test mail arrived 1 Jan 2027 | | by hand |
| `policy.choices.complain` s3 | Data Protection Board | a right from the Act; whether the Board takes complaints already was not checked from an official source | | true as a right, **start date unverified** |
| `policy.children.title` | heading | | | true |
| `policy.children.body` s1 | no accounts under 18 | 20261220120000:89 | typed date | true |
| `policy.children.body` s2 | managed by a parent | | parent leaves | **part**: P2 |
| `policy.children.body` s3 | we ask the adult to confirm | `create_managed_profile`, 20261222106200:71 | | true |
| `policy.children.body` s4 | no following, no ads | no such code | a child who opens the app on a parent's phone is logged as the parent | true |
| `policy.children.adult` | adult without a phone has heard and agreed | `create_managed_profile` refuses without it | child who turns 18 | **part**: P3 |
| `policy.device.title`, `.body` s1-3 | not a medical device; doctor | no advice in the app; the disclaimer text | | true |
| `policy.changes.title` | heading | | | true |
| `policy.changes.body` | we tell you and ask again | STORY-110; `record_my_consent_again`, 20261221160000:314 | a managed adult or a child's parent is not asked again by the app; no such change has happened | true for account holders |
| `policy.who.title`, `.body` s1-2 | one person runs it; contact | OD-029, OD-044 | mailbox: P10 | true |
| `policy.breach.title`, `.body` | we tell you and the Board | `CONSENT.md` section 7 | | by hand |
| `deleteAccount.title` | heading | | | true |
| `deleteAccount.body` s1-3 | removes name, records, files; 30 days; 7 days | as `policy.keep.p1` | entries stay without the name | true |
| `deleteAccount.body` s4-5 and the new end | owner; saved copies | as `policy.choices.c3`, `policy.keep.p1` | | approved |
| `deleteAccount.b1`, `.b2`, `.b3`, `.b4` | reports for others stay; own go; 30 days; not shown | 20261222095000 | last member: the family goes too (`drop_family_if_empty`) | true |
| `deleteAccount.told` s1-2 | the app shows the date; no email | `del.fullyBy` | asked by mail: no screen | **part**: P8 |
| `deleteAccount.keptTitle`, `.kept` s1-3 | record, 12 months; small file, 30 days | as `policy.keep.p6` | | true |
| `deleteAccount.askTitle`, `.ask` s1-2 | write to ask; 7 days | the app does it itself | no guide exists for a request by mail | **part**: P8 |
| `privacy.complainBody` s1-3 | as `policy.choices.complain` | | | by hand |

## Family text

| Key | Sentence (short) | What makes it true | Tried | Verdict |
| --- | --- | --- | --- | --- |
| `consent.family.title` | everyone sees everyone's reports | row rules by family | | true |
| `consent.family.count_one`, `.count_other` | Your family has n people | `member_count`, 20261219130100:279 | child, managed adult are not counted | **not true** for most families: P7 |
| `consent.family.body` s1 | sees details, reports, results, card, old results, reasons | row rules; 20261222108000:28 | viewer: same | true |
| `consent.family.body` s2-3 | how families share; cannot hide | no such setting exists | | true |
| `consent.role.owner.name`, `.caregiver.name`, `.member.name`, `.viewer.name` | names | | | true |
| `consent.role.owner.meaning` | sees and manages everything, saves a copy | `ownerExportOffered`, `export/index.ts:21`; checked again on the server | | true |
| `consent.role.caregiver.meaning` | adds and corrects for anyone | `app.can_write_profile`, 20261220185000:133 | | true |
| `consent.role.member.meaning` | changes their own | same | | true |
| `consent.role.viewer.meaning` | can only look | same | can still leave and delete the account | true |
| `consent.family.leave` s1 | do not join, or ask for removal | `remove_member`, 20261221050000 | | true |
| `consent.family.leave` s2 | ask to leave, or delete | 20261221125000:60 | the owner must hand over first: next text says so | true |
| `consent.family.leave` s3 | Activity list | files only | | approved |
| `consent.family.withdraw` s1-2 | change your mind; means leaving | `Settings, Your privacy` exists in both apps | last member | true |
| `consent.family.withdraw` s3-4 | owner; people looked after | | caregiver | approved |
| `consent.family.understood`, `.agree`, `.reason`, `.decline` | tick and buttons | the server takes no agreement without both versions | | true |

## Managed text (read aloud to an adult without a phone)

| Key | Sentence (short) | What makes it true | Tried | Verdict |
| --- | --- | --- | --- | --- |
| `consent.managed.title`, `.intro` s1-3 | read this out, go on only on yes | an instruction | the app cannot know whether it was read | by hand |
| `consent.managed.keep` s1-3 | what is kept, corrections, why | same tables as above | | true |
| `consent.managed.promise` s1-4 | no selling, ads, training, AI company | as the privacy text | | true |
| `consent.managed.family` s1-2 | everyone sees; cannot hide | row rules | | true |
| `consent.managed.where` s1-2 | Cloudflare in Europe; Supabase in Mumbai | as the privacy text | | true (the owner read "Western Europe", 1 Jan 2027) |
| `consent.managed.where` s3 | nightly copy, 7 days | as above | place not said: P9 | true, incomplete |
| `consent.managed.where` s4-5 | cannot delete one report; ask | `REMOVAL.md` | | by hand |
| `consent.managed.notDevice` s1-5 | not a medical device; doctor | as above | | true |
| `consent.managed.withdraw` s1-2 | change their mind; tell the carer or owner | `withdraw_managed_consent`, 20261221130000:71 | the carer has left: the owner can do it | true |
| `consent.managed.withdraw` s3 | hidden from the family and deleted | `purge_profile`, 20261222105000 | owner and the person who added it still see it; saved copies | **part**: P1 |
| `consent.managed.withdraw` s4 | can take over later | handover, 20261221080300 | after the deletion there is nothing to take over | true |
| `consent.managed.grievance` s1-4 | contact, 7 and 30 days, Board | as the privacy text | | by hand |
| `consent.managed.capacity`, `.agreed`, `.reason` | ticks | `create_managed_profile` refuses without them | | true |

## Parental text

| Key | Sentence (short) | What makes it true | Tried | Verdict |
| --- | --- | --- | --- | --- |
| `consent.parental.title` | heading | | | true |
| `consent.parental.body` s1 | under Indian law | start of section 9 not confirmed from an official source | | approved |
| `consent.parental.body` s2-4 | I confirm, I agree | the adult's own words; stored with the version | | true |
| `consent.parental.promise` | no ads, no following | no such code | | true |
| `consent.parental.withdraw` s1 | any time | 20261221130000:71 | | true |
| `consent.parental.withdraw` s2 | tell the owner; hidden and deleted | same; the parent can also do it themselves | owner and parent still see it; saved copies | **part**: P1 |
| `consent.parental.grievance` s1-3 | contact, 7 and 30 days, Board | as the privacy text | | by hand |
| `consent.parental.tickParent`, `.tickAgree`, `.reason`, `.notParent` | ticks and a hint | the server refuses without them; the owner approves a child another person added | | true |

## Screen lines of OD-045

| Key | What makes it true | Verdict |
| --- | --- | --- |
| `privacy.correct` | as `policy.choices.c2` | approved |
| `changes.reasonNote` | 20261222108000:28 | true |
| `changes.removeAskNamed`, `changes.reportRemoveAskNamed` | contact name set at build; `REMOVAL.md` | true, by hand |
| `del.b5` | as `deleteAccount.b4` | true |
| `consent.again.notNowPhone` | "Not now" signs out, and sign-out wipes | true |
| `upload.removedPages_one`, `upload.removedPages_other` | only blank pages are removed, `blank.ts` | true |

## Left as it is, on purpose
- The fingerprint and the page count of a file, and who checked a result, are kept and not named one by one: part of "the reports you add" and "the record of who did what". In the inventory.
- The email typed for an invite that hands over a profile is kept only scrambled, and goes when the invite is used or ends.
- If you are someone's emergency contact, deleting your account does not take you off their card. It is their card.
- "You can change your mind for 7 days" closes 30 seconds early, so that a click at the last moment cannot be lost.
- Requests to leave are kept for 12 months after the decision (inventory row 15).
- The screen for leaving the family names "medicines, insurance", which version 1 does not have. Not part of OD-045. Done the same day (OD-051, number 15).

## For the owner and the lead
- **Closed 1 Jan 2027:** the owner read "Western Europe" as the location of the file store.
- **Closed:** the two missing rows of the inventory are 40 (sign-in records) and 41 (contact mailbox). The guide for a deletion asked by mail is `docs/ops/DELETION_BY_MAIL.md`.
- **Open before the sign-off:** F1 to F3 are on `lead/pdf-photo-details`, F4 is built by another agent (the owner decided it). The kind of phone or browser in P6 was not looked at on the hosted project.
