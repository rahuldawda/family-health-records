import { createReviewApi } from '@fhr/core';

/** The review's reads and writes: our own origin, never cached by the browser (nothing of a person stays in the HTTP cache). */
export const reviewApi = createReviewApi({
  url: import.meta.env.VITE_SUPABASE_URL ?? '',
  publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
  fetchFn: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
});
