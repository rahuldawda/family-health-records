// The consent text versions this build shows and records (STORY-091 AC4, ADR-007 item 7). Each is `<label>-<8 hex>`, the hex being
// the first 8 hex digits of the SHA-256 of docs/compliance/consent-texts/<version>.md; the server accepts only published versions.
//
// Texts: docs/compliance/consent-texts/ (compliance-reviewer).
export const CONSENT_VERSIONS = {
  privacy_notice: 'privacy-1977e04a',
  family_visibility: 'family-7e1ef741',
} as const;
