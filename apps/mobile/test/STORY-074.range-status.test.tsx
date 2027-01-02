// STORY-074 AC1, AC2, AC3, AC5 (S5-B6, mobile unit): the RangeStatus component as markup. Plan: docs/testing/s5/S5-B6.md. The shared spec is packages/ui/src/range-status.ts (see packages/ui/test/STORY-074.range-status.test.ts).
// Component under test (proposed by the qa-lead; tell the qa-lead before renaming): apps/mobile/src/RangeStatus.tsx
//   <RangeStatus state marker value unit low? high? />      state: 'high' | 'low' | 'in_range' | 'no_range' | any string (an unknown state draws "No range on report")
//   renders one element data-testid="range-status" (aria-label = rangeStatusLabel(...); the state drawn is read from the icon id), inside it an icon element data-testid="range-status-icon-<icon name from the spec>"
//   (decorative, hidden from screen readers) and a text element data-testid="range-status-word" holding the catalogue word. No other text.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { RANGE_STATES, rangeStatusLabel, rangeStatusSpec } from '@fhr/ui';
import { all, byId, idsOf, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { RangeStatus } = await import('../src/RangeStatus.tsx');

const i18n = createI18n({ locale: 'en-IN' }).instance;
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={i18n}>{el}</I18nextProvider>);
const draw = (state: string, o: { low?: string | null; high?: string | null } = { low: '0', high: '150' }) => render(<RangeStatus size="doctor" state={state} marker="Triglycerides" value="168" unit="mg/dL" {...o} />);
const WORDS = ['High', 'Low', 'In range', 'No range on report', "Can't tell if High or Low"];

describe('STORY-074 AC1 the five states are drawn with an icon, a word and a state', () => {
  it.each(RANGE_STATES.map((s, i) => [s, WORDS[i]!] as const))('STORY-074 AC1 %s shows the icon of its spec and the word %s', (state, word) => {
    const html = draw(state);
    const icon = rangeStatusSpec(state).icon;
    expect(idsOf(html)).toContain(`range-status-icon-${icon}`);
    expect(text(byId(html, 'range-status-word'))).toBe(word);
    // the state drawn is read from the icon ids of the contract (<testId>-icon-<iconName>): its own icon is there and the icons of the other four states are not
    for (const other of RANGE_STATES) {
      const id = `range-status-icon-${rangeStatusSpec(other).icon}`;
      if (other === state) expect(idsOf(html)).toContain(id);
      else expect(idsOf(html)).not.toContain(id);
    }
  });
  it('STORY-074 AC1 the five states draw five different icon ids', () => {
    const ids = RANGE_STATES.map((s) => idsOf(draw(s)).filter((i) => i.startsWith('range-status-icon-'))[0]);
    expect(new Set(ids).size).toBe(5);
  });
  it('STORY-074 AC2 greyscale: nothing but the icon and the word tells the states apart, and both are present for every state (no state is colour only)', () => {
    for (const s of RANGE_STATES) {
      const html = draw(s);
      expect(idsOf(html).filter((i) => i.startsWith('range-status-icon-'))).toHaveLength(1);
      expect(text(byId(html, 'range-status-word')).length).toBeGreaterThan(0);
    }
  });
});

describe('STORY-074 STORY-132 AC6 the status in Standard and in Calm (OD-068); the pill with an icon is Doctor Mode\'s', () => {
  it.each(['standard', 'calm'] as const)('STORY-074 AC2 STORY-132 AC6 %s: High and Low each have a shape of their own beside the word; the others are their word alone, so none is told by colour only', (size) => {
    const drawn = RANGE_STATES.map((s) => render(<RangeStatus size={size} state={s} />));
    expect(Object.fromEntries(RANGE_STATES.map((s, i) => [s, idsOf(drawn[i]!).filter((x) => x.startsWith('range-status-icon-')).length]))).toEqual({ high: 1, low: 1, in_range: 0, no_range: 0, unclear: 0 });
    expect(drawn.map((h) => text(byId(h, 'range-status-word')))).toEqual(WORDS);
    const shape = (h: string) => / d="([^"]+)"/.exec(h)?.[1];
    expect(shape(drawn[RANGE_STATES.indexOf('high')]!)).not.toBe(shape(drawn[RANGE_STATES.indexOf('low')]!));
  });
});

describe('STORY-074 AC3 the accessible label', () => {
  it('STORY-074 AC3 it is "<marker> <value> <unit>, <status word>, report range <low> to <high>"', () => {
    expect(byId(draw('high'), 'range-status')!.attrs['aria-label']).toBe('Triglycerides 168 mg/dL, High, report range 0 to 150');
  });
  it('STORY-074 AC3 it equals what the shared spec builds, for every state', () => {
    for (const s of RANGE_STATES) {
      const word = WORDS[RANGE_STATES.indexOf(s)]!;
      const range = s === 'no_range' ? { low: null, high: null } : { low: '0', high: '150' };
      expect(byId(draw(s, range), 'range-status')!.attrs['aria-label']).toBe(rangeStatusLabel({ marker: 'Triglycerides', value: '168', unit: 'mg/dL', word, ...range }));
    }
  });
  it('STORY-074 AC3 with no range printed the label has no range part', () => {
    expect(byId(draw('no_range', { low: null, high: null }), 'range-status')!.attrs['aria-label']).toBe('Triglycerides 168 mg/dL, No range on report');
  });
  it('STORY-074 AC3 the icon carries no text of its own (the word and the label carry the meaning; Maestro checks importantForAccessibility on a device)', () => {
    const icon = all(draw('high'), (e) => (e.attrs['data-testid'] ?? '').startsWith('range-status-icon-'))[0]!;
    expect(text(icon)).toBe('');
  });
});

describe('STORY-074 AC5 no advice and no interpretation, and unknown states are safe', () => {
  it('STORY-074 AC5 the visible text of every state is exactly one of the five catalogue strings', () => {
    for (const s of RANGE_STATES) expect(WORDS).toContain(pageText(draw(s)));
  });
  it('STORY-074 AC5 an unknown state draws "No range on report" and the no_range icon', () => {
    const html = draw('critical');
    expect(text(byId(html, 'range-status-word'))).toBe('No range on report');
    expect(idsOf(html)).toContain(`range-status-icon-${rangeStatusSpec('no_range').icon}`);
    expect(pageText(html)).not.toMatch(/critical/i);
  });
  it('STORY-074 the word wraps at large text: no line limit, nowrap or ellipsis in its style', () => {
    const style = byId(draw('no_range', { low: null, high: null }), 'range-status-word')!.attrs.style ?? '';
    expect(style).not.toMatch(/nowrap|ellipsis|line-clamp|overflow:\s*hidden/);
  });
});
