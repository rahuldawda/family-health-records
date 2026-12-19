// The consent text versions this build shows and records (STORY-091 AC4, ADR-007 item 7). Each is `<label>-<8 hex>`, the hex being
// the first 8 hex digits of the SHA-256 of docs/compliance/consent-texts/<version>.md; the server accepts only published versions.
//
// BLOCKED (compliance-reviewer): docs/compliance/consent-texts/ does not exist yet, so no real hash can be computed. The two values
// below are NOT real versions. Replace them with the hashes of the final texts; until then redeem-invite answers `consent_missing`
// and ops/test/STORY-091.release-texts.test.ts fails, which is the intended gate.
export const CONSENT_VERSIONS = {
  privacy_notice: 'privacy-00000000',
  family_visibility: 'family-00000000',
} as const;
