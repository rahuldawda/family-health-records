import { createCorrectionsApi } from '@fhr/core';

/** The reads and the one write of a correction: our own origin, never cached by the browser. */
export const correctionsApi = createCorrectionsApi({
  url: import.meta.env.VITE_SUPABASE_URL ?? '',
  publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
  fetchFn: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
});
