// Auth options for the mobile Supabase client (STORY-085 M9). Kept apart from supabase.ts so tests can build them without a client.
import { createSecureTokenStorage, type SecureStoreLike, type TokenStorage } from './token-storage.ts';

export interface MobileAuthOptions {
  storage: TokenStorage;
  persistSession: true;
  autoRefreshToken: true;
  detectSessionInUrl: false; // a session in a link or deep link is never read (invite tokens are not sessions)
}

export function createAuthOptions(secureStore: SecureStoreLike): MobileAuthOptions {
  return {
    storage: createSecureTokenStorage(secureStore),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  };
}
