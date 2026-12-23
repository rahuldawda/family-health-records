// The mobile Supabase client. The session lives in the Keystore-backed secure store (token-storage.ts), never in plain storage.
// EXPO_PUBLIC_* values are inlined at build time; the publishable key is public by design (backend RLS is the protection).
import { limitRefresh, log } from '@fhr/core';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { createAuthOptions } from './supabase-auth-options.ts';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
// A missing value must not throw at import: that would blank the whole app before the first render. The client is built with a placeholder
// so the sign-in screen still shows and every call fails with a plain network error. The message names the variables, never a value.
if (!url || !key) log('supabase_env_missing', { errorCode: 'build_env_not_set' });

// A token refresh gets 15 s an attempt (React Native sets no timeout). The library reads that as a network failure: the session stays.
export const supabase = createClient(url || 'http://invalid.invalid', key || 'missing', { auth: createAuthOptions(SecureStore), global: { fetch: limitRefresh((input, init) => fetch(input, init)) } });
