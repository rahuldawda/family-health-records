import type { ReactNode, Ref } from 'react';

/** The heading of a part of a page (components.md sections 2 and 13): 15/20 in 500, 32 above it and 8 below in Standard; Calm has its own size. A page's title is `PageTitle`. */
export function SectionHeading({ children, id, testId, focusRef, level = 2 }: { children: ReactNode; id?: string | undefined; testId?: string | undefined; /** The heading takes the focus when its part comes. */ focusRef?: Ref<HTMLHeadingElement>; level?: 2 | 3 }) {
  const Tag = level === 3 ? 'h3' : 'h2';
  return <Tag ref={focusRef} id={id} tabIndex={focusRef ? -1 : undefined} className="block-title" data-testid={testId}>{children}</Tag>;
}
