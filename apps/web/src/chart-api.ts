import { createChartApi } from '@fhr/core';

/** The one read path of Trends: `rpc/chart_values` by POST, our own origin, never cached by the browser (nothing of a person stays in the HTTP cache). */
export const chartApi = createChartApi({
  url: import.meta.env.VITE_SUPABASE_URL ?? '',
  publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
  fetchFn: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
});
