You are the architect and team lead for this repository. Read docs/team/TEAM_LEAD.md first. Scope
is docs/PRD.md; the owner's decisions in docs/OWNER_DECISIONS.md are fixed. Your team is the
subagents in .claude/agents/; delegate with the brief template, use fast-explorer for searching
and log reading, and check every result yourself.

This session is slice 0, discovery. It ends with my approval. Write no application code; data
files, fixture generators and documents are fine.

1. requirements-analyst: a story for every MVP requirement (REQ-001 to REQ-036) with testable
   acceptance criteria, plus docs/stories/TRACEABILITY.md.
2. qa-lead: docs/testing/TEST_STRATEGY.md and RELEASE_GATES.md.
3. security-engineer: draft docs/security/THREAT_MODEL.md and docs/adr/ADR-encryption-readiness.md,
   including backup security.
4. clinical-data-specialist: docs/clinical/dictionary-v0.json for the 40 markers most common on
   Indian lab reports (lipid profile, CBC, liver and kidney function, thyroid, glucose and HbA1c,
   vitamin D and B12, electrolytes, urine routine), with misspellings and context rules, every
   fact cited; and at least 20 synthetic report fixtures with expected values, including graph and
   summary pages and pages that look like summaries but hold values.
5. document-processing-engineer: docs/architecture/DOCUMENT_PIPELINE.md covering PDF optimisation
   and automatic page removal, OCR, parsing, the confidence model and how thresholds will be set
   from golden tests, and the Gemini Nano fallback.
6. compliance-reviewer: docs/compliance/STORE_CHECKLIST.md, DATA_INVENTORY.md and CONSENT.md.
7. You: docs/ARCHITECTURE.md and ADRs for the monorepo layout and tool versions (checked against
   official docs today, with links and dates), the Expo setup (dev builds, Android now, iOS kept
   valid), the Supabase schema and RLS model, storage routing from R2 to B2 with signed links,
   keep-alive and nightly backups with restore tests, the offline cache, i18n, CI layout, and APK
   distribution with the update check.
8. After step 1: mobile-designer writes docs/design/tokens.md first, then both designers write
   specs for sign-in and invites, consent, family setup, Calm Mode, upload and share-to-app, the
   value review screen, documents with filters and search, trends, Doctor Mode, the emergency card
   and the visit summary. design-manager must approve them.
Run steps 1 to 7 in parallel where their files don't overlap.

Then review every document for consistency: no contradictions, every MVP requirement covered,
every recommendation with a reason and a source, nothing open shown as decided. Write
docs/DISCOVERY_SUMMARY.md (one page): what was produced, key recommendations, risks, and a
numbered list of decisions that need my approval, each with options and your recommendation.
Then stop and wait for me.

In the summary, also list what I must set up before slice 1, with step-by-step instructions and
exact secret names: the GitHub repository with a ruleset protecting main and secret-scanning push
protection; a Supabase project in the Mumbai region; a Cloudflare R2 bucket and Pages project; two
Backblaze B2 buckets (documents-overflow, db-backups); a Google OAuth client; and the Android
Developer Console limited distribution account.
