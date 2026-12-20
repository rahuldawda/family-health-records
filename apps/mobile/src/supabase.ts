// The mobile Supabase client. The session lives in the Keystore-backed secure store (token-storage.ts), never in plain storage.
// EXPO_PUBLIC_* values are inlined at build time; the publishable key is public by design (backend RLS is the protection).
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { createAuthOptions } from './supabase-auth-options.ts';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// A missing value must not throw at import: that would blank the whole app before the first render. The client is built with a placeholder
// so the sign-in screen still shows and every call fails with a plain network error. The message names the variables, never a value.
// eslint-disable-next-line no-console -- static text, no data
if (!url || !key) console.error('fhr: EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY were not set at build time');

export const supabase = createClient(url || 'http://invalid.invalid', key || 'missing', { auth: createAuthOptions(SecureStore) });
