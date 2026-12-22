import { createChartApi } from '@fhr/core';

/** The one read path of Trends: `rpc/chart_values` by POST. Nothing is cached on the phone in slices 5 and 6 (the own-profile cache is slice 7). */
export const chartApi = createChartApi({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
});
