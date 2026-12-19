// JS side of the Kotlin module: requestIdToken(hashedNonce) matches NativeRequestIdToken in src/google.ts. Android only (ADR-002 item 8).
// The web client ID is public configuration, not a secret.
import { requireNativeModule } from 'expo';

interface Native { requestIdToken(hashedNonce: string, serverClientId: string): Promise<string> }

export function requestIdToken(hashedNonce: string): Promise<string> {
  const serverClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!serverClientId) return Promise.reject(new Error('failed'));
  return requireNativeModule<Native>('FhrGoogleSignin').requestIdToken(hashedNonce, serverClientId).catch((e: unknown) => {
    const code = (e as { code?: string } | null)?.code;
    throw new Error(code === 'cancelled' || code === 'no_account' ? code : 'failed'); // no native message is passed on
  });
}
