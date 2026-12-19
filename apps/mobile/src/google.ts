// The Google sign-in used by the app: hashed nonce to Google, raw nonce back (google-adapter.ts), with expo-crypto for the CSPRNG and SHA-256
// because Hermes has no crypto.subtle (UNVERIFIED either way; expo-crypto's own source documents getRandomBytesAsync and digestStringAsync).
//
// The native account chooser is our own Expo module (modules/fhr-google-signin, AndroidX Credential Manager, GetGoogleIdOption.setNonce), because
// the free @react-native-google-signin/google-signin 17.0.0 has no nonce support (its README lists "Custom nonce support" under the paid version).
import * as Crypto from 'expo-crypto';
import { createGoogleAdapter, type GoogleResult } from './google-adapter.ts';

export type NativeRequestIdToken = (hashedNonce: string) => Promise<string>;

export function createMobileGoogleAdapter(native: NativeRequestIdToken | undefined = defaultNative(), log?: (e: string) => void): { getIdToken(): Promise<GoogleResult> } {
  let requestIdToken: NativeRequestIdToken | undefined = native;
  if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    requestIdToken = require('./google-standin.ts').requestIdTokenFromStandin as NativeRequestIdToken;
  }
  return createGoogleAdapter({
    requestIdToken: requestIdToken ?? (async () => { throw new Error('failed'); }),
    ...(log ? { log } : {}),
    randomBytes: (n) => Crypto.getRandomBytesAsync(n),
    sha256Hex: (s) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, s),
  });
}

function defaultNative(): NativeRequestIdToken | undefined {
  if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1') return undefined; // the stand-in replaces it above
  // Loaded on first use, not at startup: nothing native is touched before the first sign-in tap, so a missing module cannot blank the app.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (hashedNonce) => (require('../modules/fhr-google-signin/index.ts') as typeof import('../modules/fhr-google-signin/index.ts')).requestIdToken(hashedNonce);
}
