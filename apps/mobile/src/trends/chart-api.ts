import { createChartApi, createDocumentInfoApi } from '@fhr/core';

/** The one read path of Trends: `rpc/chart_values` by POST. Nothing is cached on the phone in slices 5 and 6 (the own-profile cache is slice 7). */
export const chartApi = createChartApi({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
});

/** The lab and the date of the report a value came from (point details): ids only in the address, two columns back. */
export const documentApi = createDocumentInfoApi({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
});
