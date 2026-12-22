// S5-A8 (STORY-011): suggested report date, patient name, lab, doctor and person. STUB: the signatures are final, the logic comes next.
// On the device only, pure, no I/O. A name never goes in a log or an error.
import type { PositionedText } from './parse.ts';
import type { TypeSuggestion } from './doc-type.ts';

/** A profile the user may add for (the UP-2 list). */
export interface PersonProfile { id: string; name: string }
export interface PersonMatch { profileId: string | null; unique: boolean }
export interface MetadataSuggestion {
  /** 'YYYY-MM-DD' (never a Date) or null; a future date is null */
  date: string | null; patientName: string; lab: string; doctor: string;
  /** the one allowed profile whose name is on the report; null when none or more than one */
  personId: string | null; personUnique: boolean;
}
export interface UploadSuggestions { type: TypeSuggestion; metadata: MetadataSuggestion }

/** The text of each page as lines (items grouped by height, left to right). Web (PDF.js) and Android (PDFium) items go through this one function. */
export function pageTextsOf(_pages: PositionedText[]): string[] { return []; }
export function parseDate(_text: string): string | null { return null; }
export function suggestReportDate(_pageTexts: string[], _today?: string): string | null { return null; }
/** allowedIds, when given, filters the profiles BEFORE matching. */
export function matchPerson(_reportName: string, _profiles: readonly PersonProfile[], _allowedIds?: readonly string[]): PersonMatch { return { profileId: null, unique: false }; }
export function suggestMetadata(_pageTexts: string[], _profiles: readonly PersonProfile[], _allowedIds?: readonly string[], _today?: string): MetadataSuggestion {
  return { date: null, patientName: '', lab: '', doctor: '', personId: null, personUnique: false };
}
/** The one call for the upload screens: never throws; a failure gives type null and empty metadata, no message. */
export function suggestForUpload(_pages: PositionedText[], _profiles: readonly PersonProfile[], _allowedIds?: readonly string[], _today?: string): UploadSuggestions {
  return { type: { type: null, suggested: false }, metadata: suggestMetadata([], []) };
}
