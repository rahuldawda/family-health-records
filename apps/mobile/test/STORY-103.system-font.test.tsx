// STORY-103 AC8 (Android): the default face, three weights, tabular figures on lab values.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { byId } from './helpers/html.ts';
import { css, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ReadBlock } = await import('../src/review/parts.tsx');

const SRC = join(import.meta.dirname, '../src');
const sources = () => readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => [f, readFileSync(join(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')] as const);

describe('STORY-103 AC8 the system font (Android)', () => {
  // STORY-132 AC9: the app brings its own fonts. One file says which; the large letters of the card and the numbers in a chart name theirs; every other text goes through src/text.tsx
  it('STORY-103 AC8 STORY-132 AC9 a font is named in one place, and Calm has the phone\'s own (guard)', () => {
    expect(sources().filter(([, s]) => /\bfontFamily\s*:/.test(s)).map(([f]) => f).sort()).toEqual([join('emergency', 'EmergencyCard.tsx'), 'text.tsx', join('trends', 'LookChartView.tsx')]);
    expect(sources().filter(([f, s]) => f !== 'text.tsx' && /import \{[^}]*\bText\b[^}]*\} from 'react-native'/.test(s)).map(([f]) => f)).toEqual([]);
  });
  it('STORY-103 AC8 only the weights 400, 500 and 700', () => {
    expect(sources().flatMap(([f, s]) => [...s.matchAll(/fontWeight:\s*'(\d+)'/g)].filter((m) => !['400', '500', '700'].includes(m[1]!)).map((m) => `${f} ${m[1]}`))).toEqual([]);
  });
  it('STORY-103 AC8 the value in "Read as" uses tabular figures', () => {
    const value = { id: 'v', documentId: 'd', profileId: 'p', pageNo: 1, bbox: null, rawText: 'Synthetic row', markerCode: 'LDL_C', valueOriginal: '162', unitOriginal: 'mg/dL', valueNormalised: 162, unitNormalised: 'mg/dL', refRangeText: '< 100', refLow: null, refHigh: 100, flag: null, origin: 'parser', status: 'pending' };
    const R = ReadBlock as unknown as (p: { value: object; calm: boolean }) => React.ReactElement;
    expect(css(byId(render(<R value={value} calm={false} />), 'review-read-value'))['font-variant'] ?? '').toContain('tabular-nums');
  });
});
