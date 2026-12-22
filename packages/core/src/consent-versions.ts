// The consent text versions this build shows and records (STORY-091 AC4, ADR-007 item 7). Each is `<label>-<8 hex>`, the hex being
// the first 8 hex digits of the SHA-256 of docs/compliance/consent-texts/<version>.md; the server accepts only published versions.
//
// Texts: docs/compliance/consent-texts/ (compliance-reviewer).
export const CONSENT_VERSIONS = {
  privacy_notice: 'privacy-fc7ed083',
  family_visibility: 'family-2f7d3c75',
  managed_adult: 'managed-985a8bdb',
  parental: 'parental-2ce4c48d',
  disclaimer: 'disclaimer-ca2e694a',
} as const;
