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

/** The key the session is stored under: the library's own default (supabase-js 2, SupabaseClient; a test compares them), worked out here so the app can read the stored session when the library cannot hand one out (STORY-051). */
export function storedSessionKey(url: string): string {
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
}
