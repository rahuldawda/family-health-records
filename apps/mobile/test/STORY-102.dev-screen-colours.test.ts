// STORY-102: every Android screen takes its colours from the chosen set, through `useColors`. A fixed colour, the `color` table of `@fhr/ui` or a lookup by
// the phone's colour scheme would ignore the chosen set. The exceptions are listed by file and line.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
const BAD = /['"`]#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})['"`]|\b(?:rgba?|hsla?)\(|[cC]olor:\s*['"](?:white|black|red|green|blue|gr[ae]y)['"]|\bcolor\.(?:light|dark)\b|\bcolor\[|\buseColorScheme\b|\bpalettes\[/;
const ALLOWED: Record<string, RegExp[]> = {
  // the provider of the chosen set itself
  'appearance.tsx': [/useColorScheme/, /palettes\[provided\.palette\]/, /theme \? palettes\[theme\]\[resolved\]/],
  // the swatches show each set, not the chosen one
  'AppearanceChoice.tsx': [/palettes\[palette\]\[resolved\]/],
  // a QR code is black on white so that a camera can read it
  'QrCode.tsx': [/QR_LIGHT = '#FFFFFF'/, /backgroundColor: '#000000'/],
  // the database self-check mark of test builds only
  'AppRoot.tsx': [/EXPO_PUBLIC_E2E_STANDIN === '1' && selfCheck/],
};

describe('STORY-102 screens take their colours from the chosen set (Android)', () => {
  it('STORY-102 no fixed colour and no lookup by the phone scheme in a screen', () => {
    const found = files(SRC).flatMap((path) => {
      const file = relative(SRC, path);
      if (!/\.tsx?$/.test(file)) return [];
      return readFileSync(path, 'utf8').split('\n').flatMap((line, i) => (BAD.test(line) && !(ALLOWED[file] ?? []).some((a) => a.test(line)) && !/^\s*(\/\/|\*|\/\*)/.test(line) ? [`${file}:${i + 1}`] : []));
    });
    expect(found).toEqual([]);
  });
  // the exception above opens a door: without this any screen could ask for a fixed colour (qa-lead, reports/qa-amend-new-look.md point 5)
  it('STORY-102 STORY-132 only the colour choice draws in a colour that was not chosen', () => {
    const users = (re: RegExp) => files(SRC).filter((p) => /\.tsx?$/.test(p) && re.test(readFileSync(p, 'utf8'))).map((p) => relative(SRC, p)).sort();
    expect(users(/\btheme=\{/)).toEqual(['AppearanceChoice.tsx']);
    expect(users(/\buseThemeColors\(/)).toEqual(['appearance.tsx', join('emergency', 'CardFace.tsx')]);
  });
});
