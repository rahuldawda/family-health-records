# Product requirements

## Problem
A family holds over a decade of medical records (recent ones as PDFs, often from WhatsApp or
email; older ones on paper). Finding a report when it's needed is hard, and trends such as
cholesterol over the years are invisible. Parents should never need the paper copies again,
and should be able to show the app to a doctor who understands it at a glance.

## Users
- Caregiver (owner): uploads and manages records for themself, parents and children.
- Parent: low tech confidence; uses Calm Mode; views records, shows the doctor, sometimes uploads.
- Doctor: never installs anything; looks at the phone for about 30 seconds.

## Principles
Simple enough for a 70-year-old. Every number traceable to its page. No diagnosis, no AI-written
medical advice, no interpretation of anyone's values. Free to run. Store-ready.

## Data model essentials
Login account, health profile (a person) and family membership are separate. A profile can exist
without a login. Every document belongs to one profile and records who uploaded it. Lab values keep
the raw text, the canonical marker, the original value and unit, the normalised value, the
reference range printed on the report, a confidence score, verification status and the source page.

## Role permission matrix (owner decision)
| Action | Owner | Caregiver | Member | Viewer |
| --- | --- | --- | --- | --- |
| View every profile in the group | yes | yes | yes | yes |
| Upload, edit, confirm values, delete to trash | any profile | any profile | own profile only | no |
| Restore from trash | anything | own uploads | own uploads | no |
| Invite or remove members, approve leaving, change roles | yes | no | no | no |

## MVP (first private release: Android APK and web app)
| ID | Requirement | Done when |
| --- | --- | --- |
| REQ-001 | Upload PDFs and photos; camera scan with edge detection, several pages per document | A 5-page paper report becomes one document in under a minute |
| REQ-002 | Share to the app from WhatsApp, Gmail or Files | A PDF shared from WhatsApp lands in the upload flow for the chosen person |
| REQ-003 | Import many files at once | 200 PDFs import in one pass with progress, and resume after the app closes |
| REQ-004 | PDF optimisation before upload: compress scans, keep text layers, auto-remove blank, graph and summary pages, keep only the optimised copy | Sizes before/after shown; result opens and text still extracts; no page holding lab values is removed; removed page count recorded |
| REQ-005 | Document types: lab report, prescription, scan or imaging report, discharge summary, consultation note, vaccination, bill, insurance policy, other | Type suggested; user can change it |
| REQ-006 | Duplicate detection | Same file, or same date + lab + values, flagged before saving |
| REQ-007 | Pick out date, person, lab or hospital, doctor | Suggestions shown for the user to confirm |
| REQ-008 | Pick out each biomarker (name, value, unit, reference range, flag) with a confidence score | Confident values from digital PDFs go to charts directly; uncertain ones wait for review beside a crop of the source row; every value links to its page |
| REQ-009 | Marker dictionary: synonyms, misspellings, unit conversion, LOINC codes, context-aware matching (panel, specimen) | "TG" and "Triglyceride" chart as one marker; HDL/LDL/total cholesterol never merge; vitamin D2/D3 and free T3/T4 stay apart |
| REQ-010 | Gemini Nano suggests values for messy layouts on Android phones that support it | Structured output only; parser works alone elsewhere; AI suggestions always go to review |
| REQ-011 | Handwritten prescriptions stored and labelled, not read automatically | The app never guesses medicine names from handwriting |
| REQ-012 | Search across document text, marker names and synonyms, tolerant of typos | "triglycides" finds triglyceride results; "thyroid" finds a scanned 2016 report |
| REQ-013 | Filters: person, year or date range, document type, marker, doctor, lab, out of range only, labels | Filters combine; active filters show as removable chips |
| REQ-014 | Timeline per person | Grouped by year, newest first |
| REQ-015 | Trend chart per marker with the report's own reference band; several markers on one chart | Cholesterol 2014-2026 on one chart; out-of-range points marked; several tests on one day all shown; unverified values visibly distinct |
| REQ-016 | Health summary: latest key values, out of range, change since the last test | Readable at arm's length |
| REQ-017 | Doctor Mode: one tap, large type, one person, summary and trends, read-only, no lock | A doctor follows it without help |
| REQ-018 | Printable one-page visit summary: identifiers, allergies, medicines, out-of-range values, key trends | Prints legibly on A4 |
| REQ-019 | Emergency card: blood group, allergies, conditions, medicines, emergency contact | Opens in two taps, works offline |
| REQ-020 | Medicines from prescriptions with Indian dosing (1-0-1, before/after food) | Each medicine links to its prescription |
| REQ-021 | Insurance vault: policy PDFs, TPA details, renewal date per person | Filterable like other documents |
| REQ-022 | Separate accounts, profiles and memberships; every upload records uploader and profile | A profile can exist without a login |
| REQ-023 | Family group roles per the matrix below; every member sees every profile in the group | Enforced by RLS, covered by pgTAP tests for every cell of the matrix |
| REQ-024 | Managed profiles for people without a phone or account | Can be handed over when that person signs up |
| REQ-025 | Invite by link or QR code; leave with the owner's approval, taking own profile and documents | Invite expires after 7 days and works once; documents uploaded for others stay with them |
| REQ-026 | Activity log of who uploaded, viewed or deleted what, for whom | Visible to the group |
| REQ-027 | Calm Mode: three large tabs (Home, Reports, Trends) and a "Show Doctor" button | Chosen at setup, switchable in settings |
| REQ-028 | Accessibility: large text, high contrast, screen reader labels, 48 dp targets; high/low/in range by icon, colour and words | WCAG 2.2 AA; passes the Android accessibility scanner and axe |
| REQ-029 | App lock with fingerprint, face or PIN | Locks after 5 minutes in the background |
| REQ-030 | Own records viewable offline; other members' records not cached | Opens in flight mode; encrypted cache wiped on sign-out |
| REQ-031 | 30-day trash for deleted documents | Restorable by the uploader or the owner |
| REQ-032 | Deleting or replacing a document keeps its confirmed values, labelled "source deleted" | Trends still show them with the label |
| REQ-033 | Sign in with Google | End-to-end test of the flow |
| REQ-034 | Sign-up by invitation only | No account without a valid invite |
| REQ-035 | Delete the account in the app and on the web; download all my data | Deletion completes within 30 days and is confirmed |
| REQ-036 | Signed APK on GitHub Releases with an in-app update check | App shows "update available" and opens the download |

Cross-cutting (MVP): all strings externalised; mg/dL default; health disclaimer ("not a medical
device; consult a doctor"); privacy policy and DPDP consent screens in app and on web (explaining
whole-family visibility; verifiable parental consent for under-18 profiles); target Android API 36;
no health data in logs; daily keep-alive; nightly encrypted DB backup to B2, 7 days kept (so
deleted accounts leave backups within a week), monthly restore test; storage routing R2 then B2
at about 9 GB; alert at 70% of all free storage, backups included; `encryption_version` on every
document.

## v1.1
REQ-101 On-device encryption of documents (per-document key, wrapped per group, owner recovery).
REQ-102 Hindi screens and reading Hindi (Devanagari) reports.
REQ-103 Time-limited, revocable read-only share link or QR code for a doctor.
REQ-104 Vaccinations, allergies, chronic conditions, each linked to its source.
REQ-105 Home vitals log (BP, glucose, weight), visually separate from lab results.
REQ-106 Abbreviation glossary and plain-language marker explanations from cited sources.

## Later
REQ-201 Unlock password-protected PDFs on device. REQ-202 Opt-in cloud reading of handwriting on a
redacted crop via a no-retention service the owner approves. REQ-203 Medicine and test reminders.
REQ-204 Health Connect import. REQ-205 ABHA link. REQ-206 Email-code, Apple, Facebook, passkey
sign-in. REQ-207 Membership in more than one group. REQ-208 Local-only locker. REQ-209 iOS app.
REQ-210 Google Play (organisation account) and App Store listings. REQ-211 Google Drive storage.

## Limits to respect (as found on 19 Dec 2026; verify on the provider's page before designing to them)
- Supabase free: 0.5 GB database, pauses after about 7 days idle, no backups.
  https://supabase.com/docs/guides/platform/free-project-pausing , https://supabase.com/docs/guides/platform/backups
- Cloudflare R2 free: 10 GB stored, 1M Class A and 10M Class B operations a month. https://developers.cloudflare.com/r2/pricing
- Backblaze B2 free: 10 GB stored, free downloads up to 3x stored; check transaction caps. https://www.backblaze.com/pricing
- GitHub: scheduled workflows in a public repository are disabled after 60 days without repository activity.
- Owner's storage estimate: 7.5 GB at start (15 people x 500 MB), +1.05 GB a year, about 18 GB after 10 years.
