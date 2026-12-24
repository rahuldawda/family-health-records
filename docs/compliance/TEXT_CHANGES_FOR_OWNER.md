# Text changes for one approval round (23 Dec 2026)

Compliance guidance, not legal advice. A privacy lawyer should review the texts before anyone outside your family joins. Nothing here is published or signed off.

Read part 0, then part 1: it includes your two new decisions (OD-036, OD-037) and replaces some rows of part 2.

## Part 0: deleting a report or one result moves to v1.1 (your decision, 24 Dec 2026)

This replaces parts of Part 1. In v1 nobody can delete one report or one result in the app. You remove it by hand when somebody asks. Decision 1 is therefore **1A** again. Do not approve the delete-screen words below for v1.

| # | Where | New words for v1 |
| --- | --- | --- |
| 30 | `consent.what.b4` | "A record of who added, opened, changed or deleted what. When a test result is corrected or turned down, we also keep what it was before, who did it, when and any reason typed." |
| 31 | `policy.what.p7` | "A record of who added, opened, changed, deleted or removed what, and when, and of who joined, left or was given a new role. It holds no test results and no file names. When a test result is corrected or turned down, we also keep a separate history: what it was before, who changed it, when, and any reason they typed." |
| 32 | Who can see it (add) | "The app does not show a list of corrections. What a result was before, and any reason typed, can be read by the person it is about and by the family owner, in the file from Download my data." |
| 33 | `policy.keep.p5` (add) | "The history of corrections is kept as long as that person's details are kept. It goes when their account or profile is deleted. When we remove a result because you asked, what it was and any reason typed are erased then; who changed it and when stays. If you corrected another person's results, that entry stays with them, without your name." |
| 34 | `policy.keep.p2` (replaces the old sentence) | "You cannot delete one report or one test result in the app yet. This is also so when another person's report or result has landed in the wrong chart. Write to the app administrator, who removes it. We reply in 7 days and remove it, or explain why not, within 30 days. If you ask for one result only, it goes from your charts but is still printed in the report. To remove it from there too, we remove the whole report." |
| 35 | `policy.choices.c2` | "Correct anything wrong: you can correct a test result or your emergency card in the app. For anything else, or to have a report or a result removed, write to the app administrator." |
| 36 | `policy.choices.c1` | "Download your reports, test results, details and emergency card in Settings, Your privacy. The download also lists the corrections made to your results. The family owner's copy of the whole family lists everyone's. For anything else we keep about you, ask the app administrator." |
| 15b | `consent.where.backup.body` | Remove "Deleted files stay in the Trash for 30 days." |

| 40 | Your privacy screen (`privacy.correct`) | "Correct anything wrong: you can correct a test result or your emergency card in the app. To have a report or a result removed, also one of another person in the wrong chart, write to the app administrator." |
| 41 | Text read to an adult without a phone, what we keep (`consent.managed.keep`) | "This app keeps {{name}}'s name, date of birth, how they are related to the family, medical reports (photos and PDFs), test results and emergency card, and a record of who added, opened, changed or removed what. When a test result is corrected or turned down, we also keep what it was before, who did it, when and any reason typed. It is kept so that the family can see the reports and the test results over the years, and show them to a doctor when {{name}} chooses." |
| 42 | Same text, where it is kept (`consent.managed.where`) | "The report files are kept in private storage at Cloudflare (and, later, Backblaze), outside India, in Europe. The test results and details are kept in a database at Supabase, in India (Mumbai). Every night the database is copied, locked with a secret key, and kept for 7 days at Backblaze. The app cannot yet delete one report or result. To have one removed, ask the person who looks after this profile to write to the app administrator." |
| 43 | Same text, complaints (`consent.managed.grievance`) | "Questions or complaints: write to the app administrator, the person who runs this app. The person reading this can tell you their name and email. We reply in 7 days and fix or explain within 30 days. You can also complain to the Data Protection Board of India." |
| 44 | Child's profile text, complaints (`consent.parental.grievance`) | "Questions or complaints: write to the app administrator (the person who runs this app; their name and email are on the Privacy page). We reply in 7 days and fix or explain within 30 days. You can also complain to the Data Protection Board of India." |

Rows 41 to 44 also fill the blanks in the two texts for managed profiles, so each becomes a new version. Row 32 and row 36 are true only once the file of corrections is in "Download my data" (STORY-087, criterion 10): build that before publishing.

Row 37 is unchanged. Backup copies of something you removed are gone 7 days later.

### Lines on the screens (approve with the rows above; not part of the versioned texts)

Where a name is set, "the person who runs this app" reads "{{name}}, who runs this app,".

| # | Where | Words |
| --- | --- | --- |
| 45 | Correction screen | "If this value does not belong here, ask the person who runs this app to remove it." |
| 46 | Report page | "If this report does not belong here, ask the person who runs this app to remove it." |
| 47 | Step where the reason is given | "The old value and your reason are kept." |
| 48 | Under the reason box | "The person this is about and the family owner can read this reason. Do not type anything you do not want them to see." |

### Before you promise rows 34 and 35

1. A written step-by-step for removing one report or one result, tried once on a test database: the results, the file, the history entries that hold them.
2. A private note of each request: date asked, date done, which record. No health values. Use it again if a backup from before the removal is ever restored.
3. Who may ask: the person the report or result is about (for a child, the parent; for a managed adult, that adult or whoever recorded their consent), and, when it is in the wrong chart, also the person whose chart it is.

## Part 1: what OD-036 and OD-037 change

For v1, Part 0 replaces rows 30 to 36 below, the words on the delete and correct screens, and conditions 2 and 3. There is no screen that shows the history.

Your two earlier questions are answered by OD-037: decision 1 is **1B** (delete and Trash are built), decision 2 is **2B** for results and reports. So the Member line stays "Sees everything; adds and changes their own." (no 2A change), and the backup sentence about the Trash stays.

| # | Where | New words (replaces the row named) |
| --- | --- | --- |
| 30 | First screens, what we keep (`consent.what.b4`; replaces 8) | "A record of who added, opened, changed or deleted what. When a test result or a report is corrected or deleted, we also keep what it was before, who did it, when and the reason typed." |
| 31 | Privacy page, what we keep (`policy.what.p7`; replaces 9) | "A record of who added, opened, changed, deleted or removed what, and when, and of who joined, left or was given a new role. It holds no test results and no file names. When a test result or a report is corrected or deleted, we also keep a separate history: what it was before, who changed it, when, and the reason they typed." |
| 32 | Family screen and privacy page, who can see it (add to the end of 16 and 17) | "They can also see the history of corrections and deletions." |
| 33 | How long we keep it (`policy.keep.p5`, add to the end) | "The history of corrections and deletions is kept as long as that person's details are kept, also after a report or result is deleted. It goes when their account or profile is deleted. If you corrected another person's results, that entry stays with them, without your name." |
| 34 | How long we keep it (`policy.keep.p2`; replaces the 1A and 1B words) | "You can delete a report. It goes to the Trash, where it can be brought back for 30 days. Then the file is erased. Results already read from it stay in the charts, marked as from a deleted report, until you delete them too." |
| 35 | Your choices (`policy.choices.c2`; replaces 2A and 2B) | "Correct anything wrong: you can correct or delete a test result, delete a report, and edit your emergency card. For anything else, ask the app administrator." |
| 36 | Your choices (`policy.choices.c1`; replaces 21) | "Download your reports, test results, details, emergency card and the history of corrections and deletions in Settings, Your privacy. For anything else we keep about you, ask the app administrator." |
| 37 | Privacy page, what we keep (`policy.what.p4`, add to the end) | "Results the app is sure about go into your charts without anyone checking them. They are shown as Unverified until someone checks them." |

### Words on the delete and correct screens (not part of the versioned texts)

- Under the reason box: "Your family can read this reason. Do not type anything you do not want them to see."
- Delete one result: "Delete this result? It will no longer show in the charts. We keep the old value, your reason and your name in the history. If it belongs to another person, ask the app administrator to remove it from the history too."
- Delete a report: "Delete this report? It goes to the Trash for 30 days. Its results stay in the charts until you delete them. We keep your reason in the history."

### Must be true before these are published

1. The history is erased by both purges (account and profile), is included in "Download my data" and the family copy, and is never written to the activity record or any log: old values and reasons are health data.
2. Everyone who can see the person can see the history. This is not decided yet (ADR). If it is narrower, change rows 32 and the reason-box line.
3. The administrator has a written way to remove a history entry that holds another person's result (a report filed under the wrong person), and to answer a request to erase one.
4. Auto-accept is switched on only after correcting works (OD-036), and auto-accepted values are drawn as Unverified on every screen that shows them.

### Words added by STORY-109 (the contact block), and one promise to confirm

| # | Where | Words |
| --- | --- | --- |
| 38 | Button under your name and email (Privacy page, Your privacy, delete-account page on the web) | "Send an email" |
| 39 | Shown instead of the name and email, only in a build where they are not set (a release or web deploy refuses such a build) | "The contact details are missing in this version of the app." |

Question, not a new change: the texts already say "We reply in 7 days and fix or explain within 30 days" (the delete-account page: "We reply in 7 days"). This was a compliance proposal and no owner decision records it. Please confirm that you can keep it. It is you who answers.

Still open: the texts read to an adult without a phone and shown for a child (`managed-985a8bdb`, `parental-2ce4c48d`) still have a blank where the contact goes. They need a new version before use.

### Disclaimer

No change. `disclaimer-ca2e694a` does not say or suggest that a person checks values; "Numbers read by the app can be wrong: always check them against your report" stays true and matters more now. The Gemini Nano sentence "shown to you to check before it is saved" is already removed by row 15; if it comes back it must be reworded.

### Unverified (counsel)

Whether keeping a deleted value in a history for as long as the profile exists is allowed, and whether a request to correct or erase (Act s.8(7), s.12) must also reach the history. The official texts were not reachable; not read.

## Part 2: the earlier 29 changes

Rows 8, 9 and 21 are replaced by 30, 31 and 36, and the decisions table below is answered. Kept for the old words.

### The two decisions (answered by OD-037)

#### Decision 1: deleting a report

| Where | Old words | 1A: no delete button in v1 (recommended if you want v1 soon) | 1B: build delete and Trash before publishing |
| --- | --- | --- | --- |
| Where your data lives, Backup | "... Files are not backed up. Deleted files stay in the Trash for 30 days." | "... Files are not backed up." | No change |
| How long we keep it | "Deleted reports stay in the Trash for 30 days." | "You cannot delete one report in the app yet. Ask the app administrator to remove it, and say if its test results should go too. The file is erased about 30 days later." | "You can delete a report. It goes to the Trash, where you can bring it back for 30 days. Then it is erased. Test results already read from it are kept and marked as from a deleted report." |

Why: today no button deletes a report. With 1A you, as administrator, must do it by hand, so the team has to write you the steps first. 1B is more work but is what people will expect.

#### Decision 2: correcting mistakes

| Where | Old words | 2A: only what v1 has planned (recommended) | 2B: build editing before publishing |
| --- | --- | --- | --- |
| Your choices | "Correct anything wrong: edit it in the app." | "Correct anything wrong: you can edit the emergency card, and check or change a test result the app is not sure about. For anything else, ask the app administrator." | No change |
| Family screen, Member role | "Sees everything; adds and changes their own." | "Sees everything; adds their own reports and edits their own emergency card." | No change |

Why: today only the emergency card can be edited. Checking doubtful results is planned for v1 and must ship for 2A. 2B means editing names, birth dates, report details and every result. 2A has one weak point: a result the app was sure about but read wrongly can only be fixed by you by hand.

### The other changes

"Reword" means change the words. "Build" means keep the words and make the app do it.

### What we keep (first screens and privacy page)

| # | Old words | New words | Why | Recommendation |
| --- | --- | --- | --- | --- |
| 1 | "Details you add: date of birth or age, sex, blood group, allergies, medicines, insurance, emergency contact." | "Details you add: name, date of birth, how a person is related to you, and what you put on the emergency card (blood group, allergies, conditions, medicines and one contact person)." | The app does not ask for sex or insurance, and does not take an age | Reword |
| 2 | "Details you add about a person: name, date of birth or age, sex, blood group, how the person is related to you, and language." | "Details you add about a person: name, date of birth, and how the person is related to you." | The app does not ask for sex or language. Blood group is on the emergency card | Reword |
| 3 | "The medical reports you add (photos and PDFs) and the test results read from them." | "The medical reports you add (photos and PDFs), and the test results read from PDF reports. Photos and scans are kept but not read yet." | v1 reads PDF reports with text only | Reword |
| 4 | "The words on each page, and the test results read from them: each result with its unit, the normal range printed on the paper, and whether a person has checked it." | "The words in PDF reports, and the test results read from them: each result with its unit, the normal range printed on the paper, and whether a person has checked it. For each report we also keep its type and date, and the lab and doctor if given." | Photos are not read. Lab and doctor names are kept but were never mentioned | Reword |
| 5 | "Medical reports you add (photos and PDFs). On your phone or in your browser, the app removes blank pages and pages that only have graphs or summaries, and we keep only the cleaned copy. The original is not uploaded." | "Medical reports you add (photos and PDFs). Before a report leaves your phone or browser, the app removes hidden details from the file, such as where a photo was taken, or scripts inside a PDF. We keep that cleaned copy. No page is removed, and your original file is not uploaded." | No page is removed today | Reword. Build page removal later |
| 6 | "Medicines, insurance policies (insurer, policy number, renewal date and the policy PDF) and the emergency card (blood group, allergies, conditions, medicines and one contact person)." | "The emergency card (blood group, allergies, conditions, medicines and one contact person)." | Medicine lists and insurance are not built | Reword |
| 7 | "If you add an emergency contact, you are giving us another person's name and phone number. Please tell them." | "If you add an emergency contact, you are giving us another person's name, phone number and how they are related. Please tell them." | The app also keeps the relationship | Reword |
| 8 | "A record of who added, opened or deleted what." | "A record of who added, opened or changed what." | Matches what people can do (use the old words with 1B) | Reword |
| 9 | "A record of who added, opened, changed or deleted what, and when. It holds no test results and no file names." | "A record of who added, opened, changed or removed what, and when, and of who joined, left or was given a new role. It holds no test results and no file names." | The record holds more than the old words say | Reword |
| 10 | "On your phone only: your app lock, text size and language. Fingerprint or face data never leaves your phone. We only learn that the phone said yes or no." | "Kept only on your phone or in your browser: your app lock, and your choice of colours and light or dark. Fingerprint or face data never leaves your phone. We only learn that the phone said yes or no." | There is no text size or language setting. If the colour choice does not ship in v1, leave it out | Reword |
| 11 | "Your Google account: ... Your email is seen only by the family owner. Your name is seen by everyone in your family." | "Your Google account: ... Your email is not shown to your family. The app administrator can see it in the database. Your name is seen by everyone in your family." | No screen shows your email to the family owner | Reword |

### Where your data lives

| # | Old words | New words | Why | Recommendation |
| --- | --- | --- | --- | --- |
| 12 | "... Only people in your family can open it, using a link that works for 5 minutes." | "... In the app, only people in your family can open it, using a link that works for 5 minutes." | You and the storage companies can technically reach stored files | Reword |
| 13 | Heading "Your test results, medicines and details" | "Your test results and details" | No medicine lists | Reword |
| 14 | "A locked copy of your own records, so you can see them without internet. It is wiped when you sign out." | "A locked copy of your emergency card, and of the cards of the people you look after, so you can open them without internet. It is wiped when you sign out." | Only emergency cards are kept on the phone | Reword. Build offline reports later |
| 15 | "Your reports are read on your own phone. They are never sent to an AI company. On some phones, the phone's own built-in AI (Gemini Nano) helps read messy reports. It runs inside the phone. Anything it suggests is shown to you to check before it is saved." | "Your reports are read on your own phone. They are never sent to an AI company." | Gemini Nano is not in v1 | Reword. Add it back when built (people agree again) |

### Family visibility screen and privacy page

| # | Old words | New words | Why | Recommendation |
| --- | --- | --- | --- | --- |
| 16 | "In this app, everyone in your family can see every person's details, reports, test results, medicines, insurance and emergency card. This is how families share. It is not possible to hide one report from one person." | "In this app, everyone in your family can see every person's details, reports, test results and emergency card. This is how families share. It is not possible to hide one report from one person." | No medicine lists or insurance | Reword |
| 17 | "Everyone in your family can see every person's details, reports, test results, medicines, insurance and emergency card. It is not possible to hide one report from one person. Roles decide who can add or change things, not who can look." | "Everyone in your family can see every person's details, reports, test results and emergency card. It is not possible to hide one report from one person. Roles decide who can add or change things, not who can look." | Same | Reword |
| 18 | "You can change your mind at any time: Settings, Your privacy, Delete my account. That means leaving the family and deleting your data." | "You can change your mind at any time: Settings, Your privacy, Delete my account. That means leaving the family and deleting your data. If you are the family owner, first make someone else the owner." | The app refuses to delete an owner while others are in the family | Reword |
| 28 | "If you do not want a certain person to see your reports, do not join this family, or ask the owner to remove that person." | "If you do not want a certain person to see your reports, do not join this family, or ask the owner to remove that person. If you are already in the family, you can also ask to leave it, or delete your account." | People who are already members see this again when asked to agree. The same words are still shown to new people, so "do not join" stays. Leaving needs the owner's approval, so "ask to leave" | Reword |

### How long we keep it

| # | Old words | New words | Why | Recommendation |
| --- | --- | --- | --- | --- |
| 19 | "If you sign in with Google but do not finish joining, we keep your name and email from Google for up to 24 hours and then remove them. No account, profile or record is stored before you agree and join." | "If you sign in with Google but do not finish joining, we remove your name and email from Google within 3 days. No account, profile or record is stored before you agree and join." | The clean-up runs once a day and can start late | Reword |
| 20 | "After you delete your account, we keep a short record that a deletion was asked for and finished: the dates only, with no name and no email. We remove that record after 12 months. What you agreed to is deleted with your account." | "After you delete your account, we keep a short record that a deletion was asked for and finished: the dates, and whether you asked in the app or on the website, with no name and no email. We remove that record after 12 months. We also keep a small file with your random account number and the date for about 30 days after your data is removed, so that if we restore a backup we can remove your data again. What you agreed to for yourself is deleted with your account. Agreements you recorded for a child or another adult stay with them, without your name." | The app keeps these things and the text did not say so | Reword |

### Your choices, children, and deleting your account

| # | Old words | New words | Why | Recommendation |
| --- | --- | --- | --- | --- |
| 21 | "See or download everything we keep about you." | "Download your reports, test results, details and emergency card in Settings, Your privacy. For anything else we keep about you, ask the app administrator." | The download does not hold everything (for example what you agreed to) | Reword |
| 22 | "Withdraw your consent or delete your account: one tap, the same effort as joining. Withdrawing means ..." | The same, plus at the end: "If you are the family owner, first make someone else the owner." | Same reason as 18 | Reword |
| 23 | "A caregiver can keep a profile for an adult who has no phone only after that adult has heard these texts and agreed, and the caregiver has recorded it." | "A caregiver can keep a profile for an adult who has no phone only after that adult has heard what we keep about them, who can see it and where it is kept, and has agreed, and the caregiver has recorded it." | The caregiver reads a shorter script, not this whole page | Reword |
| 24 | "This will remove your name, your records and your files from this app. Your data, backup copies included, is gone within 30 days of your request. You can change your mind for 7 days." | The same, plus at the end: "If you are the family owner, first make someone else the owner." | Same reason as 18 | Reword |
| 25 | "Your family will see that you have left." | "You will no longer be shown in your family." | No message is sent to the family | Reword |
| 26 | "A record of your request keeps only the request date, the completion date and a number that does not identify you." | "A record of your request keeps only its dates, whether you asked in the app or on the website, and a number that does not identify you. It is removed after 12 months. A small file with your random account number and the date is also kept for about 30 days after your data is removed." | Same reason as 20 | Reword |
| 27 | "Last updated: 23 December 2026" | The day of publishing | | Reword |

All other sentences stay as they are.

### Things that must be true on the day of publishing (no new words)

1. The backup has run at least once.
2. The storage buckets are in Europe, as the text says.
3. The setting that deletes the small deletion file after 30 days is in place (sentence 20 and 26 depend on it), and the deletion job has the keys it needs.
4. The Activity list and the Reports screen have shipped.
5. You know how to do by hand: remove a report or result on request (1A, 2A), answer a request for data (21), remove deleted accounts again after restoring a backup (20), reply within 7 days.
6. A later feature that changes what is kept or who sees it applies to a person only after that person has agreed again.

