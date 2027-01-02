import { type ReactNode } from 'react';

const SIGN = { bigger: '+', smaller: '\u2212', back: '\u2190', on: '\u2192' } as const;

/** STORY-122: a button whose sign is enough to see (plus, minus, an arrow). Its words are its spoken name and its tooltip. In Calm the words stay on the button: large buttons, few of them. */
export function SignButton({ sign, name, calm = false, className, testId, off, onPress }: { sign: keyof typeof SIGN; name: string; calm?: boolean; className: string; testId: string; /** Pressing does nothing now (it stays focusable). */ off?: boolean; onPress: () => void }): ReactNode {
  return (
    <button type="button" className={calm ? className : `${className} btn-sign`} data-testid={testId} aria-disabled={off || undefined} aria-label={calm ? undefined : name} title={calm ? undefined : name} onClick={onPress}>
      {calm ? name : <span aria-hidden="true">{SIGN[sign]}</span>}
    </button>
  );
}
