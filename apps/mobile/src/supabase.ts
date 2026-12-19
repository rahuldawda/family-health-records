// The mobile Supabase client. The session lives in the Keystore-backed secure store (token-storage.ts), never in plain storage.
// EXPO_PUBLIC_* values are inlined at build time; the publishable key is public by design (backend RLS is the protection).
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { createAuthOptions } from './supabase-auth-options.ts';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set');

export const supabase = createClient(url, key, { auth: createAuthOptions(SecureStore) });
