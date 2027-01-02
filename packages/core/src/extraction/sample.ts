// STORY-125, ADR-014 part 5: which sample a row is from, as far as the paper says it: one fixed code, stored with the value (`lab_values.printed_sample`). It names a trend of a test that is not in the
// list and never chooses a test. The words are the clinical list's (specimen-words.json). Pure.
import { otherSpecimens } from './matching.ts';

/** `none`: the page was read and names no sample. `unclear`: another sample than blood may be meant, and nothing at the row says which. */
export type PrintedSample = 'none' | 'blood' | 'urine' | 'stool' | 'csf' | 'semen' | 'pleural_fluid' | 'ascitic_fluid' | 'unclear';
const CODES: Record<string, PrintedSample> = { urine: 'urine', stool: 'stool', csf: 'csf', semen: 'semen', 'pleural fluid': 'pleural_fluid', 'ascitic fluid': 'ascitic_fluid' };
const BLOOD = /\b(?:blood|serum|plasma|edta)\b/i;
// in a test's own name "blood" is often what was looked for ("Occult blood", "Red blood cells" in urine)
const BLOOD_IN_NAME = /\b(?:serum|plasma|edta|whole blood)\b|,\s*blood\s*$/i;

function said(text: string, blood: RegExp): PrintedSample | null {
  const all = new Set<PrintedSample>(otherSpecimens(text).map((s) => CODES[s] ?? 'unclear'));   // "other fluid" is many fluids
  if (blood.test(text.replace(/\b(?:occult blood|plasma cells?)\b/gi, ' '))) all.add('blood');
  return all.size === 0 ? null : all.size === 1 ? [...all][0]! : 'unclear';
}
/** The sample a heading or a sample line names; null when it names none. */
export const sampleSaid = (text: string): PrintedSample | null => said(text, BLOOD);
/** The sample a test's own name says ("Calcium, urine", "Serum calcium", "Calcium, blood"); null when it says none. */
export const sampleInName = (name: string): PrintedSample | null => said(name, BLOOD_IN_NAME);

/** What stands around a row. `line`: the sample line that holds for it on its own page. `other`: a sample line of an earlier page, or one below the table, that names another sample. */
export interface SampleCues { name: string; panel: string | null; title: string | null; line: string | null; other: boolean }
/** The nearest word decides: the name, then the heading above the row, then the title and the sample line of the page (when these two differ it is unclear). What only another page says is never taken as known. */
export function sampleOfRow(c: SampleCues): PrintedSample {
  const near = sampleInName(c.name) ?? (c.panel === null ? null : sampleSaid(c.panel));
  if (near !== null) return near;
  const page = new Set([c.title, c.line].map((t) => (t === null ? null : sampleSaid(t))).filter((s): s is PrintedSample => s !== null));
  return page.size === 1 ? [...page][0]! : page.size > 1 || c.other ? 'unclear' : 'none';
}
