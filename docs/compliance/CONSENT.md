# Consent, children, withdrawal, grievance and breach response (DPDP)

Owner: compliance-reviewer. Slice 0 draft, 19 Dec 2026. Draft screen text for design and the future privacy policy; not final copy.

**This is compliance guidance, not legal advice. A qualified Indian privacy lawyer must review this document before friends' families are invited or any public release. Statements about what a rule "means" are our reading, not an authoritative interpretation.**

## 0. Legal position in one page

### 0.1 Rule status as checked on 19 Dec 2026

| Item | What we found | Source (accessed 19 Dec 2026) |
| --- | --- | --- |
| DPDP Act 2023 | In force in part. Section references below were read on the dpdpa.com mirror; the official gazette text was not reachable (HTTP 403 on meity.gov.in). | https://www.dpdpa.com/dpdpa2023/ |
| DPDP Rules 2025 | Notified in the Gazette on 13 or 14 November 2025 (sources disagree by one day; PIB says 14 Nov). | https://pib.gov.in/PressReleasePage.aspx?PRID=2190655 (page blocked: HTTP 403; date from search summaries, secondary) |
| Phased start (Rule 1) | Rules 1, 2 and 17 to 21 apply from publication. Rule 4 (consent managers) applies one year after publication, about 13/14 Nov 2026: already passed. Rules 3, 5 to 16, 22 and 23 apply 18 months after publication, about 13/14 May 2027. | https://www.dpdpa.com/dpdparules/rule1.html |
| Possible earlier date | In Jan 2026 MeitY consulted on cutting the 18 months to 12; I found no confirmation that this was notified. A secondary article says a Removal of Difficulties Order of 5 Oct 2026 (gazetted 7 Oct) schedules sections 9 and 10 of the Act for 13 March 2027. Not verified at a primary source. | https://chambers.com/articles/meity-plans-to-cut-short-dpdp-compliance-timeline-and-notify-cross-border-restrictions-for-sdfs ; https://www.india-briefing.com/news/dpdp-removal-of-difficulties-order-2026-consent-data-audit-47274.html/ |
| **Our decision** | Build as if all rules apply today, because invited friends' families are real people and the earliest plausible date (13 Mar 2027) is under three months away. OPEN: owner to confirm. | n/a |
| Official dates to verify before slice 1 closes | MeitY gazette and Digital India notices. | not verified |

### 0.2 Rules that shape the product

| Reference | Plain meaning | Source |
| --- | --- | --- |
| Act s.3(c)(i) | The Act does not cover "personal data processed by an individual for any personal or domestic purpose". Family-only use by an individual may be excluded; a service run for several families probably is not. | https://www.dpdpa.com/dpdpa2023/chapter-1/section3.html |
| Act s.6(4)-(6) | Consent can be withdrawn at any time, as easily as it was given. After withdrawal we stop (and our processors stop) within a reasonable time. Earlier processing stays lawful. | https://www.dpdpa.com/dpdpa2023/chapter-2/section6.html |
| Act s.6(10) | If consent is disputed, we must prove that notice was given and consent obtained. Hence consent records (section 6). | same |
| Act s.9(1)-(3) | Before processing a child's data (under 18) or a person with a lawful guardian because of disability, get verifiable consent of the parent or guardian. No processing likely to harm a child's well-being. No tracking or behavioural monitoring of children, no targeted ads. | https://www.dpdpa.com/dpdpa2023/chapter-2/section9.html |
| Rule 3 | Notice must be understandable on its own, itemise the data, state each purpose and what the data enables, and give a link to withdraw consent, use rights and complain to the Board. Withdrawal must be as easy as giving consent. | https://www.dpdpa.com/dpdparules/rule3.html |
| Rule 6 | Reasonable security: encryption/masking/tokens, access control, logging and monitoring, backups for continuity, one-year log retention, processor contracts. | https://www.dpdpa.com/dpdparules/rule6.html |
| Rule 7 | Breach: tell each affected person without delay, tell the Board without delay, and send the Board a detailed report within 72 hours of becoming aware. | https://www.dpdpa.com/dpdparules/rule7.html |
| Rule 8 | Erasure after the Third Schedule period (large e-commerce, gaming, social media classes; not obviously us) with 48 hours notice; and a one-year minimum for traffic data and logs for the Seventh Schedule purposes. | https://www.dpdpa.com/dpdparules/rule8.html |
| Rule 10 | For a child: "appropriate technical and organisational measures" to get the parent's verifiable consent and to check the parent is an identifiable adult (18 or over), using reliable details already held, details the person volunteers, or a virtual token from an authorised entity (including DigiLocker). | https://www.dpdpa.com/dpdparules/rule10.html |
| Rule 11 | For a person with disability and a lawful guardian: check the guardian was appointed by a court, designated authority or local level committee under the relevant law. | https://www.dpdpa.com/dpdparules/rule11.html |
| Rule 12 | Some classes of fiduciary and purposes are exempt from Act s.9(1) and (3) under the Fourth Schedule. Schedule text not read; we do not rely on it. | https://www.dpdpa.com/dpdparules/rule12.html |
| Rule 14 | Publish how to make rights requests; answer "within a reasonable period not exceeding ninety days"; the person may nominate someone to exercise their rights. | https://www.dpdpa.com/dpdparules/rule14.html |
| Rule 9 | Publish contact details of a person who can answer questions on processing. Text not read this session (title only). | https://dpdpa.com/dpdparules.html |
| Rule 15 | Transfers outside India subject to requirements the government may set. Text not read. | same |
| Penalties | Act schedule sets large monetary penalties (up to a stated maximum per breach type). Figures not verified this session; do not quote them in user text. | not verified |

## 1. Consent screens (plain English, about reading age 12, large text)

**The words people see are in `docs/compliance/consent-texts/` (newest: 1 Jan 2027, OD-048 and OD-049).** The words in this section are the first drafts of Dec 2026; several are no longer right.

Design rules: one idea per screen; text size follows the device; every screen has "Read aloud" support through the screen reader (REQ-028); no pre-ticked boxes; each choice is a button the person presses, not a scroll-to-bottom; "Not now" always exists and leads back to sign-in. Language is English at launch (owner decision); Hindi in v1.1 must carry the same legal meaning, translated by a human and reviewed.

### 1.1 Screen C1: Welcome and sign-in (before Google opens)

> **Family Health Records**
> This app keeps your family's medical reports in one safe place, so you can see them and show a doctor.
> To use it you need an invitation from someone in your family.
> We use your Google account to sign you in. We get your name, your email and the link to your profile picture. We ask Google for nothing else. We do not see your Google emails, photos or contacts.
> [Continue with Google]  [Read how your data is used]

### 1.2 Screen C2: What we keep (Rule 3 itemised notice)

> **What this app keeps about you**
> - Your name and email from Google.
> - Details you add: age, blood group, allergies, medicines, insurance, emergency contact.
> - The medical reports you add (photos and PDFs) and the test results read from them.
> - A record of who added, opened or deleted what.
>
> **Why:** to show your reports and your test results over the years, and to show them to a doctor when you choose.
>
> We do not sell your data. We do not show ads. We do not use your data to train anything.
> [Continue]  [Back]

### 1.3 Screen C3: Your family can see this (whole-family visibility)

> **Everyone in your family sees everyone's reports**
> In this app, every person in your family can see every person's details, reports and test results. This is how families share. It is not possible to hide one report from one person.
>
> Today your family has [N] people: [names, roles].
> - **Owner:** can see and manage everything, and can save a copy of the family's records to an offline drive (OD-003).
> - **Caregiver:** can see everything and add reports for anyone.
> - **Member:** can see everything, and add or change their own.
> - **Viewer:** can only look.
>
> If you do not want a certain person to see your reports, do not join this family, or ask the owner to remove that person.
> You can see who looked at what in the **Activity** list.
>
> [ ] I understand that everyone in my family can see my reports   <- unticked, must be ticked by the person
> [I agree]   [No, do not join]

**The number of people** shows only to a person who joins: there the server counts every member (`invite_preview`). Someone who agrees again, or keeps an account they had asked to delete, sees no number. The app could count only the rows that person may read, and those leave out members whose own consent does not stand right now, so the number could be too low. The consent does not need the number: the sentence that everyone in the family can see every person's details and reports always shows.

Rationale: owner decision "Visibility: every group member sees every profile" is fixed. DPDP consent must be informed and specific; this screen is how a fixed visibility rule becomes valid consent. If a person declines, they cannot use the app (no partial visibility) — this is allowed because the visibility is the core of the service, but it is a compliance risk (see 8.1).

### 1.4 Screen C4: Where your papers are, and no cloud AI

> **Where your data lives**
> - **Your reports (files):** kept in private storage at Cloudflare (and, later, Backblaze). Each file has a random name. Only people in your family can open it, using a link that works for 5 minutes.
> - **Your test results, medicines and details:** kept in a database at Supabase, in India (Mumbai).
> - **On your phone:** a locked copy of your own records, so you can see them without internet. It is wiped when you sign out.
> - **Backup:** every night the database is copied, locked with a secret key, and kept for 7 days. Files are not backed up. Deleted files stay in the bin for 30 days.
>
> **No cloud AI.** Your reports are read on your own phone. They are never sent to an AI company. On some phones, the phone's own built-in AI (Gemini Nano) helps read messy reports. It runs inside the phone. Anything it suggests is shown to you to check before it is saved.
>
> Some storage companies may be outside India: Cloudflare and Backblaze keep the report files outside India, in Europe (OD-030, decided 23 Dec 2026; the region options are UNVERIFIED, record the real regions at bucket creation).
> [Continue]  [Back]

### 1.5 Screen C5: Camera and file access (shown before the system prompt)

> **Add reports**
> To scan a report, the app needs the camera. To add a photo or PDF, you choose it from your phone; the app sees only what you choose.
> [Allow camera]  [Choose files instead]

### 1.6 Screen C6: Not a medical device (shown at first run and kept in Settings, Doctor Mode footer, visit summary, emergency card)

> **Please read**
> This app is **not a medical device**. It stores your reports and shows the numbers that are printed on them. It does not diagnose, treat, or give medical advice. Numbers read by the app can be wrong: always check them against your report.
> **Always consult a doctor** before making any health decision.
> [I understand]

(Wording matches Google's health policy requirement for a "not a medical device" statement and a consult-a-professional reminder, answer/16679511, and Apple 1.4.1, checked 19 Dec 2026.)

**Open for counsel (23 Dec 2026).** `disclaimer-ca2e694a` is signed off (`consent-signoffs.txt`) as a true description of what the app does. The sign-off does not decide the legal point: whether "this app is **not a medical device**" is correct under Indian medical-device law is **unverified**; no official source was checked. Compliance guidance, not legal advice. Counsel to confirm before friends' families are invited.

### 1.7 Screen C7: Emergency card and emergency contact

> **Emergency card**
> This card shows your blood group, allergies, conditions, medicines and one contact person. Your own card, and the cards of people you look after, are saved on your phone so they work without internet. Anyone holding your unlocked phone may be able to open them. The saved copy is locked, and the app removes it when you sign out.
> If you look after other people, their cards, with their names and dates of birth, are saved the same way on your phone. They are removed when you sign out, stop looking after that person, or that person's consent is withdrawn.
> The contact person is someone you choose. Please tell them you have added their name and number. [ ] I have told them.
> [Save]  [Skip for now]

### 1.8 Screen C8: Your rights (Settings, Privacy; also linked from every screen above)

> **Your choices**
> - See or download everything we keep about you: **Download my data**.
> - Correct anything wrong: edit it in the app.
> - **Withdraw consent / delete my account:** one tap, same effort as joining.
> - Name someone who can act for you if you cannot: **Nominee** (OPEN: see 8.5).
> - Complain: write to **[grievance contact, owner to fill in]**; we reply in 7 days and fix or explain within 30 days (our commitment; the law allows up to 90 days, Rule 14(3)). You can also complain to the Data Protection Board of India.

### 1.9 Screen C9: Delete my account

> **Delete your account**
> This will remove your name, your records and your files from this app. Your data is removed within 23 days, and every backup copy is gone within 30 days. You can change your mind for 7 days. Removal starts on day 8 and is complete by day 23; every backup copy is gone by day 30. This screen shows both dates when you confirm (OD-012).
> - Reports you added for other people stay with them.
> - Your own reports are removed.
> - Copies in our nightly backup expire on their own; all are gone within 30 days of your request.
> - Your family will see that you have left.
> [Delete]  [Keep my account]

## 2. Adults with their own account (the normal path)

1. Owner invites by link or QR (7 days, one use).
2. Invitee opens the link, then sees C2, C3, C4, C6 in order BEFORE any account or profile row is created. Each acceptance is recorded (section 6) with text version, time and the account.
3. Their own profile is created. They can change nothing about others' consent.
4. When anyone is added to a group that already has data, existing members are told. An existing member who agrees again later sees the C3 text without a number (section 1.3). If a new person joins, existing members get a notice "[Name] joined your group and can now see your papers" and may remove consent by leaving. OPEN: whether existing members must re-consent (compliance recommendation: notice, not re-consent, because consent C3 named the group rule; counsel to confirm).

## 3. Children (under 18): verifiable parental consent

### 3.1 What the law requires (Act s.9, Rule 10)

Before processing a child's data we need verifiable consent of the parent or lawful guardian, after checking the parent is an identifiable adult by one of: reliable details we already hold, details they volunteer, or a virtual token from an authorised entity such as DigiLocker. No tracking or behavioural monitoring of children and no targeted ads (s.9(3)).

### 3.2 How the app works for a child (OD-009, decided 19 Dec 2026)

- **No accounts under 18 in the MVP.** Google sign-in is for adults. A child has a profile only, managed by a parent or lawful guardian who is an adult group member.
- **Creating a child profile** (caregiver or member who is the parent or guardian; the app asks "Are you this child's parent or legal guardian?"): the adult enters the child's name and date of birth. If the date shows under 18, the app shows screen C10 and records the adult's consent.
- **At 18** the app prompts the new adult: "You are now 18. This person's page becomes yours." They accept C2, C3, C4, C6 themselves, can sign in with their own Google account, and can take the profile (REQ-024 handover). Until they accept, the profile stays with the parent as managed and is shown as "consent pending".
- **Screen C10, parental consent:**
  > **You are adding a child's profile**
  > Under Indian law, a parent or legal guardian must agree before a child's health information is kept. By continuing you confirm: I am [child]'s parent or legal guardian. I agree that [child]'s reports and results are kept here and are visible to everyone in this family group, as explained earlier.
  > We will not show ads or follow what a child does in this app.
  > [ ] I am the parent or legal guardian   [ ] I agree
  > [I agree]  [Cancel]

### 3.3 The verification gap (decided: OD-009, 19 Dec 2026)

The app cannot reliably tell that the signed-in adult is the parent, and Google sign-in carries no age or identity proof. Decision: parent attestation (screen C10) plus owner approval inside the family, no accounts under 18, and relatives only until an Indian privacy lawyer reviews this (a required owner action). Considered and not chosen: a DigiLocker token (effort disproportionate for 15 known users; developer availability not verified) and no child profiles at all (vaccination records are a main use). Whether attestation meets Rule 10 ("appropriate technical and organisational measures", reliance on "reliable details" held) is a question for counsel, not decided here. Commencement of Act s.9 may be 13 March 2027 (unverified).

### 3.4 Other child-specific rules we follow

- No behavioural monitoring (s.9(3)): the activity log records document actions by adults, never the child's own app usage, and charts show health values only. Whether showing a child's health trends is "tracking or monitoring behaviour" is OPEN (counsel); our reading: no, since it is health records, not behaviour.
- No ads, analytics, or third-party SDKs: already a project rule.
- Disability with lawful guardian (Rule 11): same flow as a child, with the guardian attesting a court or authority appointment. We do not collect the appointment document (we would be unable to verify it); OPEN for counsel whether attestation is enough.

## 4. Managed profiles of adults without a phone or account (OD-009, decided 19 Dec 2026)

**Why it matters.** REQ-024 lets a caregiver manage a profile for an adult with no phone (for example a grandmother). The DPDP Act has no general rule letting one adult consent for another adult; the proxies found are parent or guardian for children and persons with disability (s.9, Rules 10 and 11) and a nominee the person names (Rule 14(4)). The person's own consent is therefore needed (they would otherwise be visible to the whole family without having seen screen C3).

**Decision (OD-009): a managed adult needs their recorded consent.** The caregiver reads C2, C3, C4, C6 aloud in a language the person understands and records it in `consent_records` (`kind` `managed_adult`, `capacity` `caregiver_on_behalf`, `method` oral or signed form, optional photographed signed form as `evidence_document_id`). Until a consent is recorded, the app shows the person as "consent not recorded" and the caregiver must acknowledge before saving reports. Considered and not chosen: treating the caregiver as nominee under Rule 14(4) (nomination exercises rights, it does not give first consent). If the person lacks capacity (for example dementia) this is Rule 11 guardian territory: stop and ask counsel.

### 4.1 Update 20 Dec 2026 (slice 3 review): no visible managed profile without a recorded consent

The "visible gap" in section 4 (chip "Consent not recorded" plus a tick before each report) is replaced by a rule the database enforces:

- **One transaction.** Creating a managed profile and its consent record happen together in one server function. If the consent is missing or invalid the profile is not created. The consent is `kind` `managed_adult` with `capacity` `caregiver_on_behalf` and `method` `oral` or `signed_form` (never `button`: a button press by the caregiver is not the person's agreement), or, for an under-18 profile, `kind` `parental` with `capacity` `parent` and `method` `button` (section 3.2, screen C10).
- **RLS.** A profile with no login is visible to other members only while a live (not withdrawn) consent record of the right kind exists for it. The creator and the owner may still see it, so a withdrawn or failed record can be fixed or the profile removed.
- **Capacity.** FS-6 asks the caregiver to confirm "<Name> can understand this and decide for themselves". If not, nothing is saved: Rule 11 (guardian of a person with disability) is counsel territory, not something the app decides.
- **Withdrawal (decided with slice 4, 20 Dec 2026).** Who may record it: the owner, any caregiver, or whoever recorded the consent (a parent or caregiver who has since left cannot be required). The profile is hidden from other members at once and any open handover invite for it stops working at once. Deletion follows OD-012 after the same 7-day change of mind as account deletion, with the completion date shown. "Undo" within 7 days is a fresh consent record (same text, recorded again by the same people), not clearing `withdrawn_at`, so the consent history stays append-only. Once a profile is handed over, the person's own account consent governs and STORY-088 applies instead.
- **Text.** The managed-adult text (the read-aloud script of C2, C3, C4, C6) and the parental text (C10) must each exist as a file in `docs/compliance/consent-texts/` and as a row in `consent_text_versions` before the server function accepts them. Drafted by the compliance-reviewer, then reviewed by counsel like the others.
- **What stays honest.** Nobody can verify that the caregiver really asked, or that a parent is a parent. This is attestation plus owner approval (OD-009). Counsel decides whether it is enough.

### 4.2 Update 20 Dec 2026: nobody under 18 gets an account (age gate at FS-1)

- The owner confirms when creating an invite that the person is 18 or older (design to add to SI-7). The invite text says so.
- FS-1 asks the date of birth. The server function that saves it rejects a date under 18 and, in the same call, deletes the new account, its profile, membership and consent records, and the Supabase sign-in (service role). The 24-hour orphan job (DATA_INVENTORY row 26) is only a backstop.
- Until the date of birth is saved and is 18 or more, the account sees no group data (the group helper returns null). Otherwise the age question could be skipped by calling the API directly.
- A handover invite (STORY-065) for a profile whose date of birth is under 18 is refused.
- **Record of the refusal:** keep nothing about the person: no date of birth, no age, no consent rows, no activity-log entry. The only trace is the invite row, marked used with the reason code `under_18`, so the owner sees "This person could not join. They must be 18 or older. You can add them as a child instead." The invite row follows DATA_INVENTORY row 14 retention. Do not write the email, name or date of birth into any log, error or analytics.

## 5. Withdrawal, deletion and exercising rights

- **Withdraw consent:** Settings, Privacy, "Withdraw consent / delete my account". One tap to start, one confirmation (as easy as C3). Effect: leaving the group and deleting data per DATA_INVENTORY.md section 3. Partial withdrawal (for example "keep my account but hide my papers from my cousin") is not offered because whole-group visibility is fixed by the owner; the text says so (C3).
- **Deletion on request without the app:** web page on Cloudflare Pages describing the request path and a grievance email (to be created by owner). Verification of identity for a web request: sign in with Google, or reply from the registered email (OPEN; security-engineer).
- **Download my data:** ZIP of the person's documents and a JSON of values. Delivered in-app only (no email attachment). REQ-035.
- **Correction:** edit in app.
- **Nominee (Rule 14(4)):** record a nominee name and contact on the account; the owner, not the app, honours it. OPEN: how a nominee proves identity.
- **Time to respond:** acknowledge in 7 days, finish in 30 (our commitment, within the 90-day ceiling in Rule 14(3)).
- **Third-party processors (Supabase, Cloudflare, Backblaze, GitHub):** after withdrawal, we delete from them; Rule 6(1)(f) requires processor contracts with security terms. Their standard terms are used; DPDP-specific terms are NOT verified. Owner action: have counsel confirm.
- **Providers' own retention** (logs) cannot be cleared by us; disclosed in C4's longer privacy text.

### 5.1 A consent recorded before a handover, after the person deletes their account (23 Dec 2026)

Compliance guidance, not legal advice. Found by the backend-engineer with a throwaway database probe (not committed): a relative records consent for a managed person, the person later takes over the profile, then deletes their account. The relative's record stays.

**What is left** (`consent_records`): the row id; `account_id` = the relative; `subject_profile_id` empty; `kind` (`managed_adult`, or `parental` if the person was a child when it was recorded); `capacity`; `text_version`; `method`; `evidence_document_id` (empty in what the app writes today); `granted_at`; `withdrawn_at`. If the relative's account was purged first, `account_id` is empty too and nothing ever removes the row (read in code, not reproduced).

**Is it still about the deleted person?** It holds no name and no id of theirs. It still says that this relative recorded the agreement of one particular adult or child, how (spoken, signed form, or a parent's tick) and when. In a family of about 15, the relative, who can read the row (and so can the family owner), can tell who that was. We treat it as still about the deleted person. Whether it is personal data in law is unverified (counsel).

**What the texts promise.** The privacy text proposed in PR 119 (`privacy-841f8df9`, `policy.keep.p6`) says: "What you agreed to is deleted with your account." A managed adult's recorded agreement is what they agreed to, so the row breaks that sentence. The older draft on main does not have the sentence. No privacy text is published yet, as far as the repository shows (the hosted database was not queried).

**What should happen: delete it with the person.** OD-031 covers this, so no new owner decision is needed: "Kept after deletion: only the deletion-request row" and "What a person agreed to is deleted with the account". Waiting for the relative's account to go, or keeping the row, would both contradict it. The team-lead decision that records made BY a deleted account for other people stay is a different case: those are about people who are still there.

For the fix (backend-engineer):
1. When an account is purged, delete every consent record whose subject is that person's own profile, whoever recorded it, before the profile is deleted.
2. Remove rows already orphaned (`kind` `managed_adult` or `parental`, empty `subject_profile_id`), after checking that no other path leaves such a row on purpose.
3. Database test: handover then deletion leaves no row, also with the relative's account purged first. Records the deleted person made for others still stay.

Backups keep the row for up to 7 more days, like any other. If counsel says proof of consent must outlive deletion (Act s.6(10) burden of proof, or any retention duty: not re-read, unverified), that changes OD-031 and goes to the owner.

## 6. Keeping consent records (to prove notice and consent)

Table `consent_records` is the single canonical table (ADR-003). Fields:

| Field | Content |
| --- | --- |
| id | UUID |
| account_id | The account that pressed the button |
| subject_profile_id | Nullable: the person the consent is about |
| kind | `privacy_notice`, `family_visibility`, `parental`, `managed_adult` |
| capacity | `self`, `parent`, `caregiver_on_behalf` |
| text_version | Label and hash of the exact text shown (C2, C3, C4, C6, C10) |
| method | How it was given (button, recorded oral, signed form) |
| evidence_document_id | Nullable: e.g. a photographed signed form (managed adult option B) |
| granted_at, withdrawn_at | UTC timestamps |

RLS enforces consent: the helper `app.my_group_id()` returns null unless the caller has live `privacy_notice` and `family_visibility` consent, so no data is readable without them. The earlier capacity values `caregiver_recorded_oral` and `caregiver_recorded_signed` are now `caregiver_on_behalf` with `method` saying oral or signed.

Rules: append-only except `withdrawn_at`; a person reads their own and the owner reads the group's; no health content in the record; the exact text of each version is kept in `docs/compliance/consent-texts/` (created 19 Dec 2026; see its README) so that "what did they see" can be answered later. Retention after deletion: OPEN (see DATA_INVENTORY.md section 6, item 3).

## 7. Breach-response plan

**What counts:** any unauthorised access, disclosure, loss or alteration of personal data compromising its confidentiality, integrity or availability. (Act definition not read this session; this is our working definition.)

**Detection sources (owner or devops):** Supabase and provider security emails, GitHub secret-scanning alerts, a report from a family member, an RLS or signed-link anomaly found in testing, loss of the backup encryption key, stolen APK signing key.

**Roles:** Incident lead = owner. Technical lead = team lead or security-engineer. Contact for the Board = owner. There is no legal team; a lawyer is on call by owner arrangement (OPEN).

| Step | When | Action |
| --- | --- | --- |
| 1 Contain | Immediately | Revoke tokens, rotate keys, disable signed-link function, make buckets private, freeze deploy |
| 2 Record | Within 1 hour | Start an incident note (private, no health data in it): what, when found, who is affected, what data kinds |
| 3 Decide | Within 24 hours | Is personal data affected? If yes, it is a "personal data breach" for the purposes of Rule 7 and steps 4 and 5 apply. If unsure, treat as yes |
| 4 Tell affected people | Without delay (Rule 7: no fixed number of hours) | Plain-language message through the app and the registered email: what happened and when, likely consequences for them, what we did, what they can do (change Google password, watch for scams), and a contact who can answer questions |
| 5 Tell the Data Protection Board | Initial notice without delay; detailed report within 72 hours of becoming aware (extendable only if the Board allows on written request) | Initial: nature, extent, timing, location, likely impact. Detailed: updated facts, cause, mitigation, who was responsible (if found), steps to prevent recurrence, and a report of the notices sent to people. Submission channel for the Board: NOT verified, find before it is needed |
| 6 Fix and verify | After containment | Root cause, fix, regression test; threat model updated; QA release gate |
| 7 Learn | Within 14 days | Post-incident note, no health data, in `docs/security/incidents/` (private note if it holds sensitive facts) |

Reference: https://www.dpdpa.com/dpdparules/rule7.html (read 19 Dec 2026; the mirror's commentary on content differs slightly from rule text and was ignored). Legal commencement of Rule 7: with the 18-month group, about 13/14 May 2027 (section 0.1); we follow it from day one.

Note: the 72-hour clock is for the Board's detailed report; user notice has no fixed hour count in the rule text read. A breach in an encrypted backup alone (key safe) is not a confidentiality breach on our reading; counsel to confirm.

**Drills:** one table-top exercise before slice 1 ends (QA-lead) and one per year. Restore test of backups (monthly CI job) is also a continuity measure (Rule 6(1)(d)).

## 8. Escalations: where a fixed owner decision conflicts or is at risk

| # | Conflict | Plain statement | Options | Recommendation |
| --- | --- | --- | --- | --- |
| 8.1 | Whole-family visibility vs informed, specific consent | Consent has to be specific and withdrawable; "everyone sees everything" is a bundled, take-it-or-leave-it condition. A person who disagrees can only leave. This is lawful only if the notice is clear and the visibility is genuinely necessary for the service. | A) Keep the owner decision and add screen C3 (this document). B) Add per-profile "private" flag for sensitive data. C) Add per-document sharing. | A (owner fixed). Considered and not chosen: a private flag or per-document sharing (v1.1 candidates). Counsel to say whether A is acceptable for friends' families, which is why they wait (OD-009) |
| 8.2 | Child profiles vs verifiable parental consent | Section 3.3 | n/a | Decided OD-009 |
| 8.3 | Managed adult profiles | Section 4 | n/a | Decided OD-009 |
| 8.4 | Gemini Nano | Runs on device, so we do not "collect" what it reads; but whether Android's AICore sends any usage data to Google was not verified. If it does, we would need to disclose it, and "no data leaves the device" would be untrue. | A) Ship as designed and verify the AICore and ML Kit data statements in slice 1 before release. B) Disable Gemini Nano until verified. | A, with B as the fallback if verification fails. Text in C4 must not change from "runs inside the phone" until verified |
| 8.5 | Google-only sign-in on iOS (Apple 4.8) | Store checklist C1 | See STORE_CHECKLIST.md | Add Sign in with Apple when iOS is scheduled |
| 8.6 | "Delete within 30 days" vs one-year log retention | Rule 6(1)(e) and Rule 8(3) say logs and some personal data are kept a year; our deletion promise is 23 days for live data and 30 days including backups | Keep only pseudonymous access logs for one year (DATA_INVENTORY row 25) | Adopt; disclose |
| 8.7 | Owner as data fiduciary | If the owner runs the service for several families, the personal/domestic exclusion probably does not protect them; the owner may have personal liability under the Act | Run as family-only (relatives) while counsel reviews; add friends' families only after sign-off | Decided OD-009: relatives only until an Indian privacy lawyer reviews; adding friends' families waits for that review |

### 8.9 Withdrawal of a managed person's consent: points for counsel (added 20 Dec 2026, STORY-101 review)

Sources are as in section 0: last checked 19 Dec 2026 on the dpdpa.com mirror; not re-verifiable from the sandbox on 20 Dec.
- Status: S4-4 only hides the profile; deletion arrives with S4-10. No release of a build with the withdraw or undo screens until S4-10 is merged and verified (the screens promise the dates).
- Who undoes: only the owner and the profile's creator. The caregiver who withdrew at the person's request cannot cancel, and the owner can reverse a withdrawal with only an attestation that the person agreed. Is that enough?
- Attestation on withdrawal: today the screen says "Only do this if X asked you to" but nothing is recorded. Should the app record an attestation (like creation) as proof that the person or the parent asked?
- The consent text for a child says "tell the owner", while the code also lets any caregiver and the recorder withdraw. Align the text at the next text_version.
- Visibility of the withdrawal entry (owner and creator only) and the evidence left after deletion: DATA_INVENTORY section 6 items 8 and 9.

## 9. Owner actions from this document

1. Provide a grievance/contact email and name for Rule 9 and Rule 14 (a role address, not a personal one if possible).
2. Arrange an Indian privacy lawyer review before friends' families are invited (required; OD-009).
4. Record bucket regions (R2, B2) when the accounts are created, so C4 can state them truthfully.
5. (Done) Deletion cancel window is 7 days (OD-012, DATA_INVENTORY.md section 3).
