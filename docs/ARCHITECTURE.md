# Architecture

Status: Accepted (owner approved discovery, 19 Dec 2026). Owner: team lead.
Decisions are in `docs/adr/`; this page is the map. Owner decisions are in docs/OWNER_DECISIONS.md
(OD-001 to OD-021); only OD-022 (app name and package id) is open.

## 1. Shape of the system
```
 Android app (Expo, dev builds)          Web app (React + Vite, Cloudflare Pages)
  ├─ packages/ui  (tokens, components)    ├─ packages/ui
  ├─ packages/core (domain, dictionary,   ├─ packages/core
  │   parser, confidence, i18n keys)      │
  ├─ modules/ (Kotlin: ML Kit OCR +       ├─ PDF.js + Tesseract.js from our own origin
  │   scanner, share target, Gemini Nano, │
  │   Keystore, encrypted cache)          │
  └───────────── HTTPS (TLS) ─────────────┘
                 │
     Supabase (Mumbai): Auth (Google), Postgres + RLS, Edge Functions
                 │  signs URLs ≤ 5 min after a membership check
     Cloudflare R2 (documents, first ~9 GB) → Backblaze B2 `documents-overflow`
     GitHub Actions: CI, keep-alive, nightly encrypted dump → B2 `db-backups`, restore test
```
All reading of documents happens **on the device**. The servers store files and rows: the optimised file, the page text and the extracted values (page text and pending values are stored, OD-005). They check membership and sign links; they never read health content and no cloud AI is used
(CLAUDE.md, docs/architecture/DOCUMENT_PIPELINE.md).

## 2. Decisions (ADRs)
| ADR | Subject |
| --- | --- |
| [ADR-001](adr/ADR-001-monorepo-and-tool-versions.md) | Monorepo layout and tool versions (checked 19 Dec 2026) |
| [ADR-002](adr/ADR-002-expo-dev-builds.md) | Expo setup: development builds, Android now, iOS kept valid |
| [ADR-003](adr/ADR-003-supabase-schema-and-rls.md) | Supabase schema and row-level security |
| [ADR-004](adr/ADR-004-storage-routing-and-signed-links.md) | Storage routing R2 → B2 and signed links |
| [ADR-005](adr/ADR-005-keep-alive-backups-restore.md) | Keep-alive, nightly backups, restore tests, usage alerts |
| [ADR-006](adr/ADR-006-offline-cache.md) | Offline cache |
| [ADR-007](adr/ADR-007-i18n.md) | Internationalisation |
| [ADR-008](adr/ADR-008-ci-layout.md) | CI layout |
| [ADR-009](adr/ADR-009-apk-distribution-update-check.md) | APK distribution and update check |
| [ADR-encryption-readiness](adr/ADR-encryption-readiness.md) | MVP encryption and the v1.1 on-device design (security-engineer) |

Related design documents: document pipeline (docs/architecture/DOCUMENT_PIPELINE.md), threat
model (docs/security/THREAT_MODEL.md), test strategy and release gates (docs/testing/), data
inventory and consent (docs/compliance/), marker dictionary (docs/clinical/), stories and
traceability (docs/stories/), design tokens and specs (docs/design/).

## 3. Repository layout
```
apps/mobile          Expo app (Expo Router); Android config; iOS config kept valid
apps/web             React + Vite; also hosts privacy policy and account-deletion pages
packages/core        pure TypeScript: domain types, markers/ (dictionary), extraction/
                     (parser, confidence, thresholds.json), search, units, update check
packages/ui          tokens (from docs/design/tokens.md) and shared components
packages/i18n        string catalogues (en now; hi in v1.1)
modules/             Expo native modules (Kotlin) with TypeScript interfaces in packages/core
backend/supabase     migrations, Edge Functions, pgTAP tests, seed from synthetic fixtures
ops/                 scheduled-job scripts (keep-alive, backup, usage, purge); tests in ops/test/
fixtures/            synthetic reports + expected.json; generator scripts
e2e/mobile, e2e/web  Maestro flows, Playwright tests
.github/workflows    CI, release, schedules (ADR-008, ADR-005)
docs/                PRD, decisions, ADRs, specs
```
Rule: business logic only in `packages/core`; apps stay thin; native code is reached through a
TypeScript interface with a fake for tests.

## 4. Data and authorisation
Accounts, profiles and memberships are separate tables; every member of a group reads every
profile in it; writes follow the role matrix; RLS is the boundary and pgTAP tests cover every
matrix cell, allowed and denied (ADR-003). Invite-only sign-up is enforced server-side: an
authenticated Google user without an invite has no account row and sees nothing.

## 5. Documents
Capture (file, camera scan, share target, bulk import) → on-device optimisation and automatic
page removal → upload of the optimised copy only, through a short-lived signed URL → on-device
text layer or OCR → parser + dictionary → confidence → confident digital values to charts,
uncertain and AI-suggested values to review (DOCUMENT_PIPELINE.md). Object keys are random
UUIDs; no names or dates in keys (ADR-004).

## 6. Operations at $0
Supabase free tier pauses idle projects, so a daily keep-alive runs; GitHub disables schedules
in public repositories after 60 days without activity, so a second, independent watchdog runs
on a free Cloudflare Worker cron (ADR-005, OD-002). Nightly `pg_dump`, encrypted on the runner with a public key, goes
to B2 `db-backups` with a 7-day lifecycle; a monthly CI job proves the dump-and-restore pipeline with a
throwaway key, and the owner restores a real dump by hand every quarter (OD-001). A daily usage job sums R2, both B2 buckets and the database
and opens an issue at 70% of the free total.

## 7. Device
Offline cache holds only the signed-in person's own profile, encrypted, key in Android Keystore,
wiped on sign-out (ADR-006). App lock after 5 minutes in the background (REQ-029). Doctor Mode
has no lock by owner decision; its exposure is analysed in the threat model.

## 8. Cross-cutting
- i18n: every string through `packages/i18n` from day one; English at launch (ADR-007).
- Units: mg/dL by default; conversions from the dictionary (packages/core/src/markers/dictionary-v0.json).
- Logging: codes and counts only; no health data in logs, errors, crash reports or analytics;
  no third-party analytics SDKs.
- Disclaimer "not a medical device; consult a doctor" on first run, in Doctor Mode footer and on
  the visit summary (docs/compliance/CONSENT.md).
- Web: strict CSP, no third-party scripts, all workers and language data self-hosted.

## 9. Budget guardrails
| Resource | Free limit (see ADR-001 sources) | Our plan |
| --- | --- | --- |
| Supabase database | 0.5 GB | lean schema, page text only, alert at 70% |
| R2 | 10 GB | documents until ~9 GB, then B2 |
| B2 | 10 GB (shared by both buckets) | overflow documents + 7 dumps |
| GitHub Actions | free for public repositories on standard runners | CI under 20 min per PR |
The owner's estimate (18 GB after 10 years) exceeds R2 + B2 free storage (20 GB) once dumps are
counted, around year 9; the usage alert gives the warning, and the response is an owner decision
then (REQ-211 Google Drive is listed as later).
