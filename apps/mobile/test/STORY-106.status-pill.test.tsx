// STORY-106 AC1 to AC6, STORY-107 AC9 (Android; tokens.md 3): the pill. Word in onContainer on the container, icon in the status colour.
import { describe, expect, it, vi } from 'vitest';
import { color, typeDoctor } from '@fhr/ui';
import { all, byId, text } from './helpers/html.ts';
import { css, num, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { RangeStatus } = await import('../src/RangeStatus.tsx');
const { Chip, ScaleProvider } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
// the pill is Doctor Mode's (STORY-132 AC6, OD-068); Standard and Calm say the status in words, High and Low with a shape: STORY-074.range-status, STORY-132.calm-look
const inCalm = (el: React.ReactElement) => <LookSizes calm><ScaleProvider scale="calm">{el}</ScaleProvider></LookSizes>;
const c = color.light as Record<string, string>;
/** "Can't tell if High or Low" uses the noRange colours (tokens.md 3, designer's ruling). */
const UNCLEAR = 'statusNoRange';
const STATES = [['high', 'statusHigh'], ['low', 'statusLow'], ['in_range', 'statusInRange'], ['no_range', 'statusNoRange'], ['unclear', UNCLEAR]] as const;

const pill = (state: string, extra: object = {}) => {
  const P = RangeStatus as unknown as (p: Record<string, unknown>) => React.ReactElement;
  const html = render(inCalm(<P state={state} size="doctor" testId="s" {...extra} />));
  return { html, box: byId(html, 's')!, word: byId(html, 's-word')! };
};

describe('STORY-106 status pill (Android)', () => {
  it.each(STATES)('STORY-106 AC1 %s: a full-radius pill with the container fill and onContainer words', (state, role) => {
    const { box, word } = pill(state);
    expect(num(css(box)['border-radius'])).toBe(999);
    expect(css(box)['background-color']).toBe(c[`${role}Container`]);
    expect(css(word)['color']).toBe(c[`${role}OnContainer`]);
    expect([num(css(word)['font-size']), css(word)['font-weight']]).toEqual([typeDoctor.label.size, '700']);
    expect(word.attrs['data-number-of-lines']).toBeUndefined();
  });
  it.each([['doctor', 40, typeDoctor.label.size, 8, 16]] as const)('STORY-106 AC1 %s: icon %i, words %i, padding %i x %i', (size, icon, font, v, h) => {
    const { html, box, word } = pill('high', { size });
    expect(num(css(byId(html, 's-icon-arrow_upward'))['width'])).toBe(icon);
    expect(num(css(word)['font-size'])).toBe(font);
    expect([num(css(box)['padding-vertical'] ?? css(box)['padding-top']), num(css(box)['padding-horizontal'] ?? css(box)['padding-left'])]).toEqual([v, h]);
  });
  it('STORY-106 AC5 a pill is not touchable', () => {
    const { html } = pill('high');
    expect(all(html, (e) => e.tag === 'button')).toEqual([]);
    expect(css(pill('high').box)['background-color']).toBe(c['statusHighContainer']);
  });
  it('STORY-106 AC1 STORY-107 AC9 source deleted is inside the one pill, after the range word', () => {
    const { box, html } = pill('high', { sourceDeleted: true });
    expect(text(box)).toContain('High');
    expect(text(box)).toContain('Source deleted');
    expect(all(box, (e) => e.attrs['data-testid'] === 's-chip-sourceDeleted')).toHaveLength(1);
    expect(byId(html, 's-icon-arrow_upward')).not.toBeNull();
    expect(css(box)['background-color']).toBe(c['statusHighContainer']);
  });
  it('STORY-106 AC6 a chip takes the pill shape', () => expect(num(css(byId(render(inCalm(<Chip testID="x">No phone</Chip>)), 'x'))['border-radius'])).toBe(999));
});
