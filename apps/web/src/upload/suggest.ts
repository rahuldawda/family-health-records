// S5-A8: the suggestions of UP-7, made on the device from the text of the kept pages by the core suggesters. This file only calls them and shapes the answer for the screen; it holds no rule of its own,
// reads nothing but its arguments, and keeps nothing: the text and the name on the report are not returned, stored or logged. A failure is "nothing suggested" with no type chosen (contract OPEN-2).
import { suggestDocumentType, suggestMetadata, type PersonProfile } from '@fhr/core';
import type { SuggestionInput } from './reviewForm.ts';

const NOTHING: SuggestionInput = { type: null, date: null, lab: '', doctor: '', namedId: null };

/** `profiles` are only the people the user may add for (the pool is filtered before matching, security 2.6). `today` is 'YYYY-MM-DD' in India. */
export function suggestionsFor(texts: readonly string[], profiles: readonly PersonProfile[], today: string): SuggestionInput {
  try {
    const pages = [...texts];
    const type = suggestDocumentType(pages.join('\n'));
    const meta = suggestMetadata(pages, profiles, profiles.map((x) => x.id), today);
    return { type: type.type, date: meta.date, lab: meta.lab, doctor: meta.doctor, namedId: meta.personId };
  } catch {
    return NOTHING; // the error is dropped: its text may hold a value
  }
}
