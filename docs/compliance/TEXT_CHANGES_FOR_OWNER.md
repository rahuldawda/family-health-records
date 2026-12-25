# The words v1 ships, for one approval (25 Dec 2026)

Compliance guidance, not legal advice. A privacy lawyer should review these texts before anyone outside your family joins.
The owner approved these words on 25 Dec 2026 (OD-045). Nothing here is signed off or published: see "Before the sign-off". This replaces the earlier lists of 23 and 24 Dec.

New versions on this branch: `privacy-ccac321e`, `family-0f3fc767`, `managed-7fd51e33`, `parental-a8bb4b97`. The disclaimer (`disclaimer-ca2e694a`) does not change.
The full files are in `docs/compliance/consent-texts/`. Sentences not listed below are unchanged.

## What we keep

| Key | New words | Why | Where the code makes it true |
| --- | --- | --- | --- |
| `consent.what.b2` | Details you add: name, date of birth, how a person is related to you, and what you put on the emergency card (blood group, allergies, conditions, medicines and one contact person). | the app does not ask for sex or insurance | onboarding and person forms ask name and date of birth; emergency card form; no screen asks sex or insurance |
| `policy.what.p2` | Details you add about a person: name, date of birth, and how the person is related to you. | no sex, blood group (it is on the card) or language is asked | same forms; `profiles.sex` exists but nothing writes it |
| `consent.what.b3` | The medical reports you add (photos and PDFs), and the test results read from PDF reports. Photos and scans are kept but not read yet. | photos and scans are not read | `apps/*/src/upload/ports.ts`; `upload.noOcrYet`; OCR is v1.1 (SLICE5_6_PLAN S6-A1) |
| `policy.what.p1` | Your Google account: your name, your email and the link to your profile picture. We ask Google for nothing else. We do not see your Google emails, photos or contacts. Your email is not shown to your family. The app administrator can see it in the database. Your name is seen by everyone in your family. | nobody in the family is shown your email | no screen shows another person's email (`apps/*/src`); Auth keeps the Google claims (Supabase behaviour, not checked on the hosted project) |
| `policy.what.p3` | Medical reports you add (photos and PDFs). Before a report leaves your phone or browser, the app removes hidden details from the file, such as where a photo was taken, or scripts inside a PDF, and pages that are completely blank. We keep that cleaned copy. Your original file is not uploaded. | OD-041: only blank pages are removed | `packages/core/src/pdf/strip.ts` (scripts, hidden details), `pdf/blank.ts`, `thresholds.json` `removal.blankOnly`, `upload/ports.ts` web and Android |
| `policy.what.p4` | The words in PDF reports, and the test results read from them: each result with its unit, the normal range printed on the paper, and whether a person has checked it. For each report we also keep its type, and the date, lab and doctor when known. Results the app is sure about go into your charts without anyone checking them. They are marked Unverified. | only PDF text is read; lab and doctor are kept; OD-036 | `UploadHost.tsx`, `UploadReview.tsx`; the last two sentences wait for the auto-accept switch (condition 1) |
| `policy.what.p5` | The emergency card (blood group, allergies, conditions, medicines and one contact person). | those are not built | no medicine list or insurance screen exists |
| `policy.what.p6` | If you add an emergency contact, you are giving us another person's name, phone number and how they are related. Please tell them. | the relationship is kept too | `emergency_cards.contact_relationship` |
| `policy.what.p9` | On your device only: your app lock, and the colours and light or dark look you chose. The look stays after you sign out. Fingerprint or face data never leaves your phone. We only learn that the phone said yes or no. | there is no text size or language setting; the look is kept | Android `LockSettings`, `fhr_appearance`; web `fhr.appearance`; no sign-out removes the look |

## Corrections

| Key | New words | Why | Where the code makes it true |
| --- | --- | --- | --- |
| `consent.what.b4` | A record of who added, opened, changed or deleted what. When a test result is corrected or turned down, we also keep what it was before, who did it, when and any reason typed. | corrections are kept (OD-037) | migration `20261222108000` (`change_history`) |
| `policy.what.p7` | A record of who added, opened, changed, deleted or removed what, and when, and of who joined, left or was given a new role. It holds no test results and no file names. When a test result is corrected or turned down, we also keep a separate history: what it was before, who changed it, when, and any reason they typed. | same | same |
| `consent.family.body` | In this app, everyone in your family can see every person's details, reports, test results and emergency card, and what a result was before someone corrected it, with any reason they typed. This is how families share. It is not possible to hide one report from one person. | the family can read old values and reasons | `change_history_select_visible`: everyone who sees the person can read it |
| `policy.family.body` | Everyone in your family can see every person's details, reports, test results and emergency card. It is not possible to hide one report from one person. Roles decide who can add or change things, not who can look. The app does not show a list of corrections. Everyone in your family can read what a result was before, and any reason typed. | same | same; no list screen in v1 |
| `consent.role.caregiver.meaning` | Sees everything, and adds reports and corrects results for anyone. | a caregiver can also correct | `app.can_write_profile`: owner and caregiver write for anyone |
| `policy.keep.p5` | The record of who opened what is kept for 12 months. The history of corrections is kept as long as that person's details are kept. It goes when their account or profile is deleted. When we remove a result because you asked, what it was and any reason typed are erased then; who changed it and when stays. If you corrected another person's results, that entry stays with them, without your name. | how long the history is kept | `erase_reading`, cascade on the profile, docs/ops/REMOVAL.md |
| `policy.choices.c1` | Download your reports, test results, details and emergency card in Settings, Your privacy. The download also lists the corrections made to your results. The family owner's copy of the whole family lists everyone's. For anything else we keep about you, ask the app administrator. | what the download holds | `packages/core/src/export/index.ts` (`corrections.json`) |
| `policy.choices.c2` | Correct anything wrong: you can correct a test result or your emergency card in the app. For anything else, or to have a report or a result removed, write to the app administrator. | only those can be edited | correction screens; emergency card |

## No deleting in v1, and leaving

| Key | New words | Why | Where the code makes it true |
| --- | --- | --- | --- |
| `policy.keep.p2` | You cannot delete one report or one test result in the app yet. This is also so when another person's report or result has landed in the wrong chart. Write to the app administrator, who removes it. We reply in 7 days and remove it, or explain why not, within 30 days. If you ask for one result only, it goes from your charts but is still printed in the report. To remove it from there too, we remove the whole report. | OD-039 | no delete or Trash button in the apps; docs/ops/REMOVAL.md (by hand) |
| `consent.family.withdraw` | You can change your mind at any time: Settings, Your privacy, Delete my account. That means leaving the family and deleting your data. If you are the family owner and others are in the family, first make someone else the owner. If you look after someone's profile, first hand it over or withdraw consent. | the app refuses in these two cases | `request_account_deletion`: `owner_must_transfer`, `managed_profiles_remain` |
| `policy.choices.c3` | Withdraw your consent or delete your account in Settings, Your privacy. Withdrawing means leaving the family and deleting your data, because the app cannot show a family's reports to everyone except one person. If you are the family owner and others are in the family, first make someone else the owner. If you look after someone's profile, first hand it over or withdraw consent. | same | same; deleting takes a confirmation and a last check, not one tap |
| `deleteAccount.body` | This will remove your name, your records and your files from this app. Your data, backup copies included, is gone within 30 days of your request. You can change your mind for 7 days. If you are the family owner and others are in the family, first make someone else the owner. If you look after someone's profile, first hand it over or withdraw consent. | same | same |
| `deleteAccount.b4` | You will no longer be shown in your family. | nothing is sent | account deletion writes no message or activity entry for the family |
| `policy.keep.p6` | After you delete your account, we keep a short record that a deletion was asked for and finished: the dates, and whether you asked in the app or on the website, with no name and no email. We remove that record after 12 months. We also keep a small file with your random account number and the date for about 30 days after your data is removed, so that if we restore a backup we can remove your data again. What you agreed to for yourself is deleted with your account. Agreements you recorded for a child or another adult stay with them, without your name. | these are kept and were not said | `deletion_requests.channel`, `tombstones/`, migration `20261222095000` |
| `deleteAccount.kept` | A record of your request keeps only its dates, whether you asked in the app or on the website, and a number that does not identify you. It is removed after 12 months. A small file with your random account number and the date is also kept for about 30 days after your data is removed. | same | same |
| `policy.keep.p3` | If you sign in with Google but do not finish joining, we remove your name and email from Google within 3 days. No account, profile or record is stored before you agree and join. | a daily job can take longer than 24 hours | `remove-orphan-auth-users`, run daily by `ops/purge.ts` |
| `consent.family.leave` | If you do not want a certain person to see your reports, do not join this family, or ask the owner to remove that person. If you are already in the family, you can also ask to leave it, or delete your account. You can see who looked at what in the Activity list. | people already in the family see this too | leaving (`request-leave`) and deleting are built |

## Where it is kept

| Key | New words | Why | Where the code makes it true |
| --- | --- | --- | --- |
| `consent.where.files.body` | Kept in private storage at Cloudflare (and, later, Backblaze). Each file has a random name. In the app, only people in your family can open it, using a link that works for 5 minutes. | you and the storage company can technically reach files | signed links, 5 minutes |
| `consent.where.db.title` | Your test results and details | same | no medicine list |
| `consent.where.phone.body` | A locked copy of your emergency card, and of the cards of the people you look after, so you can open them without internet. It is wiped when you sign out. | reports are not kept on the phone | `my_offline_emergency_cards` (own and managed cards only); wiped at sign-out |
| `consent.where.backup.body` | Every night the database is copied, locked with a secret key, and kept for 7 days at Backblaze. Files are not backed up. | no Trash in v1 | no Trash in the apps; `backup.yml` |
| `consent.where.noAi.body` | Your reports are read on your own phone. They are never sent to an AI company. | not built | no Gemini Nano in v1 |

## Who to write to (OD-044) and the date

| Key | New words | Why | Where the code makes it true |
| --- | --- | --- | --- |
| `policy.who.body` | This app is run for families by one person, the app administrator. Questions, complaints and requests go to that person, through the contact name and email on the Privacy page and in Settings, Your privacy. | the contact is a team-style name, so "the person named here" no longer fits | `PrivacyContact` draws the two build values on the Privacy page and Your privacy |
| `privacy.complainBody` | Write to the app administrator (the person who runs this app; the contact name and email are on the Privacy page and in Settings, Your privacy). We reply in 7 days and fix or explain within 30 days. You can also complain to the Data Protection Board of India. | "their name" no longer fits | same |
| `policy.choices.complain` | Complain: write to the app administrator (the person who runs this app; the contact name and email are on the Privacy page and in Settings, Your privacy). We reply in 7 days and fix or explain within 30 days. You can also complain to the Data Protection Board of India. | same | same |
| `deleteAccount.ask` | To ask for deletion, write to the app administrator (the person who runs this app; the contact name and email are on the Privacy page and in Settings, Your privacy). We reply in 7 days. | same | same |
| `policy.updated` | Last updated: 25 December 2026 | new words | date the words were written |

## Adults without a phone, and children (STORY-091 AC9)

| Key | New words | Why | Where the code makes it true |
| --- | --- | --- | --- |
| `consent.managed.keep` | This app keeps {{name}}'s name, date of birth, how they are related to the family, medical reports (photos and PDFs), test results and emergency card, and a record of who added, opened, changed or removed what. When a test result is corrected or turned down, we also keep what it was before, who did it, when and any reason typed. It is kept so that the family can see the reports and the test results over the years, and show them to a doctor when {{name}} chooses. | relationship and corrections were missing; no medicines or insurance | `RecordAgreementScreen.tsx`; history as above |
| `consent.managed.where` | The report files are kept in private storage at Cloudflare (and, later, Backblaze), outside India, in Europe. The test results and details are kept in a database at Supabase, in India (Mumbai). Every night the database is copied, locked with a secret key, and kept for 7 days at Backblaze. The app cannot yet delete one report or result. To have one removed, ask the person who looks after this profile to write to the app administrator. | the blank for the region is filled; no Trash | docs/OWNER_RELEASE_SETUP.md (Europe); no delete button |
| `consent.managed.grievance` | Questions or complaints: write to the app administrator, the person who runs this app. The contact name and email are on the Privacy page, and the person reading this can show them to you. We reply in 7 days and fix or explain within 30 days. You can also complain to the Data Protection Board of India. | the blank for the contact is filled | contact block on the Privacy page |
| `consent.parental.grievance` | Questions or complaints: write to the app administrator (the person who runs this app; the contact name and email are on the Privacy page). We reply in 7 days and fix or explain within 30 days. You can also complain to the Data Protection Board of India. | same | same |
| `policy.children.adult` | A caregiver can keep a profile for an adult who has no phone only after that adult has heard what we keep about them, who can see it and where it is kept, and has agreed, and the caregiver has recorded it. | the old sentence said the adult heard this whole page | the caregiver reads the shorter script above, not this page |

## Lines on screens (not part of the agreed texts)

| Key | New words | Why | Where the code makes it true |
| --- | --- | --- | --- |
| `privacy.correct` | Correct anything wrong: you can correct a test result or your emergency card in the app. To have a report or a result removed, also one of another person in the wrong chart, write to the app administrator. | only results and the card can be edited | `ConsentSettings.tsx` |
| `changes.reasonNote` | Your family can read this reason. Do not type anything you do not want them to see. | more than the owner can read the reason | `change_history_select_visible` |
| `changes.removeAskNamed` | If this value does not belong here, write to {{name}}, the contact for this app, to have it removed. | "ask <name>, who runs this app" reads wrongly with a team-style name | `changes.json`, correction screen |
| `changes.reportRemoveAskNamed` | If this report does not belong here, write to {{name}}, the contact for this app, to have it removed. | same | report page |
| `del.b5` | You will no longer be shown in your family. | nothing is sent to the family | as `deleteAccount.b4` |
| `consent.again.notNowPhone` | If you choose "Not now", you are signed out, and your records saved on this phone are removed. We ask again when you sign in. | "anything saved" was too wide | the look stays on the phone |
| `upload.removedPages_one` | 1 page removed (a blank page). | OD-041 | blank pages only |
| `upload.removedPages_other` | {{count}} pages removed (blank pages). | OD-041 | blank pages only |

## Before the sign-off

1. Auto-accept is live: the switch-on migration (`20261222110000`, branch `fix/s117-way-back`) is merged and applied to the hosted project. Until then the last two sentences of `policy.what.p4` are not true. If v1 ships without it, those two sentences come out, which makes a new privacy version that needs the owner again.
2. The two contact values are set as build values (OD-044), and the web page and the app show them.
3. On the hosted project: the backup has run once; the file stores are in Europe; the 30-day rule for the deletion markers is set; Backblaze keeps only the last version of a file.
4. The test amendment `docs/testing/s5-protected-amendments/amend-v1-texts.mjs` is applied and CI is green.

## "Agree again"

Publishing a new privacy or family text makes the app ask everyone who agreed to an older one to read and agree again at the next start (STORY-110).
Nothing has been published for real use and nobody has agreed yet (docs/PROD_SETUP.md; not checked on the hosted project), so nobody is asked: the first person to join agrees to these words.
The two texts for adults without a phone and for children are never asked again by the app; a later change needs a plan for them.
