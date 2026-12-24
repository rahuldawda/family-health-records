// STORY-114: `autoFocus` must not come back into the app: on Android typed letters could be lost with it (run 51623598360). Use `useFocusOnOpen` (src/focus-on-open.ts).
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sources = ['../src/', '../app/'].flatMap((dir) => {
  const at = new URL(dir, import.meta.url);
  return (readdirSync(at, { recursive: true }) as string[]).filter((f) => /\.[jt]sx?$/.test(f)).map((f) => ({ name: `${dir.slice(3)}${f}`, text: readFileSync(new URL(f, at), 'utf8') }));
});
/** Comments may name it. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\/|(?<![:'"`])\/\/.*$/gm, '');

describe('STORY-114 no autoFocus in the Android app', () => {
  it('STORY-114 no source file uses it (it loses typed letters on Android: use useFocusOnOpen)', () => {
    expect(sources.length).toBeGreaterThan(50);
    expect(sources.filter((s) => /\bautoFocus\b/.test(code(s.text))).map((s) => s.name)).toEqual([]);
  });
});
