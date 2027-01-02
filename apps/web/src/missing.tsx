import { useState, type ReactNode } from 'react';

/** The first thing a form still needs: the field (a selector, so a radio row works too) and the words that ask for it. */
export interface Missing { field: string; words: string }

/**
 * One rule for what is missing in a form (STORY-122): the button can always be pressed. A press with something missing moves the focus to the first missing field, and the words stand there;
 * nothing is said before that. They go when the field is filled, and the next missing field is asked for only by the next press.
 */
export function useMissing(first: Missing | null, testId: string) {
  const [asked, setAsked] = useState<string | null>(null);
  const shown = first !== null && asked === first.field;
  const id = `${testId}-text`;
  return {
    /** True when something is missing: it has been asked for, and the press ends here. */
    ask: (): boolean => {
      if (!first) return false;
      setAsked(first.field);
      document.querySelector<HTMLElement>(first.field)?.focus();
      return true;
    },
    /** Drawn under each field; empty for all but the one that was asked for. */
    at: (...fields: string[]): ReactNode => (shown && fields.includes(first.field) ? <p id={id} className="error-text" role="alert" data-testid={testId}>{first.words}</p> : null),
    /** For `aria-describedby` of a field: the id of the words, while they stand under it. */
    by: (field: string): string | undefined => (shown && first.field === field ? id : undefined),
  };
}
