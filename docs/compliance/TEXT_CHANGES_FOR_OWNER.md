# The words v1 ships, and the owner's approvals (25 Dec 2026 and 1 Jan 2027)

Compliance guidance, not legal advice. A privacy lawyer should review these texts before anyone outside your family joins.
The owner approved the words on 25 Dec 2026 (OD-045) and the changed ones on 1 Jan 2027 (OD-048, OD-049). Nothing here is signed off or published: see "Before the sign-off". This replaces the earlier lists of 23 and 24 Dec.

Versions of 1 Jan 2027: `privacy-6ea4c30d`, `family-2de4dd76` (with part E; before it, the same day, `privacy-5a0eaba0` and `family-dfeb4538`), `managed-086e0dea`, `parental-fab506db`. They replace `privacy-ccac321e`, `family-0f3fc767`, `managed-7fd51e33` and `parental-a8bb4b97` of 25 Dec, which nobody had agreed to. The disclaimer (`disclaimer-ca2e694a`) does not change.
The full files are in `docs/compliance/consent-texts/`. Sentences not listed below are unchanged. Where "1 Jan 2027" below and a table of 25 Dec give the same key, 1 Jan counts.

## The new sentences of 1 Jan 2027 (all approved)

Before the sign-off every sentence of the four texts was read again against the app on `main` (83e94a4e). The sentences below are not true for everyone, or cannot be checked.
They are in the texts now, in new versions. This is compliance guidance, not legal advice.

### A. Needed: these sentences are not right today

| Key (text) | Old sentence | New sentence | Why | Could the app be made true instead? |
| --- | --- | --- | --- | --- |
| `consent.family.leave` (family), last sentence | You can see who looked at what in the Activity list. | The Activity list shows who opened the file of a report. It does not show who looked at test results, other details or an emergency card. | Only getting a report's file is recorded (`sign-download`, STORY-070 AC2). Looking at results or a card writes nothing (STORY-070 AC3) | Yes, but not advised: a new kind of record on the server, in both apps and in Activity, a card opened offline could still be missed, and it collects more about the family, which also needs new words |
| `consent.parental.body` (parental), first sentence | Under Indian law, a parent or legal guardian must agree before a child's health information is kept. | We ask a parent or legal guardian to agree before a child's health information is kept here. | Section 9 of the DPDP Act is the rule meant. The sources found (second-hand, they disagree) give it a start between March and May 2027; no official text could be opened on 1 Jan 2027 | No, it is about the law. Keeping the words needs a lawyer's confirmation |
| `policy.choices.c2` (privacy), first sentence | Correct anything wrong: you can correct a test result or your emergency card in the app. | Correct anything wrong: you can correct your own test results and your emergency card in the app. If your role is Viewer, ask the owner or a caregiver of your family to do it. | A Viewer cannot change anything, not even their own results or card (`app.can_write_profile`) | Yes: let a Viewer correct their own results and card. That changes the owner's role table (docs/PRD.md), the database rules, both apps and their tests |
| `consent.family.withdraw` (family), `policy.choices.c3` and `deleteAccount.body` (privacy), last two sentences | If you are the family owner and others are in the family, first make someone else the owner. If you look after someone's profile, first hand it over or withdraw consent. | If you are the family owner and others have joined, first make someone else the owner. If you are the owner and nobody else has joined, first hand over each profile you look after, or withdraw its consent. | The app asks the second thing only of an owner who is alone (`request_account_deletion`). A caregiver can delete their account at once; the old words make leaving look harder than it is | Yes, by refusing a caregiver too. Not advised: it puts a hurdle before a person's right to leave |
| `policy.keep.p1` (privacy), a new last sentence; the same one at the end of `deleteAccount.body` | If you ask us to delete your account, your data, backup copies included, is gone within 30 days of your request. You can change your mind for 7 days. | If you ask us to delete your account, your data, backup copies included, is gone within 30 days of your request. You can change your mind for 7 days. Copies that someone in your family saved earlier, for example the owner's copy of the whole family, are outside this app. We cannot remove them: ask that person to delete them. | The owner can save a copy of everything, and anyone can download a report; deleting an account does not reach those files | No: the app cannot reach a file on someone's drive |
| `consent.managed.withdraw` (managed) and `consent.parental.withdraw` (parental), a new end after "the information is deleted." (found in a second reading on 1 Jan 2027, after the owner had answered on the others) | (nothing) | Copies that someone in the family saved earlier are outside this app. We cannot remove them: ask that person to delete them. | The same gap as in `policy.keep.p1`; a person without a phone hears only this text | No, as above |

The full new `deleteAccount.body`: This will remove your name, your records and your files from this app. Your data, backup copies included, is gone within 30 days of your request. You can change your mind for 7 days. If you are the family owner and others have joined, first make someone else the owner. If you are the owner and nobody else has joined, first hand over each profile you look after, or withdraw its consent. Copies that someone in your family saved earlier, for example the owner's copy of the whole family, are outside this app. We cannot remove them: ask that person to delete them.

With these: `policy.updated` gets the new date, and the line on the screen Your privacy (`privacy.correct`) the same change as `policy.choices.c2`:
Correct anything wrong: you can correct your own test results and your emergency card in the app. If your role is Viewer, ask the owner or a caregiver of your family to do it. To have a report or a result removed, also one of another person in the wrong chart, write to the app administrator.

### B. Needed: fix the app, keep the words

| Key (text) | Sentence | What is wrong | What it takes |
| --- | --- | --- | --- |
| `policy.what.p3` (privacy) | Before a report leaves your phone or browser, the app removes hidden details from the file, such as where a photo was taken, or scripts inside a PDF, and pages that are completely blank. | True for a photo. Not for a photo **inside a PDF**: its hidden details (place, phone, time) stay. Shown on 1 Jan 2027 with a made-up picture through `stripActiveContent` | One small PR in `packages/core/src/pdf/strip.ts` (used by web and Android): send each JPEG picture of the PDF through `cleanJpeg`, which exists and does not redraw it; decide what to do with JPEG 2000 pictures; tests. Advised. If not: add "A photo inside a PDF can still hold such details." |

### C. Advised in the same version: true today, but something is missing

| Key (privacy) | Old sentence | New sentence | Why |
| --- | --- | --- | --- |
| `policy.what.p8` | What you agreed to and when, and your display choice (Calm Mode), so it follows you to your other devices. | What you agreed to and when, your display choice (Calm Mode), and whose reports you chose to see last, so that these follow you to your other devices. | The server keeps the last choice under "Whose reports?" (DATA_INVENTORY row 35) |
| `policy.keep.p7`, a new last sentence | The companies that run our servers keep their own security logs, for example your internet address and the time you opened a file. We cannot delete these ourselves, and we do not read them as a routine. | The companies that run our servers keep their own security logs, for example your internet address and the time you opened a file. We cannot delete these ourselves, and we do not read them as a routine. When you open an invite, we keep your internet address in a scrambled form for about 2 days, only to stop misuse. | DATA_INVENTORY row 36 |
| `policy.helpers.body`, a new sentence after the one that lists the companies | We use Supabase (database and sign-in), Cloudflare (file storage and this website), Backblaze (nightly backups, and later file storage), GitHub (our code, automatic tests and making the nightly backup; the copy is locked before it leaves GitHub's computers) and Google (sign-in only). | The same sentence, then: Once a month an automatic test on GitHub's computers opens a fresh copy of the database, to check that a backup can be restored, and then deletes it. | DATA_INVENTORY row 39 |

### D. Found when every sentence was checked

Every sentence, with the code that makes it true, is in [SENTENCE_CHECK_2027-01-01.md](SENTENCE_CHECK_2027-01-01.md). P1 to P8 were needed, P9 to P12 advised.

| No. | Key (text) | Old words | New words | Why |
| --- | --- | --- | --- | --- |
| P1 | `consent.managed.withdraw` (managed) | The profile is then hidden from the family and the information is deleted. | The profile is then hidden from the family, except from the owner and the person who added it, and the information is deleted. Copies that someone in the family saved earlier are outside this app. We cannot remove them: ask that person to delete them. | the owner and the person who added it can still read it until it is deleted; saved copies are out of reach |
| P1 | `consent.parental.withdraw` (parental) | {{name}}'s page is then hidden from the family and the information is deleted. | {{name}}'s page is then hidden from the family, except from the owner and the person who added it, and the information is deleted. Copies that someone in the family saved earlier are outside this app. We cannot remove them: ask that person to delete them. | same |
| P2 | `policy.children.body` (privacy) | A child has a profile only, managed by a parent or legal guardian who is an adult in the family. | A child has a profile only, added by a parent or legal guardian who is an adult in the family. | the profile stays when that parent leaves |
| P3 | `policy.children.adult` (privacy), new last sentence | (nothing) | A child's profile stays when the child turns 18, until they take it over or ask us to remove it. | nothing happens by itself on that day |
| P4 | `policy.keep.p3` (privacy), last sentence | No account, profile or record is stored before you agree and join. | Signing in alone does not add you to a family and makes no profile. | a person invited to take over a profile has one already. The team lead changed our first proposal ("... makes no account, profile or record about you"), because the sign-in notes of P6 are a record |
| P5 | `policy.what.never` (privacy), last sentence | No analytics company and no advertising company gets any data from this app. | No analytics service and no advertising service gets any data from this app. | Google, used for sign-in, is also an advertising company |
| P6 | `policy.keep.p7` (privacy), new last sentence | (nothing) | When you sign in and while you use the app, our sign-in system notes the time, your internet address and your kind of phone or browser. We delete these notes with your account at the latest. | DATA_INVENTORY row 40 |
| P7 | `consent.family.count_one`, `consent.family.count_other` (family) | Your family has {{count}} person. / Your family has {{count}} people. | {{count}} person in your family can sign in to this app. / {{count}} people in your family can sign in to this app. | people without a sign-in are not counted |
| P8 | `deleteAccount.ask` (privacy) | To ask for deletion, write to the app administrator (the person who runs this app; the contact name and email are on the Privacy page and in Settings, Your privacy). We reply in 7 days. | To ask for deletion, open Settings, Your privacy, Delete my account, in the app or on this website. If you cannot sign in, write to the app administrator (the person who runs this app; the contact name and email are on the Privacy page and in Settings, Your privacy). We reply in 7 days and tell you the date by which everything will be gone. | the app and the website do it themselves; by mail: `docs/ops/DELETION_BY_MAIL.md` |
| P8 | `deleteAccount.told` (privacy) | How you are told it is done: when you ask, the app shows you the date by which everything will be gone. We do not send an email. | How you are told it is done: when you ask in the app or on this website, it shows you the date by which everything will be gone. We do not send an email. | same |
| P9 | `consent.where.regions` (privacy) | Where the storage companies keep your files: | Where the storage companies keep your files and backups: | the nightly copy is in Europe too |
| P9 | `consent.managed.where` (managed) | ... kept for 7 days at Backblaze. | ... kept for 7 days at Backblaze, outside India, in Europe. | same |
| P10 | `policy.who.body` (privacy), new last sentence | (nothing) | If you write to us, we keep your message and our answer until your request is done, and at most 12 months. | DATA_INVENTORY row 41; kept by hand |
| P11 | `policy.family.body` (privacy), new last sentence | (nothing) | The app administrator runs the database and the file storage, and could open what is kept there. | it was said only about the email address |
| P12 | `del.b8`, a new line on the screen Delete your account, app and web (not part of a text) | (nothing) | Copies that someone in your family saved earlier, for example the owner's copy of the whole family, are outside this app. We cannot remove them: ask that person to delete them. | the words of `policy.keep.p1`, where the person decides |

`policy.updated`: Last updated: 1 January 2027

### E. The last check: every other sentence about data and privacy, both apps and the README of the saved copies
Read against the code on 1 Jan 2027. `...` means that the rest of the text stays as it is. Numbers 6 and 7 are in the consent texts and give new versions; words in brackets in the README list are the reason, not new words.

#### The saved copy (export)

| No. | Key and place | Now | What is wrong | New words |
| --- | --- | --- | --- | --- |
| 1 | `export.bodyMine`, `bodyMinePhone`. Download my data | You will get one file with everything we keep about you: your details, your reports and your test results. ... | Not in the file: the words read from pages, what the person agreed to, settings, sign-in notes | You will get one file with your details, reports, test results and emergency card. For anything else we keep about you, ask the app administrator. ... |
| 2 | `export.bodyFamily`, `bodyFamilyPhone`. Owner's export | One file with every person's reports and test results that you can see. Keep it somewhere private; it holds the whole family's health records. ... | The owner still sees people whose consent was withdrawn, and they are left out (OD-049) | One file with your family's reports and test results. Keep it somewhere private; it holds your family's health records. ... |
| 3 | `export.titleFamily`, `privacy.exportFamily`. Title and button | Export everything I can see | Same as 2, and page words and agreements are not in it | Export the family's records |
| 4 | `export.doneEmpty`, `doneEmptyFamily`. After an export without reports | Your file has your details only. / Your file has the family's details only. There are no reports yet. | The file can still hold test results, emergency cards and corrections. A person who was left out can have reports | There are no reports in your file. (both) |
| 5 | README.txt in the file (`packages/core/src/export/index.ts`) | see the table below | see below | see below |

Item 5, line by line:

| Line | Now | New words |
| --- | --- | --- |
| Opening, family | This file holds the whole family's health records, everything the owner can see. Keep it private: ... | This file holds your family's health records. Keep it private: ... |
| profiles.json | every person of the family. | the people in this copy. |
| lab_values.json | every test result. ... | the test results. ... (results removed on request are not in it) |
| emergency_cards.json, family | the emergency card of each person. ... | the emergency cards of the people in this copy. ... |
| activity.json, family | the family's activity log. | the family's activity log, at most the last 12 months. |
| activity.json, own | what you did in the app. | your entries in the activity log, at most the last 12 months. (looking at results is not logged) |
| corrections.json, family | every correction of a result in the family, ... | the corrections of results of the people in this copy, ... |
| Not included | Not included: reports in the Trash, storage details, other families, and anything the app keeps only to run (sign-in sessions, settings). | Not everything the app keeps is in this file. Not included are, for example: reports in the Trash, the words the app read from each page, the record of who agreed to what, storage details, other families, and what the app needs to run (sign-in details, settings). |

The other README lines are true, "every correction of your results" in the person's own file included.

#### Two sentences in the consent texts (these change versions)

| No. | Key and place | Now | What is wrong | New words |
| --- | --- | --- | --- | --- |
| 6 | `policy.choices.c1`. Privacy policy, third sentence | The family owner's copy of the whole family lists everyone's. | Withdrawn people are left out (OD-049) | The family owner's copy lists those of everyone in it. |
| 7 | `consent.role.owner.meaning`. Family step, what an Owner can do | Sees and manages everything, and can save a copy of everything the family can see to an offline drive. | The copy has no page words and no roles of other people, though the family can see them | Sees and manages everything, and can save a copy of the family's records to an offline drive. |

#### Google, signing in, and what stays on the device

| No. | Key and place | Now | What is wrong | New words |
| --- | --- | --- | --- | --- |
| 8 | `signin.welcome.body3`. First screen | We use your Google account only to sign you in. We see your name and email. We do not see your emails, photos, contacts or anything else in Google. | We also get the link to the profile picture; policy p1 says so | We use your Google account to sign you in. We get your name, your email and the link to your profile picture. We ask Google for nothing else. We do not see your Google emails, photos or contacts. |
| 9 | `signin.invite.next`. Invite screen | ... We only see your name and email. | Same | ... We get your name, your email and the link to your profile picture. |
| 10 | `signin.invite.people_one`, `people_other`. Invite screen | There is {{count}} person in this family. / There are {{count}} people in this family. | Counts only people with a sign-in, not children and adults without a phone | {{count}} person in this family can sign in to this app. / {{count}} people in this family can sign in to this app. |
| 11 | `signin.status.again`. Web | Please sign in again. Nothing is saved in this browser. | The colours and look stay in the browser | Please sign in again. Nothing about your records is saved in this browser. |
| 12 | `signin.inviteOnly.saved`. Sign-in without an invite | We did not save anything about you. | If the person opened an invite before, we keep the scrambled internet address for about 2 days (policy p7), and the server companies keep their logs. True is: the sign-in is refused before an account is made | We did not make an account for you. |
| 13 | `signin.removed.body`. Android, after removal | ... The reports saved on this phone have been removed. | Reports are never saved on the phone, only emergency cards | ... Your records saved on this phone have been removed. |
| 14 | `emergency.c7Body`. Android, edit an emergency card | ... Anyone holding your unlocked phone can open it. It is saved on your phone so it works without internet. The saved copy is locked, and the app removes it when you sign out or leave the family. | (1) After an approved leave the person's own card stays on the phone (group-sync.ts, "nothing is wiped"). (2) Only the own card and those of people one looks after are saved, but the line also shows while editing anybody else's card. (3) With the app lock on, not everyone can open it | ... Your own card, and the cards of people you look after, are saved on your phone so they work without internet. Anyone holding your unlocked phone may be able to open them. The saved copy is locked, and the app removes it when you sign out. |

#### Family, leaving, withdrawing, deleting

| No. | Key and place | Now | What is wrong | New words |
| --- | --- | --- | --- | --- |
| 15a | `family.leave.goes_one`, `goes_other`, `goesNone`. Leave the family | ... Its / Their test results, medicines, insurance and emergency card go too. // ... Its medicines, insurance and emergency card go too. | Version 1 keeps no separate medicines or insurance | one: ... Its test results and your emergency card go too. other: ... Their test results and your emergency card go too. none: ... Your emergency card goes too. |
| 15b | `family.requests.goes_one`, `goes_other`, `goesNone`. Owner's leave requests | Goes with {{name}}: {{count}} report(s) and their test results, medicines, insurance and emergency card. // ... Their medicines, insurance and emergency card go too. | Same | one: Goes with {{name}}: {{count}} report, its test results and the emergency card. other: Goes with {{name}}: {{count}} reports, their test results and the emergency card. none: Goes with {{name}}: no reports yet. The emergency card goes too. |
| 16 | `family.child.declineConfirm`, `declined`. Owner declines a child | ... will be deleted. Nothing is kept. This cannot be undone. / Declined. Nothing was kept. | The nightly backup keeps it for up to 7 days | ... will be deleted. This cannot be undone. / Declined. The profile is deleted. |
| 17 | `family.withdraw.hidden`, `done`. Shown only to the owner and the person who added the profile | {{name}}'s page will be hidden from the family right now. / {{name}}'s page is hidden. You can undo this until {{date}}. | These two readers still see the page (P1 of the earlier check) | {{name}}'s page will be hidden from the family right now, except from the owner and the person who added {{name}}. / {{name}}'s consent is withdrawn. You can undo this until {{date}}. |
| 18 | `del.confirmTitle`. Delete my account | Delete your account? This cannot be undone. | It can be undone for 7 days | Delete your account? After 7 days this cannot be undone. |
| 19 | `del.b7`. Delete my account | ... A random number marks it for 30 days, so a restored backup cannot bring your account back. | The 30 days start when the data is removed, not with the request | ... A random number marks it for about 30 days after your data is removed, so a restored backup cannot bring your account back. |

#### Uploads and who may do what

| No. | Key and place | Now | What is wrong | New words |
| --- | --- | --- | --- | --- |
| 20 | `upload.notOptimised`, `reports.report.notOptimisedLine` | It will be saved as it was. We could not make this file smaller. / Not optimised: the file is saved as it was, so it may use more space | The cleaned copy is saved, never the original (policy p3; upload-job.ts) | It will be saved, but we could not make this file smaller. / Not optimised: we could not make this file smaller, so it may use more space |
| 21 | `review.onlyThese`; `upload.notAllowed` (web); `upload.personOnlyOwner` (Android) | Only the owner, a caregiver or {{name}} can check these / Only the owner, a caregiver or the person themselves can add reports. / Only the owner or a caregiver can add reports for {{name}}. | The first two are untrue for a Viewer: "the person themselves" is the one who cannot. The third is untrue when {{name}} is a Member, who can add their own | The owner and caregivers can check these. Members can check their own. / The owner and caregivers can add reports for anyone. Members can add their own. / The owner and caregivers can add reports for {{name}}. |

### The owner's answers
- 1 Jan 2027, asked "Do you approve all 8 new sentences for the privacy texts?": "I aprove the privacy sentences." These are the sentences in A (without the last row) and in C.
- B: the app is fixed and the words stay; the owner was told.
- 1 Jan 2027, on part D (it includes the last row of A) and on leaving people whose consent is withdrawn out of a new copy of the family: "I approve all 12 sentences, and yes, leave them out" (OD-049).
- 1 Jan 2027, on "People whose consent was withdrawn are not in this copy.": "I approve the sentence." (OD-050).
- 1 Jan 2027, on part E: "I approve all 21" (OD-051).
- Nothing is open.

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

These four conditions of 25 Dec are met. For the versions of 1 Jan 2027: the fixes F1 to F4 of SENTENCE_CHECK are merged, `amend-texts-jan1.mjs` is applied, CI is green, and compliance has read the final texts once more.

1. Auto-accept is live: the switch-on migration (`20261222110000`, branch `fix/s117-way-back`) is merged and applied to the hosted project. Until then the last two sentences of `policy.what.p4` are not true. If v1 ships without it, those two sentences come out, which makes a new privacy version that needs the owner again.
2. The two contact values are set as build values (OD-044), and the web page and the app show them.
3. On the hosted project: the backup has run once; the file stores are in Europe; the 30-day rule for the deletion markers is set; Backblaze keeps only the last version of a file.
4. The test amendment `docs/testing/s5-protected-amendments/amend-v1-texts.mjs` is applied and CI is green.

## "Agree again"

Publishing a new privacy or family text makes the app ask everyone who agreed to an older one to read and agree again at the next start (STORY-110).
Nothing has been published for real use and nobody has agreed yet (docs/PROD_SETUP.md; not checked on the hosted project), so nobody is asked: the first person to join agrees to these words.
The two texts for adults without a phone and for children are never asked again by the app; a later change needs a plan for them.
