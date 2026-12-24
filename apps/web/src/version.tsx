import { Fragment, type ReactNode } from 'react';

/**
 * A sentence that holds a version, with a break opportunity after each hyphen of the version that a digit follows: such a hyphen is none by itself, so "privacy-8bec595e" was one word, split inside the hex
 * at large text. `<wbr>` adds no character, so copied text is the stored version. Android has no `<wbr>` (core's `wrappableVersion`).
 */
export function withVersion(sentence: string, version: string): ReactNode {
  const parts = version.split(/(?<=-)(?=\d)/);
  const at = sentence.indexOf(version);
  if (parts.length < 2 || at < 0) return sentence;
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? <wbr /> : null}
      {(i === 0 ? sentence.slice(0, at) : '') + part + (i === parts.length - 1 ? sentence.slice(at + version.length) : '')}
    </Fragment>
  ));
}
