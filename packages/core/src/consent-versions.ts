// The consent text versions this build shows and records (STORY-091 AC4, ADR-007 item 7). Each is `<label>-<8 hex>`, the hex being
// the first 8 hex digits of the SHA-256 of docs/compliance/consent-texts/<version>.md; the server accepts only published versions.
//
// Texts: docs/compliance/consent-texts/ (compliance-reviewer).
export const CONSENT_VERSIONS = {
  privacy_notice: 'privacy-6ea4c30d',
  family_visibility: 'family-2de4dd76',
  managed_adult: 'managed-086e0dea',
  parental: 'parental-fab506db',
  disclaimer: 'disclaimer-ca2e694a',
} as const;
