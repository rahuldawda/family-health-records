// STORY-104 AC5, AC6 (web): button, field and dialog shape. Heights do not change. Disabled controls keep opacity 1 (tokens.md 2.2).
import { describe, expect, it } from 'vitest';
import { appRules, declsOf, px } from './helpers/css-rules.ts';

describe('STORY-104 controls', () => {
  it.each(['.btn', '.field', '.ec-input', '.ec-select', '.ec-button'])('STORY-104 AC5 %s uses radius.lg, not the pill', (selector) => {
    expect(px(declsOf(selector)['border-radius'])).toBe('16px');
  });
  it('STORY-104 AC5 radius.lg is the token, not a number', () => expect(declsOf('.btn')['border-radius']).toBe('var(--radius-lg)'));
  it('STORY-104 AC5 an outlined button has a 1.5 px outline border and primary words', () => {
    const d = { ...declsOf('.btn'), ...declsOf('.btn-outlined') };
    expect(declsOf('.btn-outlined')['border-color']).toBe('var(--color-outline)');
    expect(declsOf('.btn-outlined')['border-width'] ?? d['border']?.split(' ')[0]).toBe('1.5px');
    expect(d['color']).toBe('var(--color-primary)');
  });
  it('STORY-104 AC5 VR-2 "No, change it" keeps its 2 px primary border', () => {
    const d = declsOf('.review-no');
    expect(d['border-color']).toBe('var(--color-primary)');
    expect(d['border-width']).toBe('2px');
  });
  it('STORY-104 AC5 fields stay 56 px high', () => expect(px(declsOf('.field')['min-height'])).toBe('56px'));
  it('STORY-104 disabled buttons keep opacity 1', () => {
    const faded = appRules().filter((r) => r.selectors.some((s) => /\[(aria-)?disabled/.test(s)) && r.decls['opacity'] !== undefined && r.decls['opacity'] !== '1');
    expect(faded.map((r) => r.selectors.join(', '))).toEqual([]);
  });
  it.each(['.banner', '.dialog-card', '.dialog-native', '.snackbar'])('STORY-104 AC6 %s uses radius.md', (selector) => {
    expect(declsOf(selector)['border-radius']).toBe('var(--radius-md)');
  });
  it('STORY-104 AC6 the full-width sheet rounds its top corners only, with radius.xl', () => {
    const sheet = appRules().filter((r) => r.selectors.includes('.whose-sheet') && r.media === '');
    expect(Object.assign({}, ...sheet.map((r) => r.decls))['border-radius']).toBe('var(--radius-xl) var(--radius-xl) 0 0');
  });
});
