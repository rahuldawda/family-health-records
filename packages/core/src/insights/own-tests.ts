// STORY-125, ADR-014: a test that is not in the dictionary, kept under the name the report prints ("own test"). Which values of one person are one trend, and what the trend is called.
// Pure: no I/O, nothing logged. A name is health data: it is never a key, an id or part of an address. The key of a trend is the id of one of its values.
import { getMarker } from '../markers/index.ts';

/** A name as it is compared: case, spaces and signs fold; letters of every script stay, and so do %, # and + ("NEUT%" and "NEUT#" are two tests). */
export const ownNameKey = (name: string): string => name.normalize('NFKC').toLowerCase().replace(/[\u00b5\u03bc]/g, 'u').replace(/[^\p{L}\p{M}\p{N}%#+]+/gu, ' ').trim();
/** A unit as it is compared: like the dictionary's fold, but m (milli) and M (mega) stay apart. */
export const ownUnitKey = (unit: string): string => unit.normalize('NFKC').replace(/[\u00b5\u03bc]/g, 'u').replace(/\s+/g, '').replace(/[^M]+/g, (s) => s.toLowerCase());

const PREFIX = 'own:';
/** The key of an own trend (`Series.markerCode`): the id of its earliest value. */
export const ownKeyOf = (valueId: string): string => `${PREFIX}${valueId}`;
export const isOwnKey = (key: string): boolean => key.startsWith(PREFIX);
export const valueIdOfKey = (key: string): string => key.slice(PREFIX.length);

/** The own name of a row, or null: a row with a dictionary test has none. */
export const ownNameOf = (r: { marker_code: string | null; own_test_name?: string | null }): string | null => (!r.marker_code && r.own_test_name ? r.own_test_name : null);
/** Which trend a row belongs to, for grouping in memory only (never shown, sent or stored); null when its test is not known. */
export function trendKeyOf(r: { marker_code: string | null; own_test_name?: string | null; unit_original: string | null }): string | null {
  const name = ownNameOf(r);
  return name === null ? r.marker_code || null : `${PREFIX}${ownNameKey(name)}\u0000${ownUnitKey(r.unit_original ?? '')}`;
}

/** The words for a series: the own name as the newest report prints it, else the dictionary's name, else the code. */
export const seriesName = (s: { markerCode: string; ownName?: string }): string => s.ownName ?? getMarker(s.markerCode)?.name ?? s.markerCode;
/** The series of a key. An own trend is found by any of its values, so a screen stays open when an older report is added. */
export function findSeries<S extends { markerCode: string; points: ReadonlyArray<{ id: string }>; signed?: ReadonlyArray<{ id: string }> }>(series: readonly S[], key: string): S | undefined {
  const same = series.find((s) => s.markerCode === key);
  if (same || !isOwnKey(key)) return same;
  const id = valueIdOfKey(key);
  return series.find((s) => isOwnKey(s.markerCode) && (s.points.some((p) => p.id === id) || (s.signed ?? []).some((p) => p.id === id)));
}
