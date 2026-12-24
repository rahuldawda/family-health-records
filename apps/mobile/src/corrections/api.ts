import { createCorrectionsApi } from '@fhr/core';

/** STORY-114: the reads and the one write of a correction: our own origin, nothing kept on the phone. */
export const correctionsApi = createCorrectionsApi({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
});
