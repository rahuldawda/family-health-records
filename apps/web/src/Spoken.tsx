import type { ReactNode } from 'react';

/** Text that holds a sign ("<50"): the eye reads it as written, a screen reader reads `spoken` instead. With no `spoken` it is plain text. */
export function Spoken({ children, spoken }: { children: ReactNode; spoken: string | null }) {
  if (spoken === null) return <>{children}</>;
  return <><span aria-hidden="true">{children}</span><span className="visually-hidden">{spoken}</span></>;
}
