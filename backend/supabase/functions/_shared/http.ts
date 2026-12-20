// Shared helpers for the ops Edge Functions. Responses carry codes only: never a record, a secret or a stack trace.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.1';

export * from './respond.ts';

// Service-role client from the variables the Supabase runtime provides. Created per request: no session, no storage.
export function serviceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('missing_runtime_env');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
