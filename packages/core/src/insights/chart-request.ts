// S5-B6 (STORY-013, security note S5-B6 2.2): the chart read as a request. A POST to an RPC, so the profile id and the marker codes travel in the body and never in a URL
// (URLs end up in proxy and API logs; marker codes are health data). Pure: it builds the request, it does not send it.
import config from './chart-config.json' with { type: 'json' };

/** The most markers one read asks for: the chart's series maximum. */
export const MAX_MARKERS_PER_READ: number = config.maxSeries;

export interface ChartValuesRequest { method: 'POST'; path: string; body: { p_profile: string; p_markers: string[] | null } }

/** `markers` null means every marker. An empty list or one over the maximum throws `invalid_markers` (the message never holds a marker). */
export function chartValuesRequest(profileId: string, markers: readonly string[] | null): ChartValuesRequest {
  if (markers !== null && (markers.length === 0 || markers.length > MAX_MARKERS_PER_READ)) throw new Error('invalid_markers');
  return { method: 'POST', path: 'rest/v1/rpc/chart_values', body: { p_profile: profileId, p_markers: markers === null ? null : [...markers] } };
}
