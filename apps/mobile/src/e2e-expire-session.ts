// STORY-051, E2E build only (required from AppRoot behind the literal EXPO_PUBLIC_E2E_STANDIN flag, so it is in no production bundle): marks the stored access token as expired. Only the time the auth library reads is
// changed; the tokens themselves are not, and nothing is logged. With flight mode on, the refresh then fails and the app starts as after an hour away.
import { storedSession } from './supabase.ts';

export async function expireStoredSession(): Promise<boolean> {
  const raw = await storedSession.read();
  if (!raw) return false;
  const session = JSON.parse(raw) as Record<string, unknown>;
  await storedSession.write(JSON.stringify({ ...session, expires_at: Math.floor(Date.now() / 1000) - 60 }));
  return true;
}
