import { useEffect, useState } from 'react';

// What a person has typed in a form beside which the sidebar stands (STORY-121 left this open; STORY-133): another page opened from the sidebar does not lose it. In memory only, never stored, sent or logged;
// it ends when the form is saved or given up, and at every way out of the account (clearKnownNames in FamilyFlow.tsx).
const kept = new Map<string, unknown>();
export const dropFormDraft = (key: string): void => { kept.delete(key); };
export const clearFormDrafts = (): void => { kept.clear(); };

/** The fields of one form as one value. They start as they were left, else as `start` says. */
export function useFormDraft<T extends object>(key: string, start: () => T): [T, (next: Partial<T>) => void] {
  const [fields, setFields] = useState<T>(() => (kept.get(key) as T | undefined) ?? start());
  const [typed, setTyped] = useState(() => kept.has(key));
  useEffect(() => { if (typed) kept.set(key, fields); }, [key, typed, fields]);
  return [fields, (next) => { setTyped(true); setFields((f) => ({ ...f, ...next })); }];
}
