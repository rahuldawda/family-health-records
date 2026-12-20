// Web Google adapter (STORY-085, THREAT_MODEL F6). A fresh CSPRNG raw nonce per attempt; Google gets sha256hex(raw); the caller gets raw
// back with the ID token; raw is never logged. The shared part lives in @fhr/core.
import { getGoogleIdToken, type GoogleResult } from '@fhr/core';

export interface GoogleAdapterOptions {
  /** The platform call: shows Google's prompt with the HASHED nonce and resolves to an ID token (rejects with Error('cancelled') on cancel). */
  requestIdToken(hashedNonce: string): Promise<string>;
  log?(event: string): void;
}

export function createGoogleAdapter(o: GoogleAdapterOptions): { getIdToken(): Promise<GoogleResult> } {
  return { getIdToken: () => getGoogleIdToken({ requestIdToken: o.requestIdToken, log: o.log }) };
}
