// Mobile Google adapter (STORY-085, THREAT_MODEL F6; SLICE2_ACCEPTANCE 3.4). The nonce and the Google result are core's (getGoogleIdToken):
// a fresh CSPRNG raw nonce per attempt, Google gets sha256hex(raw), the caller gets raw back, nothing is logged. On Android the CSPRNG and
// SHA-256 are injected from expo-crypto (src/google.ts) because Hermes has no crypto.subtle; the defaults (WebCrypto) serve tests and the web.
import { getGoogleIdToken, type GoogleResult, type NonceDeps } from '@fhr/core';

export type { GoogleResult };

export interface GoogleAdapterOptions extends NonceDeps {
  /** The platform call: shows Google's account chooser, nonce = the HASH. Rejects with Error('cancelled') when the user backs out. */
  requestIdToken(hashedNonce: string): Promise<string>;
  log?(event: string): void;
}

export function createGoogleAdapter(o: GoogleAdapterOptions): { getIdToken(): Promise<GoogleResult> } {
  return { getIdToken: () => getGoogleIdToken(o) };
}
