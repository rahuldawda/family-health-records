# STORY-019: Gemini Nano suggests values for messy layouts on supported Android phones

- Requirements: REQ-010
- Platforms: Android app (supported phones only); parser-only elsewhere (other Android phones, web)
- Role: caregiver uploading a report with an unusual table layout
- Goal: on phones that support it, on-device AI proposes values the parser could not read; a person checks them
- Reason: some layouts defeat rule-based parsing; on-device AI helps without sending health data anywhere

## Acceptance criteria
"Done when" (PRD): **Structured output only; parser works alone elsewhere; AI suggestions always go to review.**

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | unit | Given AI output, When received by core, Then it is accepted only if it validates against the JSON schema in `packages/core` (marker name, value, unit, range, page, row text); any free text, extra fields or invalid JSON is discarded and logged as a count only (no content) | `packages/core/test/STORY-019.ai-output-schema.test.ts` |
| AC-2 | unit | Given a valid AI suggestion, When routed, Then origin = `gemini_nano` and verification_status = `pending`, whatever its confidence (same rule as STORY-013 AC-4) | `packages/core/test/STORY-019.ai-routing.test.ts` |
| AC-3 | unit | Given the AI suggests a value whose row text is not found on the page's extracted text, When validated, Then it is discarded (no value without a source row) | `packages/core/test/STORY-019.ai-output-schema.test.ts` |
| AC-4 | golden | Given the full golden suite with AI disabled, When run, Then all parser golden targets (STORY-012) are met: the parser works alone | `packages/core/test/golden/STORY-019.parser-only.test.ts` |
| AC-5 | unit | Given the bridge reports "not supported" (or the web app), When a page scores below the AI-fallback threshold in `thresholds.json`, Then no AI call is attempted and the page's values go to review as parser output | `packages/core/test/STORY-019.ai-availability.test.ts` |
| AC-6 | integration | Given AI is used, When a page is processed, Then no network request carrying document content is made (network layer stubbed to fail the test on any request during processing) | `apps/mobile/test/STORY-019.no-cloud.test.ts` |
| AC-7 | UI-mobile | Given a supported test device (or the bridge in fake mode returning a fixed suggestion), When a messy-layout fixture is uploaded, Then the suggestion appears in "Values to check" labelled as suggested by on-device AI, and no AI value appears on a chart before it is confirmed | `e2e/mobile/STORY-019-gemini-nano.yaml` |
| AC-8 | unit | Given AI suggestions and parser values for the same page, When merged, Then a parser value is never replaced by an AI value without review | `packages/core/test/STORY-019.ai-routing.test.ts` |

## Edge cases
- Empty: AI returns no values - nothing added.
- Error: AI times out or crashes - parser results stand; timeout value in the pipeline config.
- Offline: works offline (on device); model download state per the bridge - if the model is not yet present, behave as "not supported".
- Permissions: runs only in the upload flow (STORY-001 rules).
- Older user in Calm Mode: AI label in plain words.
- Doctor: Doctor Mode never shows pending AI suggestions.

## Out of scope
Cloud AI of any kind (forbidden; REQ-202 is later and opt-in); medical advice or interpretation; Hindi (REQ-102).
