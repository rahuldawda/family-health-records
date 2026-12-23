// STORY-102 AC1, AC4, AC7, AC19, AC20, AC22 (web): Colours and Mode inside "How the app looks". Choosing, saving and failing to save are in e2e/web/STORY-102-appearance.spec.ts.
import { describe, expect, it } from 'vitest';
import { LookChoiceScreen } from '../src/LookChoiceScreen.tsx';
import { SettingsScreen } from '../src/SettingsScreen.tsx';
import { all, byId, pageText, parse, text, walk, type El } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const noop = () => {};
const look = (variant: 'setup' | 'settings', selected: 'calm' | 'standard' = 'standard') => render(<LookChoiceScreen variant={variant} selected={selected} onSelect={noop} onSubmit={noop} onBack={noop} />);
const legends = (html: string) => all(html, (e) => e.tag === 'fieldset').map((f) => text(all(f, (e) => e.tag === 'legend')[0] ?? null));
const radios = (html: string): El[] => all(html, (e) => e.tag === 'input' && e.attrs['type'] === 'radio');

describe('STORY-102 the look screen and the Settings row', () => {
  it('STORY-102 AC4 AC19 Calm or Standard, then Colours, then Mode, then the note, Save last', () => {
    const html = look('settings');
    expect(legends(html)).toEqual(['Size and layout', 'Colours', 'Mode']);
    expect(radios(html).map((r) => `${r.attrs['name']}=${r.attrs['value']}`)).toEqual(['look=calm', 'look=standard', 'palette=cool', 'palette=warm', 'mode=system', 'mode=light', 'mode=dark']);
    const order: string[] = [];
    walk(parse(html), (e) => { if (e.attrs['name'] === 'mode') order.push('mode'); if (e.attrs['data-testid'] === 'appearance-note') order.push('note'); if (e.attrs['data-testid'] === 'look-submit') order.push('save'); });
    expect(order).toEqual(['mode', 'mode', 'mode', 'note', 'save']);
    expect(text(byId(html, 'appearance-note'))).toBe('Saved in this browser only. Signing out keeps it.');
  });
  it('STORY-102 AC1 defaults are Cool and Same as device; the chosen rows say "Selected", hidden from screen readers', () => {
    const html = look('settings');
    expect(radios(html).filter((r) => 'checked' in r.attrs).map((r) => r.attrs['value'])).toEqual(['standard', 'cool', 'system']);
    const marks = all(html, (e) => /^appearance-selected-/.test(e.attrs['data-testid'] ?? ''));
    expect(marks.map((e) => [e.attrs['data-testid'], text(e), e.attrs['aria-hidden']])).toEqual([['appearance-selected-cool', 'Selected', 'true'], ['appearance-selected-system', 'Selected', 'true']]);
  });
  it('STORY-102 AC7 each colour row has a wordless preview of its own palette, hidden from screen readers', () => {
    const previews = all(look('settings'), (e) => 'data-preview' in e.attrs);
    expect(previews.map((e) => [e.tag, e.attrs['data-preview'], e.attrs['aria-hidden'], e.attrs['focusable'], text(e)])).toEqual([['svg', 'cool', 'true', 'false', ''], ['svg', 'warm', 'true', 'false', '']]);
  });
  it('STORY-102 AC4 the setup step has no Colours or Mode, the Settings form has', () => {
    expect(radios(look('setup')).map((r) => r.attrs['name'])).toEqual(['look', 'look']);
    expect(radios(look('settings')).length).toBeGreaterThan(2);
  });
  it('STORY-102 AC20 Calm gets the same two groups', () => expect(legends(look('settings', 'calm'))).toEqual(['Size and layout', 'Colours', 'Mode']));
  it.each(['standard', 'calm'] as const)('STORY-102 AC1 AC3 %s: the Settings row keeps its name and second line, and gains "Cool, same as device"', (uiMode) => {
    const html = render(<SettingsScreen uiMode={uiMode} />);
    expect(text(byId(html, 'settings-look-current'))).toBe(uiMode === 'calm' ? 'Calm' : 'Standard');
    expect(text(byId(html, 'settings-look-appearance'))).toBe('Cool, same as device');
    expect(text(byId(html, 'settings-look'))).toContain('How the app looks');
    expect(pageText(html)).not.toMatch(/appearance/i);
  });
});
