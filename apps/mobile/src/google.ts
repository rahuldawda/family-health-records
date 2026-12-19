// The Google sign-in used by the app: hashed nonce to Google, raw nonce back (google-adapter.ts), with expo-crypto for the CSPRNG and SHA-256
// because Hermes has no crypto.subtle (UNVERIFIED either way; expo-crypto's own source documents getRandomBytesAsync and digestStringAsync).
//
// The native account chooser is NOT wired: the free @react-native-google-signin/google-signin 17.0.0 has no nonce support (its README lists
// "Custom nonce support" under the paid Universal Sign-In). A native module that sets a nonce must be chosen first; see the report.
import * as Crypto from 'expo-crypto';
import { createGoogleAdapter, type GoogleResult } from './google-adapter.ts';

export type NativeRequestIdToken = (hashedNonce: string) => Promise<string>;

export function createMobileGoogleAdapter(native?: NativeRequestIdToken, log?: (e: string) => void): { getIdToken(): Promise<GoogleResult> } {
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
