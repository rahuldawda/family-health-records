// Chooses the Google step for this build. The test build (VITE_E2E_STANDIN=1) calls a bridge that a browser test installs on the window;
// every other build uses the redirect flow. The test branch is dead code in a normal build (the flag is replaced at build time).
import type { GooglePort } from '@fhr/core';
import { createGoogleAdapter } from './google-adapter.ts';
import { createRedirectGoogle, type Intent, type Store } from './google-redirect.ts';

interface E2eGoogle { getIdToken(hashedNonce: string): Promise<string> }

export function createGoogleFactory(o: { clientId: string; redirectUri: string; store: Store; navigate: (url: string) => void }): { forIntent(i: Intent): GooglePort } {
  if (import.meta.env.VITE_E2E_STANDIN === '1') {
    const adapter = createGoogleAdapter({
      requestIdToken: (hashed) => {
        const bridge = (window as unknown as { __FHR_E2E_GOOGLE__?: E2eGoogle }).__FHR_E2E_GOOGLE__;
        return bridge ? bridge.getIdToken(hashed) : Promise.reject(new Error('failed'));
      },
    });
    return { forIntent: () => adapter };
  }
  return createRedirectGoogle(o);
}
