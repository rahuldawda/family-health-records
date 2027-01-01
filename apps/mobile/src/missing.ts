import { useEffect, useState, type RefObject } from 'react';
import { AccessibilityInfo, findNodeHandle } from 'react-native';
import { focusNode } from './upload/focus.ts';

/** The first thing a form still needs: the field and the words that ask for it. */
export interface Missing { field: string; words: string }

/**
 * One rule for what is missing in a form (STORY-122), as on the web: the button can always be pressed. A press with something missing moves the focus to the first missing field and says the words;
 * nothing is said before that. They stand above the button, which is pinned, so they are seen also when the field is off the screen.
 */
export function useMissing(first: Missing | null) {
  const [asked, setAsked] = useState<{ field: string; times: number }>({ field: '', times: 0 });
  return {
    /** True when something is missing: it has been asked for, and the press ends here. */
    ask: (): boolean => {
      if (!first) return false;
      setAsked((a) => ({ field: first.field, times: a.times + 1 }));
      return true;
    },
    words: first && asked.field === first.field ? first.words : null,
    /** Goes up each time this field is asked for: it takes the focus then. */
    key: (field: string): number => (asked.field === field ? asked.times : 0),
  };
}

/** Puts TalkBack focus on a control each time `key` goes up. */
export function useFocusKey(ref: RefObject<unknown>, key: number | undefined): void {
  useEffect(() => { if (key) focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [key, ref]);
}
