// STORY-102: every screen takes its colours from the chosen set, through the custom properties of the generated colours.css. A fixed colour would stay
// the same in every set. The exceptions are listed: a QR code is black on white so that a camera can read it, and paper is white.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
const HEX_OR_FUNCTION = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:rgba?|hsla?)\(/;
const ALLOWED: Record<string, RegExp[]> = {
  'QrCode.tsx': [/fill="#fff"/, /fill="#000"/],
  'styles.css': [/^@media print .*background: #fff; color: #000;/, /^\.invite-qr /],
};
const without = (file: string, line: string): string => ((ALLOWED[file] ?? []).some((a) => a.test(line)) ? '' : line);

describe('STORY-102 screens take their colours from the chosen set (web)', () => {
  it('STORY-102 no fixed colour in a screen or a style sheet', () => {
    const found = files(SRC).flatMap((path) => {
      const file = relative(SRC, path);
      if (!/\.(tsx?|css)$/.test(file) || file === 'colours.css') return [];
      const bad = file.endsWith('.css') ? new RegExp(`${HEX_OR_FUNCTION.source}|:\\s*(?:white|black)\\b`) : new RegExp(`${HEX_OR_FUNCTION.source}|['"](?:white|black)['"]|\\bcolor\\.(?:light|dark)\\b|\\bpalettes\\[`);
      return readFileSync(path, 'utf8').split('\n').flatMap((line, i) => (bad.test(without(file, line)) && !/^\s*(\/\/|\*|\/\*)/.test(line) ? [`${file}:${i + 1}`] : []));
    });
    expect(found).toEqual([]);
  });
});
