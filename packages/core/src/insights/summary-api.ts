// S5-B8 (STORY-028): the one read of the Home summary. The values come through S5-B6's `chart_values` (POST, the profile id in the body). The waiting and report counts come from S5-B7's
// `trends_counts` (POST, the profile id in the body; pending values of ready, not trashed reports only), through createDocumentInfoApi. No GET of lab_values or documents is made here.
// A pending value is only ever counted, never shown (STORY-028 AC7). Nothing is cached or logged: rows live in memory (ADR-006).
import type { BackendOptions } from '../backend-api.ts';
import { createChartApi } from './chart-api.ts';
import { createDocumentInfoApi } from './document-info.ts';
import type { ChartRow } from './series.ts';

export type SummaryReadResult =
  | { ok: true; rows: ChartRow[]; pending: number; reports: number }
  | { ok: false; code: 'offline' | 'failed' | 'forbidden' };
export type SummaryRead = (personId: string) => Promise<SummaryReadResult>;

export function createSummaryApi(o: BackendOptions) {
  const chart = createChartApi(o);
  const counts = createDocumentInfoApi(o);
  return {
    async read(accessToken: string, personId: string): Promise<SummaryReadResult> {
      const [values, waiting] = await Promise.all([chart.chartValues(accessToken, personId, null), counts.waitingCount(accessToken, personId)]);
      if (!values.ok) return { ok: false, code: values.code === 'offline' ? 'offline' : values.code === 'forbidden' ? 'forbidden' : 'failed' };
      if (!waiting.ok) return { ok: false, code: waiting.code };
      return { ok: true, rows: values.rows, pending: waiting.waiting, reports: waiting.reports };
    },
  };
}
export type SummaryApi = ReturnType<typeof createSummaryApi>;
