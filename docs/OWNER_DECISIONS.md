# Owner decisions

Open questions first, newest at the top. The owner answers inline under "Answer".

## Open
### OD-022: App name and Android package id (raised 19 Dec 2026)
Context: the package id is fixed forever once the first APK is signed and registered in the Android Developer Console. It is not needed until slice 10 (release).
Options: any name; package id in reverse-domain form, e.g. `in.<yourname>.familyhealth`.
Recommendation: pick it before slice 10; a neutral working id is used for development builds until then.
Cost of waiting: none until the first release.
Meanwhile: development builds use a placeholder id that is never published.
Owner, 23 Dec 2026: "When you reach 90% completion for the MVP phase and are less than 24 hrs from finishing everything, remind me again for the app name and package id. Will share it then." The team lead reminds the owner at that point and does not ask before it.
Answer:

## Decided (19 Dec 2026)
| Decision | Choice |
| --- | --- |
| Audience | About 15 family members, then friends' families; invite-only |
| Region | India: DPDP Act, mg/dL by default, ABHA later |
| Platforms | Android APK and web app now; iOS from the same code later |
| Distribution | Private signed APK on GitHub Releases; no store accounts yet; store rules still followed |
| Tech stack | TypeScript monorepo: Expo (React Native), React + Vite, shared core |
| Backend | Supabase free tier with a keep-alive job (Cloudflare Workers + D1 considered, not chosen) |
| Document storage | Cloudflare R2 first, then Backblaze B2 from about 9 GB on R2; strictly $0 a month |
| Card on file | Allowed, with billing alerts |
| Backups | Nightly encrypted database dump to B2, 7 days kept; documents: 30-day trash only |
| Encryption | Provider encryption + RLS in the MVP; on-device document encryption in v1.1 |
| Visibility | Every group member sees every profile; access per profile, not per document |
| Roles | Simple, group-wide matrix in docs/PRD.md: owner all; caregiver any profile; member own profile; viewer read-only |
| Groups | One group per person in the MVP; data model ready for more |
| Leaving | Allowed with the owner's approval; leaver takes own profile and documents |
| PDF optimisation | Automatic; blank, graph and summary pages removed; only the optimised copy kept |
| Verification | Confidence-based; uncertain values and AI suggestions wait for review |
| Deleted documents | 30-day trash; confirmed values stay, labelled "source deleted" |
| Handwriting | Stored and labelled; opt-in cloud reading later |
| Offline | Own records viewable offline; others' not cached |
| Doctor Mode | No lock; one person at a time |
| Languages | English at launch; Hindi in v1.1 |
| On-device AI | Gemini Nano in the MVP on supported Android phones |
| Sign-in | Google only in the MVP |
| Web framework | React + Vite (Next.js considered, not chosen) |
| Approval gate | Team stops for owner approval after the discovery documents |
| App name | Working name until the owner picks one |

## Entry template
### OD-xxx: <title> (raised <date>)
Context: <two sentences>
Options: A) ... B) ...
Recommendation: <option and why>
Cost of waiting: <what is blocked>
Meanwhile: <what the team does>
Answer:

## Decided after discovery (19 Dec 2026, owner: "go with whatever you recommend")
Details, reasons and alternatives are in docs/DISCOVERY_SUMMARY.md (D1-D21).
| ID | Decision | Choice |
| --- | --- | --- |
| OD-001 (D1) | Restore test | Monthly CI round trip with a throwaway key, pass/fail output only; owner restores a real dump by hand every quarter. No decryption key for stored dumps in CI |
| OD-002 (D2) | Missed-schedule watchdog | Free Cloudflare Worker cron: pings Supabase, checks heartbeats via `ops-status`, opens a GitHub issue and re-enables disabled workflows (one fine-grained token) |
| OD-003 (D3) | Document loss protection | Owner exports the family's data to an offline drive every quarter. Adds an owner-only "export everything I can see" to REQ-035 (approved scope addition; it does not widen who sees what) |
| OD-004 (D4) | Doctor Mode exit | Doctor Mode opens from the unlocked app; no lock and nothing editable while shown; leaving (button, system Back, home/recents) needs the app lock; closes to the lock screen after 10 minutes untouched. Web: no app lock, Back returns to the app, idle 10 min signs out the tab |
| OD-005 (D5) | Page text and pending values on Supabase | Stored, for family-wide search (REQ-012) and review on another device |
| OD-006 (D6) | Values to charts without review | Only confident values from digital PDFs (`auto_accepted`, drawn as unverified until confirmed); accuracy floors proposed after the first golden run and only ever raised |
| OD-007 (D7) | Offline scope | Own profile cached; emergency card only for profiles the user manages; the web caches nothing (REQ-030 is Android only) |
| OD-008 (D8) | Distribution | Limited distribution account (free, 50 devices); revisit before friends' families join |
| OD-009 (D9) | Children, managed adults, friends' families | No accounts under 18; child profiles by a caregiver with parent attestation and owner approval; managed adults need their recorded consent; relatives only until an Indian privacy lawyer reviews |
| OD-010 (D10) | Owner leaving or deleting | Owner must transfer ownership first (small new action, approved) |
| OD-011 (D11) | Member restoring others' uploads on own profile | No: matrix as written |
| OD-012 (D12) | Deletion timing | Live data purged by day 23, backups gone by day 30. Confirmation: shown at request time with the completion date (app and web); a final email only if a free sender is verified in slice 9 (team lead's call, as the summary left it open) |
| OD-013 (D13) | Optimisation failure | Store the original unmodified, labelled "Not optimised"; removal preview optional, counts always shown |
| OD-015 (D15) | Labels in filters | Fixed system list (document type, lab, doctor); no free-text labels in the MVP |
| OD-016 (D16) | Medicines | Suggested from printed prescriptions for confirmation, plus manual entry; handwriting never read |
| OD-017 (D17) | Maestro and API 36 | If Maestro cannot drive API 36, run Maestro on API 34 while building against API 36 |
| OD-018 (D18) | Test infrastructure | Local Supabase in CI; a second free Supabase project as staging; owner provides one Gemini Nano phone and one test Google account |
| OD-019 (D19) | Google sign-in E2E | Stand-in provider in CI plus a manual check by the owner each release |
| OD-020 (D20) | Screenshots | FLAG_SECURE on record screens; the visit summary is the way to share |
| OD-021 (D21) | Activity log retention | 12 months |

## Decided 20 Dec 2026
| ID | Decision | Choice |
| --- | --- | --- |
| OD-023 | Sizes before a look is chosen | Option B: every screen shown before a person has chosen a look (sign-in, invites, first-join consent, family setup FS-1, lock screen until CM-1 exists) uses the Standard scale (body 18 sp, 56 dp main buttons). The Calm scale (22 sp, 64 dp) applies only once Calm is chosen at setup. Owner: "the fonts and buttons are bigger than really required"; no standard requires the larger sizes. Options A keep, C Standard text with 64 dp buttons (design-manager's recommendation) and D a "Larger text" switch were not chosen. Supersedes the design-manager's Calm-for-everyone approval and design review B5 (docs/design/reviews/slice-2-build.md) |
| OD-024 | Android design screenshots in CI | Only on request (PR label `design-screenshots`, or a manual run with `design_screens` ticked) and in the nightly run; not on every push (docs/CI.md) |
| OD-025 | Joining rate limits | `prepare-invite` and `invite-preview` allow 30 an hour per network address (was 10 and 20), because relatives often join from one Wi-Fi or a mobile carrier's shared address; 10 an hour per Google account (`prepare-invite`) and per invite token (`invite-preview`) stay as the abuse controls. Owner: "Raise it to 30" |

## Decided 22 Dec 2026 (design)
The owner reviewed three design directions, showed them to family members, and chose. Recorded from the team
lead's relay of the owner's message, 22 Dec 2026.

| ID | Decision | Choice |
| --- | --- | --- |
| OD-034 | Layout and visual direction | Direction C ("Clear range": grouped lists, large titles, status pills, a range line on each value) is final. Spec: docs/design/tokens.md, docs/design/c-layout-components.md |
| OD-035 | Colour choice | People can choose the colour scheme: Cool (direction C's colours, the default) or Warm (direction B's colours on C's layout). Light or dark is a separate choice. Saved on the device, so the app always opens in it. Spec: docs/design/appearance.md |

## Decided 22 Dec 2026 (v1 scope)
Owner, 22 Dec 2026 (spelling tidied): "my primary goal is to build an app where I can easily visualize years worth of lab test
results in timeseries format... follow best practices and security guardrails and make it look like a professional app from the
go, but I am willing to compromise on features in v1." Then: "Doctor mode can definitely wait. PDF reports is good enough for v1.
While I test the prod version with my family, you can build the scan part. Auto-accept is fine if the app is confident of what it
has read. If there is doubt (accuracy floor), manual confirmation remains."

The scope below is the team lead's proposal, which the owner agreed. PR names and the full list are in
docs/stories/SLICE5_6_PLAN.md, "v1 scope (22 Dec 2026)". No story's acceptance criteria change; only the release a PR ships in.

| ID | Decision | Choice |
| --- | --- | --- |
| OD-026 | v1 scope | **v1 (the MVP release):** everything merged by 22 Dec 2026, plus the PRs in flight: S5-A7, S5-A8, S5-A9, S5-A11 "Values to check", S5-B4 to S5-B9 and the auto-accept floors (OD-027); S5-A10 is merged. Input in v1 is digital PDF reports only: photos and scans are stored but not read. Quality and security bars are unchanged. **v1.1:** S5-B10 (the report page, "See on report"); S6-A1 (scans and photos with OCR), built right after v1 while the owner tests v1 with the family; S6-A2 to S6-A6; S6-B1 and S6-B2 (Doctor Mode); S6-B3 to S6-B5 (search, filters, trash); slice 7 as already planned (SLICE5_6_PLAN.md TL-2). Moves two 19 Dec items from the MVP to v1.1 without changing them: Doctor Mode (the "Doctor Mode" row and OD-004) and Gemini Nano (the "On-device AI" row) |
| OD-027 | Auto-accept floors (closes SLICE5_6_PLAN.md O1, option A) | Values the app is confident about are auto-accepted, using floors set from the golden-run evidence (docs/architecture/DOCUMENT_PIPELINE.md 9.5) and only ever raised (OD-006). Doubtful values, below the floor, still go to manual confirmation. The floor numbers and their evidence come in the floors PR; none is fixed here |
| OD-028 | Recompressing scans (SLICE5_6_PLAN.md O2) | Stays B: no recompression of scans, page removal only |

## Decided 22 Dec 2026 (consent texts and deletion)
Owner answers of 22 Dec 2026 to the consent-text questions (STATUS item 3). Wording is the compliance reviewer's reading, not legal advice.

| ID | Decision | Choice |
| --- | --- | --- |
| OD-029 | Grievance and privacy contact | The owner, by name and personal email (kept out of git: the repository is public). The committed texts say "the app administrator" and point to the Privacy page and Settings, Your privacy. The name and email reach the app as public build values (`VITE_PRIVACY_CONTACT_NAME`, `VITE_PRIVACY_CONTACT_EMAIL`; mobile `EXPO_PUBLIC_...`), not through git and not through a database function (STORY-086 pins that anon can run only `ping()`). Showing that line is not built yet: see docs/compliance/consent-texts/README.md, "When each promise becomes true" |
| OD-030 | Where the data is kept | **DECIDED 23 Dec 2026, option A.** Report files stay on Cloudflare R2 and Backblaze B2, outside India, at $0 a month; the database (values, people, accounts) stays in Supabase Mumbai. Owner's reason: cost; in v1 only the owner's family uses the app; "If it ever becomes open to public, we'll review this decision." **Review trigger: before any public or store release** (and before anyone outside the family is invited; OD-009). The privacy text says "outside India, in Europe" for both buckets (team lead's proposal): an R2 Europe location hint or `eu` jurisdiction and B2's EU region. **UNVERIFIED:** that those options exist and cost nothing (developers.cloudflare.com and backblaze.com were not reachable on 23 Dec 2026), and DPDP s.16 and rule 15 on transfers abroad were not re-read (official and mirror hosts unreachable); the 19 Dec reading in CONSENT.md stands, with counsel to confirm. When the owner creates the buckets, record the actual regions in docs/PROD_SETUP.md step 7; if they differ from Europe, tell the team lead before the text is published (a new text version) |
| OD-031 | Retention of consent and deletion proofs | "Whatever Indian law requires", at the minimum. Kept after deletion: only the deletion-request row (dates and channel, no name, no email, no health data), removed 12 months after it completes (migration `20261222090000`). What a person agreed to is deleted with the account. The 12 months follows rule 8(3) of the DPDP Rules 2025 as secondary sources describe it; **UNVERIFIED**: dpdpa.com, meity.gov.in and egazette.gov.in were not reachable on 22 Dec 2026, so the Gazette text was not read. Also not verified: whether a longer duty applies to a fiduciary (sources say the 7-year consent record duty is for Consent Managers). Counsel to confirm |
| OD-032 | Telling people about policy changes | Compliance wording accepted: "We tell you in the app and ask you to agree again before a change that affects what we keep or who can see it." The app does not do this yet (SLICE2_ACCEPTANCE.md leaves re-consent open), so it is a promise that must be built before the text is published |
| OD-033 | Account-deletion email (OD-012) | Option A: in-app completion screen with the date, plus a manual follow-up message from the owner. No email sender in v1; decide again before any store release (Google Play and Apple review). Official policy pages were not reachable on 22 Dec 2026 |

## Decided 23 Dec 2026 (auto-accept from day 1; correcting and deleting, with a reason)
Owner, 23 Dec 2026: "Confident values can go into charts from day 1. People should be able to correct values if they notice an
error despite the app's high confidence in having read the right value. So editing capability should be there. So should the
capability to delete a report or for that matter a specific reading at any point. But they should enter a reason for making any
change and that be logged so it can retrieved and reviewing in the future if required."

| ID | Decision | Choice |
| --- | --- | --- |
| OD-036 | Auto-accept in v1 | On from the first release: values at or above the floors (OD-027) go into charts without a person confirming them. This is the owner's decision in docs/architecture/auto-accept-floors.md section 6, point 2, and it replaces point 3 (a check on real reports first). Point 1 stays: the switch goes on only after the security findings listed there are fixed. Team lead: it also goes on no earlier than correcting (OD-037) works, because the owner's decision rests on it |
| OD-037 | Correcting and deleting | In v1, on web and Android: correct a value that is already in the charts, also an auto-accepted one; delete one reading; delete a report; at any time. Each change needs a reason, and the change and its reason are logged so that they can be looked up and reviewed later. Who may do it follows the role matrix in docs/PRD.md, unchanged. This moves work from v1.1 to v1 (S5-B10's edit controls, STORY-081) and replaces "no confirmation is asked" in STORY-081 AC1: the reason is asked |
| OD-038 | Two details of OD-037 | Owner, 23 Dec 2026: "When source is deleted, values should remain in chart, yes. No need to change my earlier stance here." and "No need for reason in this case" (correcting a doubtful value in "Values to check", before it is in any chart). So: the readings of a deleted report stay, labelled "source deleted" (REQ-032 unchanged); a change made in "Values to check" is logged with the old and new value but asks for no reason |
| OD-039 | Deleting moves to v1.1 | Owner, 23 Dec 2026: "Move 11,12,13 to v1.1", which on the list they were given were: delete one reading (STORY-115), delete a report with the 30-day Trash (STORY-081) and the screen that shows who changed what and why (STORY-116). This changes OD-037: v1 has correcting a charted value with a reason, and records it (STORY-113, STORY-114); deleting and the screen follow in v1.1. Known effect, told to the owner: until v1.1 a report uploaded by mistake cannot be removed in the app. Auto-accept (OD-036, STORY-117) stays in v1, the owner said the same day ("Keep 14 in MVP"), after hearing that a misread value can then be corrected but not removed until v1.1. Team lead, not yet told to the owner in these words: this also holds for a result of another person that lands in the wrong chart. Until v1.1 the operator removes it on request (runbook, STORY-109 contact), and recorded corrections are visible in "Download my data" |

Still open with the owner (asked 23 Dec 2026): whether restoring a deleted report needs a reason. Recommended: no.

## Decided 25 Dec 2026 (the answers that v1 waited for)
Owner, 25 Dec 2026: "Accept the lower number, blank pages only, scanner to v1.1. The app name can simply be Family Health Records. Let's go with package id
you suggested." The privacy contact was given in the same message and stays out of git (OD-029).

| ID | Decision | Choice |
| --- | --- | --- |
| OD-040 | Floor for values without a check | The owner accepts what the app path reaches with the safe rules: **107 of 160 test values on the web and 102 on Android, none wrong**, in place of the 120 agreed earlier (OD-027, OD-036). These two numbers are the new floor of gate G28 and, as before, are only ever raised (OD-006); "none wrong" is unchanged. The confidence floors in `thresholds.json` are not touched. The other conditions for the switch (STORY-117, auto-accept-floors.md section 6) stay |
| OD-041 | Page removal | **Only blank pages are removed.** Graph and summary pages stay in the saved report. Reason told to the owner: every rule tried for those also removed pages with patient information. This changes REQ-004 and STORY-007 AC3 and AC7, the app's words and the privacy text |
| OD-042 | Invite scanner inside the app | v1.1. In v1 the phone's own camera app reads the same code. The App Link (the other half of STORY-067 AC10) stays in v1 |
| OD-043 | App name and package id (closes OD-022) | Name: **Family Health Records**. Package id: **`in.rahuldawda.familyhealth`** (exact spelling confirmed by the owner on 25 Dec 2026). It can never change after the first release |
| OD-044 | Privacy contact (changes OD-029) | A contact name and a mailbox made for this app, in place of the owner's own name and personal email. The owner adds both as repository secrets; they are never written in this repository |
| OD-045 | The words v1 ships, and three questions on them (words changed by OD-048 and OD-049) | Owner, 25 Dec 2026, asked "Do you approve the words, with yes to all three?" on compliance's page of changed sentences: "Yes to all 3." (relayed by the team lead). The words as sent are approved, unchanged: versions `privacy-ccac321e`, `family-0f3fc767`, `managed-7fd51e33`, `parental-a8bb4b97` (`docs/compliance/TEXT_CHANGES_FOR_OWNER.md`; the page listed the changed sentences, the others stay as they were) and the screen lines listed there. (1) We reply in 7 days, and remove or explain within 30. (2) A team-style contact name is enough for family use. (3) Everyone in the family can read a result's old value and the reason typed. **Caveat:** this is not legal advice and no lawyer has read the texts; a lawyer looks before anyone outside the family joins. A change of even one word needs the owner again. Approval is not the compliance sign-off for publishing, which also waits for the conditions in `docs/compliance/consent-signoffs.txt` |
| OD-046 | Where "Values to check" stands on Home | Owner, 25 Dec 2026, asked "Should I move 'Values to check' above the results on Home for version 1?" with a picture of both: "Go with design's recommendations". So, in v1, on the web and on Android, in Standard and Calm: while a value waits, the card as it is stands above the results; when nothing waits it is gone. On the wide Standard web page it stays beside the results. The results start about a third of a screen lower meanwhile, which the owner was told. Home must not jump after the last value is checked. A shorter line in place of the card is for v1.1, if the family finds the card heavy |
| OD-047 | Where the locked copies of the backup key and the signing key stay | Owner, 1 Jan 2027: "Let's go with the google drive and phone download option itself." The owner had been told that a family member's computer would be safer, and that a managed computer's administrators may see what is typed. So: the owner's own Google Drive and phone, made with `ops/setup/keys.mjs`; the two passwords are written down elsewhere. Changes the two USB drives of ADR-encryption-readiness B2. Real reports and a real restore stay on a device that only the family manages |
| OD-048 | The first eight new sentences of the privacy texts, and two checks | Owner, 1 Jan 2027, asked "Do you approve all 8 new sentences for the privacy texts?": "I aprove the privacy sentences." These are parts A (without its last row) and C of `docs/compliance/TEXT_CHANGES_FOR_OWNER.md`. The same day the owner looked at the file store and sent a test mail to the privacy contact: "The storage is private and the test mail arrived". The owner also read its location: "Western Europe" |
| OD-049 | Twelve more sentences, and whom the owner's copy leaves out | Owner, 1 Jan 2027, after every sentence had been checked (`docs/compliance/SENTENCE_CHECK_2027-01-01.md`): "I approve all 12 sentences, and yes, leave them out". So: (1) the sentences P1 to P12 in part D of `TEXT_CHANGES_FOR_OWNER.md`; with OD-048 they make the versions `privacy-5a0eaba0`, `family-dfeb4538`, `managed-086e0dea`, `parental-fab506db`, which replace those of OD-045. (2) Mails to the privacy contact are kept until the request is done and at most 12 months; the owner deletes old mails by hand (`docs/PROD_SETUP.md`, step 14). (3) A person whose consent is withdrawn is left out of any new copy of the family's records that the owner downloads. **Caveat:** as OD-045: not legal advice, no lawyer has read the texts, a change of even one word needs the owner again, and this is not the compliance sign-off |
| OD-050 | One more sentence on the family copy | Owner, 1 Jan 2027, asked "Do you approve this sentence?": "I approve the sentence." So the page of the owner's family copy, in both apps, and its README.txt always say: "People whose consent was withdrawn are not in this copy." |
| OD-051 | The last 21 wordings about data and privacy | Owner, 1 Jan 2027, asked "Do you approve all 21 new wordings for the two apps, the privacy and consent texts, and the README in the saved copies?": "I approve all 21". Every other sentence about data and privacy in both apps and in the README of the saved copies had been compared with the code; 21 places said too much or too little. The words: `docs/compliance/TEXT_CHANGES_FOR_OWNER.md`, part E. Two are in the consent texts (`policy.choices.c1`, `consent.role.owner.meaning`), so the privacy and the family text get new versions, which replace those of OD-049. **Caveat:** as OD-045 and OD-049 |
| OD-052 | Real reports before there is a private computer for a restore | Owner, 1 Jan 2027, asked whose own computer could be used for an emergency restore: "I should have my own personal laptop in about a month so until then, I accept the risk." Real reports may go in before then, once the three checks at the end of `docs/ops/NEW_GOOGLE_ACCOUNT.md` have passed. The nightly encrypted backup and the monthly automatic restore test go on. Until then a hand-made restore (`docs/ops/RESTORE.md`) needs another private computer, and never one that someone else manages. The report files have no second copy yet, so people keep their originals. Look at it again around 1 Feb 2027. |
| OD-053 | Check many values at once | Owner, 1 Jan 2027, on the first real report: "Yes, I approve this. It is much needed. Checking and approving one value at a time is too cumbersome. I simply gave up half way through ... It needs to be a lot simpler." One page per report. Clearly read values are ticked in small groups (8 on a laptop, 5 on a phone) with one button, after every row of the group was on screen. Doubtful values and tests the app does not know get their own tick. Nothing is ticked in advance and no button ticks the whole report. Replaces "one value per screen, no confirm all" (STORY-014). |
| OD-054 | Any printed test can be saved | Owner, 1 Jan 2027: "I have no option to add new parameter." A test that is not in the dictionary is kept under its printed name, with its own chart, for that person. A value the app missed can be typed in and is marked as typed by hand. |
| OD-055 | The owner's own report may be used to improve the reading | Owner, 1 Jan 2027, shared one report in the session with the team: "I'm sharing it here because i don't care. There is nothing confidential about it. It should help constructing a more enriched list." This is one exception to "no cloud AI on health data", for this one report and this purpose. The file, its values, the person and the laboratory never go into the repository. Nobody else's reports may be shared this way, and the app itself still sends no health data to any AI. |
| OD-056 | Sidebar and invite page | Owner, 1 Jan 2027, after the first look at the website: a sidebar in two states (icons only; icon and name), the account at its bottom in both, and an invite page titled with the family's name, without repeated text. The same check for repeated text on every screen. |
| OD-057 | The website is for laptops and for people used to websites | Owner, 1 Jan 2027: "the web app doesn't use the real estate available efficiently enough ... The font throughout the app is too big for my liking. Too much space on left and right is left alone. I'm not happy with the UX of most of it. Elderly folks are never going to use the web version". On a laptop the website gets smaller text and controls and uses the whole width. Android keeps its sizes. The owner saw the pictures on 1 Jan 2027, not in full detail ("I haven't thoroughly reviewed the new screens you posted but I'm happy to see better use of real estate. Proceed with implementation."), so the recommendations in them stand and the built pages are shown to the owner as they come. |
| OD-058 | The app makes uploaded PDFs smaller | Owner, 1 Jan 2027: "I'd like the app to automatically compress the uploaded PDF so it doesn't lose fidelity but reduces pdf size considerably." Replaces OD-028 (no recompression). Text, numbers and lines are never changed; only pictures inside the file are made smaller. Where the text itself is a picture (a scan), it must stay as readable as before. |
| OD-059 | The range bar shows how far | Owner, 1 Jan 2027: "the visual is misleading ... I need more accuracy there. If in range, I need to know if it is closer to lower end or higher end. Same with out of range values. If they're way too out of range, the visual should depict it." and "In some cases, the bar is not shown at all, even if the parameter has a genuine range." The mark stands at the value's true place, inside and outside the range. Replaces the rule that every value outside the range has one fixed place (tokens.md 4.3, C1). Words stay as they are: the app says High or Low, never how serious it is. Every value with one printed range it can be compared with has a bar. |
| OD-060 | The app gets its own face | Owner, 1 Jan 2027: "the emergency card UI is too plain and boring ... show it like an actual card with some colors" and "there is no taste as such, like a brand. I can look at a screenshot of an iphone and instantly tell it is an apple product." Three directions are drawn and the owner chooses one before it is built. Replaces the "restraint" rule in tokens.md section 1 (one accent, no decorative colour). Contrast, status by word, shape and colour, and $0 cost stay. |
| OD-061 | Large text only in Calm | Owner, 1 Jan 2027: "even on the android app, only calm mode can have bigger font (don't change anything there). The regular mode should be like a regular app in its font sizing. Don't over optimize for the elderly at the cost of everyone else. The calm exists for them. Let the regular mode be for regular people". Changes OD-057, which kept Android's sizes. Calm stays exactly as it is. |
| OD-062 | The team builds the new designs without waiting for the owner | Owner, 1 Jan 2027, away overnight: "if you're clear, go ahead and implement the new designs if you and the design manager approve. If I don't like the outcome, we'll rework things. It is easier to provide feedback when I can play with software rather than making assumptions from screenshots." This covers the visual identity (OD-060; the owner no longer chooses from pictures first), the laptop layout, the sidebar, the invite page, the range bar and the text sizes. It does not cover consent and privacy words (OD-045), or the owner's approval of a deployment or a release. |
| OD-063 | The first Android release waits for the new designs | Owner, 1 Jan 2027: "If Android can't be released tonight, then let's implement fixes and the new designs from web feedback into android as well and release tomorrow itself." So version 0.1.0 is built from a commit that holds the reading fixes and the new designs on Android too. |
| OD-064 | Twelve shortened texts about data and sign-in | Owner, 1 Jan 2027, asked "May I use these 12 shortened texts, once our privacy reviewer agrees?" (two of the twelve were quoted, the others described by page; told that one is on the consent page, so everyone who joined agrees again): "Yes, use the 12 shortened texts once privacy reviewer approves." The list goes to the owner with the next report. Any other change to these texts still needs the owner (OD-045). |
| OD-065 | Far less text on the screen | Owner, 1 Jan 2027: "feedback on volume of text. It felt more than it needed to be. Please refer to some of the best websites and apps out there and see how they manage to make the apps intuitive with minimal text on screen." |
| OD-066 | Elegant, not colourful; the new look is shown before it is built | Owner, 1 Jan 2027, after seeing the coloured brand design: "they're terrible. The pink and yellow and that color overload is too much. I need it all to look elegant, not a color blast in my face. Go back to the drawing board. Don't proceed with these even if design manager approves ... I want an elegant looking website and app with elegant colors, spacing, styling, and font. Don't overoptimize regular view for elderly people. Review how some of the best apps out there built their UI/UX. Take CRED for example, or iphone." The three brand directions are dropped. For the visual identity (OD-060) this takes back the permission in OD-062: the owner sees the new look and says yes before it is built. The team reads "these" as the brand designs only, so the sidebar, the laptop layout, the range bar and the text sizes go on. |
| OD-067 | The new look: version A, phone Home as in version B, and a choice of colour | Owner, 1 Jan 2027, after seeing two elegant versions as pictures: "Is it possible for users to choose which color or color theme they want? Green, wine red, blue or something else? Otherwise, either is fine. I prefer not having the app open to the emergency card. It's a nice to have feature in the first place so prefer B in this regard. Also, the alignment of values on home screen in Android is better with design B so consider that. Beyond that A is fine. The chart on home is good." So: version A is built (pale ground, fine serif for names and numbers, chart beside the list on a laptop); on the phone the emergency card is small and never opens the page, and the rows follow version B; each person chooses a colour for the few coloured parts (green is set at the start). This is the yes that OD-066 asked for, and it replaces the Cool/Warm choice (OD-035). |
| OD-068 | Calm keeps only its text sizes | Owner, 2 Jan 2027, asked "May Calm get the new colours and the new card?": "Yes of course. When I said don't change, I only meant that calm can retain font sizes of today." So Calm gets the new colours, the choice of colour, the new emergency card and the accurate range bar. Its text sizes stay as they are. This narrows OD-061. |
| OD-069 | The owner's design expectations | Owner, 2 Jan 2027: "I thought about why the app design felt off to me and have drafted expectations of you, the design manager and the product designer. Read through them thoroughly, share it with the relevant agents, put it in the right md file so there is no scope of drifting." The text stands word for word in `docs/design/DESIGN_EXPECTATIONS.md` and binds every change to a screen: audit first, report the findings, then change, then verify in the running app, with pictures before and after at laptop, tablet and phone width. The look stays the one chosen in OD-067. The reference the text mentions has not reached the team. |
