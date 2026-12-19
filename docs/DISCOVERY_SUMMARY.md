# Discovery summary (slice 0)

19 Dec 2026 · Team lead · **Status: approved by the owner on 19 Dec 2026, with every recommendation accepted** (docs/OWNER_DECISIONS.md, OD-001 to OD-021; only OD-022, the app name, is open). No application code was written.

## What was produced
| Area | Documents |
| --- | --- |
| Requirements | 82 stories (STORY-001..032, 050..099) covering all 36 MVP requirements and every cross-cutting item, with Given/When/Then criteria and test levels; [TRACEABILITY.md](stories/TRACEABILITY.md) (36 of 36 requirements traced) |
| Architecture | [ARCHITECTURE.md](ARCHITECTURE.md); ADR-001 to ADR-009 (versions checked today, with sources); [DOCUMENT_PIPELINE.md](architecture/DOCUMENT_PIPELINE.md) |
| Security | [THREAT_MODEL.md](security/THREAT_MODEL.md) (STRIDE, 29 numbered security requirements); [ADR-encryption-readiness](adr/ADR-encryption-readiness.md) (backup security, the v1.1 design) |
| Quality | [TEST_STRATEGY.md](testing/TEST_STRATEGY.md); [RELEASE_GATES.md](testing/RELEASE_GATES.md) |
| Compliance | [STORE_CHECKLIST](compliance/STORE_CHECKLIST.md), [DATA_INVENTORY](compliance/DATA_INVENTORY.md), [CONSENT](compliance/CONSENT.md). These are guidance, not legal advice |
| Clinical | [dictionary-v0.json](../packages/core/src/markers/dictionary-v0.json): 40 core markers plus 16 look-alikes, LOINC-coded, every fact cited, no reference ranges. 36 synthetic fixtures with expected values ([README](../fixtures/reports/README.md)); generation is deterministic and validated |
| Design | [tokens.md](design/tokens.md) (contrast-checked), [NAVIGATION.md](design/NAVIGATION.md), 12 mobile and 12 web specs. **Design manager approved all 14 reviews** after one round of fixes (11 blocking findings fixed); 3 wording items between mobile and web remain non-blocking ([reviews](design/reviews/)) |

How we checked: a reviewer that wrote none of the documents compared them all. It found 21 inconsistencies (4 high); all were fixed or turned into the decisions below. I re-ran the fixture validator and the determinism check, parsed the dictionary, spot-checked LOINC codes and recomputed token contrast myself.

## Key recommendations (reason · source)
1. **Everything is read on the phone; the servers only store, check membership and sign links** (no cloud AI, CLAUDE.md). ML Kit OCR and the document scanner run on-device. The Gemini Nano Prompt API is now generally available, so REQ-010 is feasible. · DOCUMENT_PIPELINE §2, §11
2. **RLS is the only security boundary, tested by pgTAP for every cell of the role matrix**, because the app key ships inside a public APK. · ADR-003, THREAT_MODEL §6.1
3. **Expo SDK 58 development builds, built locally and in CI with Gradle; no EAS.** SDK 58 targets API 36 by default, and builds stay free. · ADR-002, docs.expo.dev
4. **Signed links last 5 minutes; storage keys are random ids; buckets are private.** · ADR-004
5. **Backups are encrypted on the GitHub runner with a public key, so the runner can never decrypt them.** They go through the Supabase session pooler, because the free plan's direct connection is IPv6-only and runners are IPv4. · ADR-005, supabase.com/docs
6. **Confidence thresholds come from golden-test runs, not guesses.** Until the floors are approved, every value goes to review. · DOCUMENT_PIPELINE §9, TEST_STRATEGY §8

## Top risks
1. **Documents have no backup** (an owner decision). Losing the R2 or B2 account loses the PDFs; the values survive in the database. High · THREAT_MODEL E1 → D3
2. **Quiet repository:** GitHub turns off schedules after 60 days without activity, which would stop the keep-alive and backups together. → D2
3. **The 20-minute CI budget**, and whether Maestro supports API 36, are not verified. A slice-1 spike proves both. → D17
4. **DPDP:** we lack a reliable way to verify a parent, consent rules for managed adults, and certainty about our status as a "data fiduciary" once friends' families join. → D9
5. **Free storage runs out around year 9** (R2 + B2 = 20 GB). An alert fires at 70%.

## Decisions (all decided 19 Dec 2026: the bolded option, recorded as OD-0xx with the same number)
| # | Decision | Options (recommendation in bold) |
| --- | --- | --- |
| D1 | Monthly restore test | **C: a monthly CI round trip with a throwaway key and pass/fail output only, plus a quarterly real restore by you**; A: a restore key held in CI, with your approval per run; B: you restore by hand monthly |
| D2 | Watchdog for missed schedules | **A free Cloudflare Worker cron that pings Supabase, opens a GitHub issue and re-enables workflows (one fine-grained token)**; or rely on repository activity and a calendar reminder |
| D3 | Protection for documents (no backup) | **You export "download all my data" to an offline drive each quarter. Exporting other people's records is a scope change for you to approve**; accept the risk; replicate R2 to B2 (over the free tier around year 2) |
| D4 | Doctor Mode: leaving it | **Leaving needs the app lock; it closes after 10 minutes untouched** (the doctor still never unlocks); or leaving with no PIN |
| D5 | Store page text and pending values on Supabase | **Yes: family-wide search (REQ-012) and review from another device need it**; no: search only on the phone that read the page |
| D6 | Values that go to charts without review | **Only confident values from digital PDFs, shown as "unverified" until confirmed; accuracy floors are proposed after the first golden run and only ever raised**; or everything goes to review |
| D7 | Offline scope | **Cache the emergency card (only) of people you manage; the web caches nothing**; or own profile only, strictly |
| D8 | Distribution cap | **Limited distribution account (free, 50 devices): enough for about 15 people. Decide before friends' families join**; full account with ID verification and a one-time $25 |
| D9 | Children, managed adults, friends' families | **No accounts under 18: child profiles created by a caregiver with parent attestation and your approval. Managed adults need their recorded consent. Relatives only until an Indian privacy lawyer reviews** · CONSENT §8 |
| D10 | Owner leaving or deleting the account | **Transfer ownership first (a small new action)**; or block it while others remain |
| D11 | Can a member restore a document that someone else uploaded to the member's profile? | **No: the matrix as written (only the uploader or the owner restores)**; yes |
| D12 | Deletion timing | **Live data purged by day 23, backups gone by day 30; confirmation shown at request time with the completion date; an email only if a free sender is verified in slice 9** |
| D13 | When optimisation fails | **Store the original unmodified and labelled; the removal preview is optional and counts are always shown**; block the upload |
| D14 | App name and Android package id | **Still open (OD-022)**: needed before slice 10 and the Developer Console registration |
| D15 | "Labels" in filters (REQ-013) | **A fixed list from the system (document type, lab, doctor)**; free-text labels from users |
| D16 | Medicines | **Suggested from printed prescriptions for you to confirm, plus manual entry; handwriting is never read**; manual entry only |
| D17 | If Maestro can't drive API 36 | **Run Maestro on API 34 while building against API 36**; drop emulator UI tests from PRs |
| D18 | Test infrastructure | **Local Supabase in CI; a second free Supabase project as staging; you provide one Gemini Nano phone and one test Google account** |
| D19 | Google sign-in end-to-end test | **A stand-in provider in CI, plus a manual check by you each release** |
| D20 | Screenshots (FLAG_SECURE) | **Blocked on record screens; the visit summary is the way to share**; allowed |
| D21 | Activity log retention | **12 months**; keep forever |

## What happens next
Decisions are recorded and the documents updated. Next: the discovery documents go to GitHub as the first pull request (Part 2, step 1), then slice 1, the walking skeleton.

---

# Part 2: what you set up

Moved to **[docs/OWNER_SETUP.md](OWNER_SETUP.md)** (19 Dec 2026): a beginner's guide organised by where each value goes,
with click paths, safe `gh` commands and a checklist. Older documents that say "DISCOVERY_SUMMARY Part 2" mean that guide.
