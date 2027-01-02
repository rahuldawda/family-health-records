// STORY-125, ADR-014: a test that is not in the dictionary, kept under the name the report prints ("own test"). Which values of one person are one trend, and what the trend is called.
// Pure: no I/O, nothing logged. A name is health data: it is never a key, an id or part of an address. The key of a trend is the id of one of its values.
import { getMarker } from '../markers/index.ts';
import { sampleInName } from '../extraction/sample.ts';

/** A name as it is compared: case, spaces and signs fold; letters of every script stay, and so do %, # and + ("NEUT%" and "NEUT#" are two tests). */
export const ownNameKey = (name: string): string => name.normalize('NFKC').toLowerCase().replace(/[\u00b5\u03bc]/g, 'u').replace(/[^\p{L}\p{M}\p{N}%#+]+/gu, ' ').trim();
/** A unit as it is compared: like the dictionary's fold, but m (milli) and M (mega) stay apart. */
export const ownUnitKey = (unit: string): string => unit.normalize('NFKC').replace(/[\u00b5\u03bc]/g, 'u').replace(/\s+/g, '').replace(/[^M]+/g, (s) => s.toLowerCase());

// ---------- the sample: the same name and unit in blood and in urine are two tests
/** How a sample is said in a name, and the words that say only the sample. */
const SAMPLES: Record<string, { word: string; same: string[] }> = {
  urine: { word: 'urine', same: ['urine', 'urinary'] }, stool: { word: 'stool', same: ['stool', 'faeces', 'feces', 'faecal', 'fecal'] }, csf: { word: 'CSF', same: ['csf', 'cerebrospinal fluid'] },
  semen: { word: 'semen', same: ['semen', 'seminal'] }, pleural_fluid: { word: 'pleural fluid', same: ['pleural fluid'] }, ascitic_fluid: { word: 'ascitic fluid', same: ['ascitic fluid'] },
};
/** The sample of an own test as it is compared. The name a person saved comes first, then what the paper said at the row. Blood, no sample named, and not known are '' (most results are of blood). */
export function ownSampleOf(name: string, printedSample?: string | null): string {
  const inName = sampleInName(name);
  if (inName === 'unclear') return '';   // the words that say it are in the name, and the name is compared
  const s = inName ?? printedSample ?? '';
  return s === 'blood' || s === 'none' ? '' : s;
}
/** True when nobody can say yet which sample a value is from: the screen asks for it in the name. */
export const sampleNotKnown = (name: string, printedSample?: string | null): boolean => sampleInName(name) === null && (!printedSample || printedSample === 'unclear');
/** The name with its sample, when the paper names another one than blood and the name does not: "Calcium, urine". */
export function withSample(name: string, printedSample?: string | null): string {
  const s = SAMPLES[printedSample ?? ''];
  return s === undefined || name.trim() === '' || sampleInName(name) !== null ? name : `${name}, ${s.word}`;
}
/** Blood is what most results are of, so a name that says it is the name without it (clinical-data-specialist, 2 Jan 2027): "blood", "serum" or "plasma" behind the last comma, and "serum" as the first or the last word. "Whole blood", "Occult blood" and "Plasma cells" are names. */
function withoutBlood(name: string): string {
  const key = ownNameKey(name.normalize('NFKC').replace(/,\s*(?:blood|serum|plasma)\s*$/i, ''));
  return key.replace(/^serum | serum$/g, '') || ownNameKey(name);
}
/** Name and sample as they are compared: "Calcium, urine", "Urine calcium" and "Calcium" under a urine heading are one. */
export function ownTestKey(name: string, printedSample?: string | null): { name: string; sample: string } {
  const sample = ownSampleOf(name, printedSample);
  if (sample === '' && sampleInName(name) === 'blood') return { name: withoutBlood(name), sample };
  let key = ` ${ownNameKey(name)} `;
  for (const w of SAMPLES[sample]?.same ?? []) key = key.split(` ${w} `).join(' ');
  return { name: key.trim() || ownNameKey(name), sample };
}

const PREFIX = 'own:';
/** The key of an own trend (`Series.markerCode`): the id of its earliest value. */
export const ownKeyOf = (valueId: string): string => `${PREFIX}${valueId}`;
export const isOwnKey = (key: string): boolean => key.startsWith(PREFIX);
export const valueIdOfKey = (key: string): string => key.slice(PREFIX.length);

/** The own name of a row, with its sample when that is not blood, or null: a row with a dictionary test has none. */
export const ownNameOf = (r: { marker_code: string | null; own_test_name?: string | null; printed_sample?: string | null }): string | null => (!r.marker_code && r.own_test_name ? withSample(r.own_test_name, r.printed_sample) : null);
/** Which trend a row belongs to, for grouping in memory only (never shown, sent or stored); null when its test is not known. A value whose sample is unclear is a trend of its own, until its name says the sample. */
export function trendKeyOf(r: { id: string; marker_code: string | null; own_test_name?: string | null; printed_sample?: string | null; unit_original: string | null }): string | null {
  if (r.marker_code || !r.own_test_name) return r.marker_code || null;
  const { name, sample } = ownTestKey(r.own_test_name, r.printed_sample);
  return `${PREFIX}${name}\u0000${ownUnitKey(r.unit_original ?? '')}\u0000${sample === 'unclear' ? r.id : sample}`;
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
