# STORY-096: No health data in logs, errors or crash reports

- **Role:** the owner, who promised the family their records stay private.
- **Goal:** no names, values, marker names, document text, file names or object keys ever reach a log, error message or crash report.
- **Reason:** PRD cross-cutting "no health data in logs"; CLAUDE.md rule.
- **Linked:** XC-no-health-logs
- **Size:** one PR (logger in `packages/core`, lint rule banning direct console use, log-capture tests).

## Acceptance criteria
1. **Given** app and Edge Function code, **then** direct `console.*` calls are a lint error outside the logger module. *(unit: `packages/core/test/STORY-096.no-console.test.ts` running the rule on samples)*
2. **Given** the logger, **then** it accepts only an event code and a fixed set of non-health fields (counts, durations, error codes, app version); any other field is dropped. *(unit: `packages/core/test/STORY-096.logger.test.ts`)*
3. **Given** the full extraction golden suite and the upload, review, trash (v1.1, with STORY-081, OD-039) and export flows run with log capture, **then** none of the synthetic fixtures' person names, marker names, values, raw text or file names appear in captured output. *(integration: `packages/core/test/STORY-096.log-capture.test.ts`; contract: `backend/supabase/functions/tests/STORY-096.log-capture.test.ts`)*
4. **Given** an error thrown with a message containing record data, **when** it reaches the error boundary or an Edge Function handler, **then** the user sees a generic message and the log holds only an error code. *(unit: logger test file; contract: same contract file)*
5. **Given** the app's dependencies, **then** no crash-reporting or analytics SDK is installed (dependency deny-list check). *(unit: `packages/core/test/STORY-096.dependency-denylist.test.ts`)*
6. **Given** database errors, **then** client-facing messages never include row values (e.g. constraint error details are mapped to codes). *(contract: same contract file)*

## Edge cases
- Offline: queued errors follow the same rules.
- Permissions / older user / doctor: not applicable.

## Out of scope
- Server-side log retention settings on Supabase (team lead ADR).
