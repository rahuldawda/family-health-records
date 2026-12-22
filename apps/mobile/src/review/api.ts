import { createReviewApi } from '@fhr/core';

/** The review's reads and writes: our own origin. No `cache` option on the phone (React Native's fetch would add `_=` to the address) and nothing is kept on disk. */
export const reviewApi = createReviewApi({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
});
