// STORY-103 AC6: the apps take every colour from @fhr/ui. Allow-list: print (black and white) and the QR code (dark on white), nothing else.
// This guards: it passes while the sources are clean.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const repo = join(import.meta.dirname, '../../..');
const files = (dir: string) => readdirSync(join(repo, dir), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => join(repo, dir, f));
const LITERAL = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b(?![\w-])|\b(?:rgb|rgba|hsl|hsla)\(/g;
const BLACK_WHITE = /^#(?:000|fff|000000|ffffff)$/i;

/** colours.css is the generated token stylesheet: its values are checked against the tokens by apps/web/test/STORY-103.colour-css.test.ts. */
const strays = (): string[] => [...files('apps/web/src'), ...files('apps/mobile/src')].flatMap((path) => {
  const name = relative(repo, path);
  if (name === 'apps/web/src/colours.css') return [];
  // comments say colours in words; a literal in code is what counts
  const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return code.split('\n').flatMap((line) => (line.match(LITERAL) ?? []).filter((lit) => {
    if (/QrCode\.tsx$/.test(name)) return !BLACK_WHITE.test(lit);
    if (name.endsWith('.css') && /@media print/.test(line)) return !BLACK_WHITE.test(lit);
    // scrims behind sheets become color.scrim (tokens.md 2.1)
    return true;
  }).map((lit) => `${name}: ${lit}`));
});

describe('STORY-103 AC6 no colour literal in the apps', () => {
  it('STORY-103 AC6 no hex, rgb() or hsl() colour outside the tokens, print and QR code', () => expect(strays()).toEqual([]));
});
