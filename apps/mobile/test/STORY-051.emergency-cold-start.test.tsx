// STORY-051 AC3 (mobile, S5-B3): "Whose card?" on an offline cold start: the saved cards by name and ONE generic, unnamed row for every other card (team-lead decision, 21 Dec 2026; the plan is in
// packages/core/test/STORY-051.emergency-cold-start.test.ts). WhoseCard({ rows, look, onOpen, onBack, othersOnline? }): with othersOnline true it draws one extra element after the rows, testID ec-others-offline,
// two lines of text: the catalogue key emergency.otherCards ("Other cards") and emergency.availableOnline ("Available when online", the story's phrase). It is not a person and not a control: no button role, no
// pressable, not counted as a target, faded like the offline rows (opacity 0.7); it reads to TalkBack as one element, "<otherCards>, <availableOnline>". Without othersOnline nothing is drawn.
// Copy comes from packages/i18n/locales/en/emergency.json (the wording of otherCards is design's). Contract: docs/testing/s5/S5-B3.md.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { by, elements, pageText } = await import('./helpers/recording-rn.tsx');
const { WhoseCard } = await import('../src/emergency/WhoseCard.tsx');

const cat = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/emergency.json'), 'utf8')) as { emergency: Record<string, string> }).emergency;
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const rows = [{ profileId: 'p-asha', name: 'Asha Synthetic', age: 72, isYou: true, available: true }, { profileId: 'p-meena', name: 'Meena Synthetic', age: 38, isYou: false, available: true }];
const draw = (o: Record<string, unknown> = {}) => render(<WhoseCard rows={rows as never} look="standard" onOpen={noop} onBack={noop} {...o} />);

describe('STORY-051 AC3 the generic row on an offline cold start', () => {
  it('STORY-051 AC3 the key emergency.otherCards exists (wording: design), and the story phrase is the existing key', () => {
    expect(typeof cat.otherCards).toBe('string'); expect(cat.otherCards!.trim().length).toBeGreaterThan(2); expect(cat.availableOnline).toBe('Available when online');
  });
  it('STORY-051 AC3 with othersOnline: one element ec-others-offline after the person rows, saying the other cards are "Available when online"', () => {
    const html = draw({ othersOnline: true }); const o = by(html, 'ec-others-offline')!;
    expect(o).toBeDefined(); expect(elements(html).filter((e) => e.id === 'ec-others-offline')).toHaveLength(1);
    expect(o.at).toBeGreaterThan(by(html, 'ec-person-p-meena')!.at); expect(pageText(o.text)).toContain(cat.otherCards); expect(o.text).toContain('Available when online');
    expect(String(o.props.accessibilityLabel ?? o.text)).toBe(`${cat.otherCards}, ${cat.availableOnline}`);
  });
  it('STORY-051 AC3 it is not a control and not a person: no button role, not disabled-pressable, no person id, pale like an unavailable row', () => {
    const html = draw({ othersOnline: true }); const o = by(html, 'ec-others-offline')!;
    expect(o.kind).not.toBe('Pressable'); expect(o.props.accessibilityRole).not.toBe('button'); expect([Number(o.props.style.opacity ?? 1), o.props.style.borderWidth]).toEqual([1, undefined]); // no frame in Standard (STORY-132)
    expect(elements(html).filter((e) => /^ec-person-/.test(e.id ?? ''))).toHaveLength(2);
  });
  it('STORY-051 AC4 at 200% its text wraps: no numberOfLines, font scaling on', () => {
    const o = by(draw({ othersOnline: true }), 'ec-others-offline')!; expect(o.props.numberOfLines).toBeUndefined(); expect(o.props.allowFontScaling).not.toBe(false);
    for (const e of elements(draw({ othersOnline: true })).filter((x) => x.kind === 'Text')) { expect(e.props.numberOfLines).toBeUndefined(); expect(e.props.allowFontScaling).not.toBe(false); }
  });
  it('STORY-051 AC3 without othersOnline (online, warm offline, or false) nothing extra is drawn', () => {
    expect(by(draw(), 'ec-others-offline')).toBeUndefined(); expect(by(draw({ othersOnline: false }), 'ec-others-offline')).toBeUndefined();
  });
  it('STORY-051 R4.1 the generic row names nobody: no name, age or id of a person who is not in the rows', () => {
    const o = by(draw({ othersOnline: true }), 'ec-others-offline')!; expect(o.text).not.toMatch(/Ravi|Age|\d/);
  });
});
