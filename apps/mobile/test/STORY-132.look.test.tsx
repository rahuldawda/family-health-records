// STORY-132 (Android): the new look as screens draw it (docs/design/look/components.md). Synthetic people and values only.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard, homeGroups, type EmergencyCardInput } from '@fhr/core';
import { fontFamily, paletteNames, palettes } from '@fhr/ui';
import { all, byId, pageText, text, type El } from './helpers/html.ts';
import { fine, high, lowv, noRange, summaryOf } from './helpers/summary-fixtures.ts';

const win = vi.hoisted(() => ({ width: 412, height: 915, scale: 1, fontScale: 1 }));
vi.mock('react-native', async () => Object.assign((await import('./helpers/rn-stub-s4.tsx')).makeReactNativeStub(), { useWindowDimensions: () => win }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { EmergencyCard, CardLists } = await import('../src/emergency/EmergencyCard.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { Text, fontFor, textFamily } = await import('../src/text.tsx');
const { Button, ScaleProvider, TabBar, Title } = await import('../src/kit.tsx');
const { WithTabs } = await import('../src/WithTabs.tsx');
const { PersonSheet } = await import('../src/person/PersonSheet.tsx');
const { SettingsScreen } = await import('../src/SettingsScreen.tsx');
const { SignInScreen } = await import('../src/SignInScreen.tsx');
const { InviteScreen } = await import('../src/InviteScreens.tsx');
const { LockScreen } = await import('../src/LockScreen.tsx');
const { ReportValues } = await import('../src/reports/ReportValues.tsx');
const { FONT_FILES } = await import('../plugins/with-fonts.ts');

const i18n = createI18n({ locale: 'en-IN' }).instance;
const render = (el: React.ReactElement, calm = false) => renderToString(<I18nextProvider i18n={i18n}><LookSizes calm={calm}>{el}</LookSizes></I18nextProvider>);
const css = (e: El | null): Record<string, string> => Object.fromEntries((e?.attrs['style'] ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
const noop = () => {};
beforeEach(() => { Object.assign(win, { width: 412, height: 915, fontScale: 1 }); });

const rows = [
  lowv('HGB', '11.6', '2026-12-12', 'g/dL'), high('LDL_C', '142', '2026-12-12', 'mg/dL', { verification_status: 'auto_accepted' }), high('TSH', '9.6', '2026-06-14', 'uIU/mL'),
  fine('PLT', '245000', '2026-12-12', '/uL'), fine('MCV', '86', '2026-06-14', 'fL'), noRange('K', '4.4', '2026-12-12', 'mmol/L'),
];
const summary = summaryOf(rows);
const home = (o: { calm?: boolean } = {}) => render(<SummaryRegion view={{ kind: 'content', summary }} onOpenCard={noop} />, o.calm);
const rowsOf = (html: string, group: string) => all(byId(html, group)!, (e) => (e.attrs['data-testid'] ?? '').startsWith('summary-card-')).map((e) => e.attrs['data-testid']!.slice('summary-card-'.length));

describe('STORY-132 AC6 the results of Home (Android)', () => {
  it('STORY-132 AC6 every result stands in exactly one of the three groups, in core\'s order', () => {
    const html = home();
    const g = homeGroups(summary);
    expect(rowsOf(html, 'summary-out')).toEqual(g.out.map((r) => r.card.code));
    expect(rowsOf(html, 'summary-in-range')).toEqual(g.inRange.map((r) => r.card.code));
    expect(rowsOf(html, 'summary-other')).toEqual(g.other.map((r) => r.card.code));
    expect([...rowsOf(html, 'summary-out'), ...rowsOf(html, 'summary-in-range'), ...rowsOf(html, 'summary-other')].sort()).toEqual(rows.map((r) => r.marker_code).sort());
    expect(all(html, (e) => e.attrs['role'] === 'heading').map(text)).toEqual(['Out of range', 'In range', 'No range or not sure']);
  });
  it('STORY-132 AC6 High and Low have a word and a shape; an unverified one has a hollow shape and the word; an older one its date', () => {
    const html = home();
    expect(text(byId(html, 'summary-status-HGB'))).toBe('Low');
    expect(byId(html, 'summary-mark-HGB')).not.toBeNull();
    const fill = (code: string) => all(byId(html, `summary-mark-${code}`)!, (e) => e.tag === 'path')[0]!.attrs['fill'];
    expect(fill('LDL_C')).toBe('none');
    expect(fill('HGB')).toBe(palettes.green.light.low);
    expect(text(byId(html, 'summary-card-LDL_C'))).toContain('Unverified');
    expect(text(byId(html, 'summary-card-HGB'))).not.toContain('Unverified');
    expect(text(byId(html, 'summary-card-TSH'))).toContain('Older, 14 Jun 2026');
    expect(text(byId(html, 'summary-card-HGB'))).not.toMatch(/2026/);
  });
  it('STORY-132 AC6 a result without a status says why, and is never under In range', () => {
    expect(text(byId(home(), 'summary-card-K'))).toContain('No range on report');
  });
  it('STORY-132 AC6 TalkBack hears the full name, value, status and date of a row as one', () => {
    const card = byId(home(), 'summary-card-LDL_C')!;
    expect(card.attrs['role']).toBe('button');
    for (const word of ['LDL cholesterol', '142', 'High', 'nverified', '12 Dec 2026']) expect(card.attrs['aria-label']).toContain(word);
  });
  it('STORY-132 AC6 numbers are grouped as in India, and the "?" is a named button of 48', () => {
    const html = home();
    expect(text(byId(html, 'summary-value-PLT'))).toBe('2,45,000');
    const help = byId(html, 'summary-bars-help')!;
    expect([help.attrs['role'], help.attrs['aria-label'], css(help)['width'], css(help)['height']]).toEqual(['button', 'About the bars', '48px', '48px']);
  });
  it('STORY-132 AC6 with nothing High or Low the heading stays and claims no more than before', () => {
    const html = render(<SummaryRegion view={{ kind: 'content', summary: summaryOf([fine('MCV', '86', '2026-06-14', 'fL')]) }} onOpenCard={noop} />);
    expect(byId(html, 'summary-out-none')).not.toBeNull();
    expect(byId(html, 'summary-bars-help')).toBeNull();
  });
  it('STORY-132 AC6 a High that cannot be shown: the notice, and no "No High or Low"', () => {
    const html = render(<SummaryRegion view={{ kind: 'content', summary: summaryOf([{ ...high('LDL_C', '190', '2026-01-01'), taken_on: null }, fine('MCV', '86', '2026-06-14', 'fL')]) }} onOpenCard={noop} />);
    expect(byId(html, 'summary-not-shown-flagged')).not.toBeNull();
    expect(byId(html, 'summary-out-none')).toBeNull();
    expect(byId(html, 'summary-card-MCV')).not.toBeNull();
  });
  it('STORY-132 AC3 at 200% text the parts of a row stand under each other', () => {
    win.fontScale = 2;
    const value = byId(home(), 'summary-value-HGB')!;
    expect(css(value)['width']).toBeUndefined();
    expect(all(home(), (e) => e.attrs['data-number-of-lines'] !== undefined)).toEqual([]);
  });
  it('STORY-132 AC8 a person in Calm still has the cards', () => {
    const html = home({ calm: true });
    expect(byId(html, 'summary-date-HGB')).not.toBeNull();
    expect(byId(html, 'summary-in-range')).toBeNull();
  });
});

const card = (o: Partial<EmergencyCardInput> = {}): EmergencyCardInput => ({ ...emptyCard(), bloodGroup: 'B+', allergies: ['Penicillin'], conditions: ['Asthma'], medicines: ['Metformin 500 mg'], contact: { ...emptyCard().contact, name: 'Ravi Synthetic', relationship: 'son', phone: '+91 00000 12345' }, ...o });
const draw = (c: EmergencyCardInput, o: { calm?: boolean; name?: string } = {}) => render(<><EmergencyCard name={o.name ?? 'Asha Synthetic'} about="Age 70" card={c} calm={o.calm === true} /><CardLists card={c} calm={o.calm === true} /></>, o.calm);

describe('STORY-132 AC7 the emergency card (Android)', () => {
  it.each([['B+', 'Blood group: B positive', 'B positive'], ['AB-', 'Blood group: AB negative', 'AB negative'], ['', 'Blood group: Not recorded', 'Not recorded'], ['Unknown', 'Blood group: Unknown', 'Unknown']])('STORY-132 AC7 blood group "%s" is said and written in words', (group, said, words) => {
    const el = byId(draw(card({ bloodGroup: group as never })), 'ec-blood-group')!;
    expect(el.attrs['aria-label']).toBe(said);
    expect(text(el)).toContain(words);
    expect(text(el)).toContain('Blood group');
  });
  it.each([1, 2, 3, 8, 30])('STORY-132 AC7 %i allergies: every one is there, none is cut and nothing scrolls inside', (n) => {
    const names = Array.from({ length: n }, (_, i) => `Synthetic allergy ${i + 1}`);
    const html = draw(card({ allergies: names }));
    const shown = text(byId(html, 'ec-allergies'));
    for (const x of names) expect(shown).toContain(x);
    expect(pageText(html)).not.toMatch(/\+ ?\d+ more|…/);
    expect(all(html, (e) => e.attrs['data-number-of-lines'] !== undefined)).toEqual([]);
    expect(css(byId(html, 'ec-face'))['height']).toBeUndefined();
    if (n > 2) expect(pageText(html)).toContain(`Allergies, ${n}`);
  });
  it('STORY-132 AC7 an empty part says "Not recorded"', () => {
    const html = draw(card({ allergies: [], conditions: [], medicines: [], contact: emptyCard().contact }));
    for (const id of ['ec-allergies', 'ec-conditions', 'ec-medicines', 'ec-contact-name']) expect(text(byId(html, id)), id).toBe('Not recorded');
  });
  it('STORY-132 AC7 the order is name, blood group, allergies, contact, conditions, medicines', () => {
    const html = draw(card());
    const at = ['ec-title', 'ec-blood-group', 'ec-allergies', 'ec-contact-name', 'ec-contact-phone', 'ec-conditions', 'ec-medicines'].map((id) => html.indexOf(`data-testid="${id}"`));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('STORY-132 AC7 a number to dial is in the text font', () => expect(css(byId(draw(card()), 'ec-contact-phone'))['font-family']).toBe(fontFamily.android.text));
});

describe('STORY-132 AC9 the fonts (Android)', () => {
  it('STORY-132 AC9 each family has its file, and the plugin puts exactly those into the app', () => {
    expect(FONT_FILES.sort()).toEqual(Object.values(fontFamily.android).map((f) => `${f}.ttf`).sort());
    for (const f of FONT_FILES) expect(existsSync(join(import.meta.dirname, '../assets/fonts', f)), f).toBe(true);
  });
  it('STORY-132 AC9 24 and larger is the display font, smaller the text font; no style asks for a bold the fonts do not have', () => {
    expect(fontFor({ fontSize: 24 }, false)).toEqual({ fontFamily: fontFamily.android.display, fontWeight: '400' });
    expect(fontFor({ fontSize: 15 }, false)).toEqual({ fontFamily: fontFamily.android.text, fontWeight: '400' });
    for (const w of ['500', '700', 'bold'] as const) expect(fontFor({ fontSize: 15, fontWeight: w }, false)).toEqual({ fontFamily: fontFamily.android.textMedium, fontWeight: '400' });
    expect(fontFor({ fontSize: 24, ...textFamily }, false)).toEqual({ fontFamily: fontFamily.android.text, fontWeight: '400' });
    expect(fontFor({ color: 'x' } as never, true), 'a word in a sentence has the font of the sentence').toBeNull();
  });
  it('STORY-132 AC8 a person in Calm keeps the phone\'s font', () => {
    const el = <Text testID="t" style={{ fontSize: 30, fontWeight: '700' }}>x</Text>;
    expect(css(byId(render(el, true), 't'))).toMatchObject({ 'font-size': '30px', 'font-weight': '700' });
    expect(css(byId(render(el, true), 't'))['font-family']).toBeUndefined();
    expect(css(byId(render(el), 't'))['font-family']).toBe(fontFamily.android.display);
  });
});

describe('STORY-132 AC10 the ways (Android)', () => {
  const entry = { canAdd: true, onOpen: noop, focusKey: 0 } as never;
  const tabs = (add?: unknown) => all(render(<WithTabs current="home" go={noop} add={add as never}>{null}</WithTabs>), (e) => /^(tab-|add-report$)/.test(e.attrs['data-testid'] ?? '') && e.attrs['role'] !== undefined);
  it('STORY-132 AC10 Home, Reports, Add, Trends, Family; Add is a button and says what it adds', () => {
    expect(tabs(entry).map((e) => [e.attrs['data-testid'], e.attrs['role'], e.attrs['aria-label']])).toEqual([['tab-home', 'tab', 'Home'], ['tab-reports', 'tab', 'Reports'], ['add-report', 'button', 'Add a report'], ['tab-trends', 'tab', 'Trends'], ['tab-family', 'tab', 'Family']]);
  });
  it('STORY-132 AC10 someone who may not add has no Add; before the family has loaded it is there and off', () => {
    expect(tabs({ canAdd: false, onOpen: noop, focusKey: 0 }).map((e) => e.attrs['data-testid'])).not.toContain('add-report');
    expect(tabs({ canAdd: false, unavailable: true, onOpen: noop, focusKey: 0 }).find((e) => e.attrs['data-testid'] === 'add-report')!.attrs['aria-disabled']).toBe('true');
  });
  it.each([320, 360, 412])('STORY-132 AC10 at %i wide and 200%% text the bar is one row of targets of at least 48', (width) => {
    Object.assign(win, { width, fontScale: 2 });
    const html = render(<TabBar current="home" tabs={[{ id: 'home', label: 'Home', testID: 'a', onPress: noop }, { id: 'family', label: 'Family', testID: 'b', onPress: noop }]} />);
    expect(html).not.toMatch(/flex-wrap:\s*wrap/);
    expect(parseFloat(css(byId(html, 'a'))['min-height']!)).toBeGreaterThanOrEqual(48);
  });
  it('STORY-132 AC10 Settings and Activity stand under the people, on Home only', () => {
    const people = [{ id: 'p', name: 'Asha Synthetic', age: 70, isYou: true }] as never;
    const sheet = (menu?: { onSettings: () => void; onActivity: () => void }) => render(<PersonSheet people={people} selectedId="p" onPick={noop} onClose={noop} menu={menu} />);
    expect(byId(sheet({ onSettings: noop, onActivity: noop }), 'more-settings')).not.toBeNull();
    expect(byId(sheet({ onSettings: noop, onActivity: noop }), 'more-activity')).not.toBeNull();
    expect(byId(sheet(), 'more-settings')).toBeNull();
  });
});

describe('STORY-132 AC4 AC5 Settings and the parts (Android)', () => {
  const settings = () => render(<SettingsScreen onBack={noop} onOpenPrivacy={noop} onOpenAbout={noop} onOpenLook={noop} onSignOut={noop} enabled={false} explain={null} onToggle={noop} onOpenSystemSettings={noop} />);
  it('STORY-132 AC4 each colour is a radio with its own small card; green is chosen at first', () => {
    const html = settings();
    for (const p of paletteNames) { const r = byId(html, `appearance-palette-${p}`)!; expect([r.attrs['role'], r.attrs['aria-checked']], p).toEqual(['radio', String(p === 'green')]); expect(JSON.stringify(byId(html, `appearance-preview-${p}`)), p).toContain(palettes[p].light.card); }
  });
  it('STORY-132 STORY-105 AC1 the rows stay in their order, with "Leave the family" and, last, "Sign out"; while the role is read neither of them stands there', () => {
    const P = { onBack: noop, onOpenPrivacy: noop, onOpenAbout: noop, onOpenLook: noop, onSignOut: noop, onLeave: noop, enabled: false, explain: null, onToggle: noop, onOpenSystemSettings: noop };
    const ids = (html: string) => all(html, (e) => /^(settings-(look|privacy|leave|about|role-loading)|signout-button)$/.test(e.attrs['data-testid'] ?? '')).map((e) => e.attrs['data-testid']);
    expect(ids(render(<SettingsScreen {...P} />))).toEqual(['settings-look', 'settings-privacy', 'settings-leave', 'settings-about', 'signout-button']);
    expect(ids(render(<SettingsScreen {...P} roleLoading />))).toEqual(['settings-look', 'settings-privacy', 'settings-role-loading', 'settings-about']);
  });
  it('STORY-132 STORY-073 AC3 no `flex` is chosen by the text size: React Native keeps the size it worked out from it when the text size changes', () => {
    const src = join(import.meta.dirname, '../src');
    const bad = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).flatMap((f) => readFileSync(join(src, f), 'utf8').split('\n').filter((l) => /\bflex(Basis)?: [^,}]*(stacked|two\b|fontScale)[^,}]*\?|stacked \? null : \{[^}]*\bflex: |!stacked \? \{ flex: /.test(l)).map((l) => `${f}: ${l.trim()}`));
    expect(bad).toEqual([]);
  });
  it('STORY-132 AC4 the headings are Colour and Light or dark, and the row to Calm is there', () => {
    const html = settings();
    expect(all(html, (e) => e.attrs['role'] === 'radiogroup').map((e) => e.attrs['aria-label'])).toEqual(['Colour', 'Light or dark']);
    expect(byId(html, 'settings-look')!.attrs['aria-label']).toBe('Size and layout: Standard');
    expect(byId(html, 'signout-button')).not.toBeNull();
  });
  it('STORY-132 AC5 one filled button in the theme\'s colour; danger is never filled; off is grey and not pale on the page', () => {
    const c = palettes.green.light;
    const b = (el: React.ReactElement) => css(byId(render(el), 'b'));
    expect(b(<Button kind="primary" label="Save" testID="b" onPress={noop} />)['background-color']).toBe(c.accent);
    expect(b(<Button kind="outlined" label="Back" testID="b" onPress={noop} />)).toMatchObject({ 'background-color': 'transparent', 'border-width': '1px', 'border-color': c.track });
    expect(b(<Button kind="outlined" disabled label="Back" testID="b" onPress={noop} />)['background-color']).toBe(c.hover);
    expect(b(<Button kind="primary" danger label="Delete" testID="b" onPress={noop} />)['background-color']).not.toBe(c.error);
    expect(b(<Button kind="primary" disabled label="Save" testID="b" onPress={noop} />)['background-color']).toBe(c.hover);
  });
  it('STORY-132 AC3 the large title is 36, and 28 on a narrow phone', () => {
    const at = (width: number) => { win.width = width; return css(byId(render(<Title root testID="t">Trends</Title>), 't'))['font-size']; };
    expect([at(412), at(360)]).toEqual(['36px', '28px']);
  });
});

describe('STORY-132 every result with a range keeps its bar (Android)', () => {
  const many = summaryOf([high('PLT', '490000', '2026-12-12', '/uL', { ref_low: 150000, ref_high: 410000, ref_range_text: '150000 - 410000' }), lowv('HGB', '9', '2026-12-12', 'g/dL')]);
  it.each([320, 360, 390, 400, 412])('STORY-132 AC6 at %i wide the bar of a long number stands beside it or, with no room, under it, and is never left out', (width) => {
    win.width = width;
    const html = render(<SummaryRegion view={{ kind: 'content', summary: many }} onOpenCard={noop} />);
    for (const code of ['PLT', 'HGB']) expect(byId(html, `summary-rangeline-${code}`), code).not.toBeNull();
  });
  it('STORY-132 AC6 one report: the groups and rows of the paper, High and Low not moved up, a bar for each value with a range and a way in for each', () => {
    const v = (id: string, code: string, value: string, low: number, high: number, state: string, y: number) => ({ id, code, name: code, value, unit: 'mg/dL', range: { kind: 'between', low, high, unit: 'mg/dL' }, limits: { low, high, refText: `${low} - ${high}` }, state, unverified: false, waiting: false, pageNo: 1, box: { x: 0, y, w: 1, h: 0.01 } });
    const values = [v('glu', 'GLU_FASTING', '140', 70, 100, 'high', 0.5), v('hgb', 'HGB', '13', 12, 15, 'in_range', 0.1), v('plt', 'PLT', '245000', 150000, 410000, 'in_range', 0.2)];
    for (const width of [320, 360, 412]) {
      win.width = width;
      const html = render(<ReportValues status="ready" values={values as never} date="12 Dec 2026" inTrash={false} onSee={noop} onRetry={noop} />);
      expect(all(html, (e) => /^report-value-(glu|hgb|plt)$/.test(e.attrs['data-testid'] ?? '')).map((e) => [e.attrs['data-testid'], e.tag])).toEqual([['report-value-hgb', 'button'], ['report-value-plt', 'button'], ['report-value-glu', 'button']]);
      for (const id of ['hgb', 'plt', 'glu']) expect(byId(html, `report-value-rangeline-${id}`), `${id} ${width}`).not.toBeNull();
    }
  });
});

describe('STORY-132 AC7 the large letters of the card (Android)', () => {
  it.each([false, true])('STORY-132 AC7 the blood group is 92 high at normal text (Calm: %s), does not shrink, and stands in words under it', (calm) => {
    const html = render(<EmergencyCard name="Asha Synthetic" about="Age 40" card={{ ...emptyCard(), bloodGroup: 'O+' }} calm={calm} />, calm);
    const letter = all(html, (e) => text(e) === 'O' && css(e)['font-size'] === '92px');
    expect(letter.length).toBeGreaterThan(0);
    expect(text(byId(html, 'ec-blood-group'))).toContain('O positive');
  });
  const sizes = (html: string): number[] => all(byId(html, 'ec-blood-group')!, (e) => css(e)['font-size'] !== undefined).map((e) => Number.parseFloat(css(e)['font-size']!));
  const at = (fontScale: number, calm: boolean, bloodGroup: string, allergies: string[] = []) => { win.fontScale = fontScale; return render(<EmergencyCard name="Asha Synthetic" about="Age 40" card={{ ...emptyCard(), bloodGroup: bloodGroup as never, allergies }} calm={calm} />, calm); };
  it.each([[false, 'O+', 92], [true, 'O+', 92], [false, 'AB-', 72], [true, 'AB-', 72]] as const)('STORY-132 STORY-051 AC4 large text never makes the letters smaller (Calm: %s, %s: %d at normal text), and at twice the size they have grown with the least size', (calm, group, normal) => {
    expect(Math.max(...sizes(at(1, calm, group)))).toBe(normal);
    for (const fontScale of [1.3, 1.5, 1.8, 2, 2.5]) expect(Math.max(...sizes(at(fontScale, calm, group))), `${fontScale}`).toBeGreaterThanOrEqual(Math.max(normal, Math.round((calm ? 44 : 36) * (fontScale >= 1.5 ? fontScale : 1))));
  });
  it('STORY-132 STORY-051 AC4 a long card at normal text says the blood group in words of at least 36, and 44 in Calm, which follow the text size', () => {
    for (const [calm, least] of [[false, 36], [true, 44]] as const) {
      const el = all(byId(at(1, calm, 'AB-', ['Penicillin', 'Sulfa drugs', 'Aspirin']), 'ec-blood-group')!, (e) => text(e) === 'AB negative' && css(e)['font-size'] !== undefined);
      expect(el.map((e) => Number.parseFloat(css(e)['font-size']!))).toEqual([least]);
    }
  });
});

describe('STORY-132 the app icon (Android)', () => {
  it('STORY-132 AC8 the ring of the card on the card\'s green, and a one-colour ring for a tinted icon; 1024 wide', async () => {
    const config = (await import('../app.config.ts')).default;
    expect(config.android?.adaptiveIcon).toMatchObject({ backgroundColor: palettes.green.light.card });
    for (const f of [config.icon, config.android?.adaptiveIcon?.foregroundImage, config.android?.adaptiveIcon?.monochromeImage]) {
      const png = readFileSync(join(import.meta.dirname, '..', String(f)));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], String(f)).toEqual([1024, 1024]);
    }
  });
});

describe('STORY-132 AC7 the pages before the app opens (Android)', () => {
  const signin = () => render(<SignInScreen onContinueWithGoogle={noop} onUseInvite={noop} onOpenPrivacy={noop} />);
  it('STORY-132 AC7 sign-in: the line, what we ask for directly above the Google button', () => {
    const html = signin();
    expect(pageText(html)).toContain("Your family's medical reports in one place.");
    expect(pageText(html)).toMatch(/We ask only for your name, email and profile picture link\.\s*Continue with Google/);
    expect(byId(html, 'signin-privacy-link')!.attrs['aria-label']).toBe('Privacy. Read how your data is used');
  });
  it('STORY-132 AC7 the Google button has the fixed values of Google\'s dark button, and its sign keeps four colours and its size at any text size', () => {
    for (const fontScale of [1, 2]) {
      win.fontScale = fontScale;
      const html = signin();
      const b = byId(html, 'signin-google')!;
      expect([css(b)['background-color'], css(b)['border-color'], css(b)['border-width']]).toEqual(['#131314', '#8E918F', '1px']);
      const words = all(b, (e) => text(e) === 'Continue with Google' && css(e)['font-size'] !== undefined).map(css);
      expect(words.at(-1)).toMatchObject({ color: '#E3E3E3', 'font-size': '14px', 'line-height': '20', 'font-family': 'FHRText-Medium' });
      const sign = all(b, (e) => e.tag === 'svg')[0]!;
      expect([sign.attrs['width'], sign.attrs['height']]).toEqual(['18', '18']);
      expect(all(sign, (e) => e.tag === 'path').map((e) => e.attrs['fill'])).toEqual(['#EA4335', '#4285F4', '#FBBC05', '#34A853']);
    }
  });
  it('STORY-132 AC7 the blank card says nothing about anyone, and goes when large text on a short phone needs the room', () => {
    const card = (html: string) => JSON.stringify(html).includes(palettes.green.light.cardSide);
    expect(card(signin())).toBe(true);
    Object.assign(win, { width: 320, height: 640, fontScale: 2 });
    expect(card(signin())).toBe(false);
    expect(pageText(render(<LockScreen onUnlock={noop} />))).toBe('Locked Use your fingerprint, face or phone PIN. Unlock');
  });
  it('STORY-132 AC7 the invite names the family once, with "Join" and "Not now"; Calm keeps its own lock page', () => {
    const html = render(<InviteScreen preview={{ familyName: 'Rao', inviterFirstName: 'Asha', memberCount: 4 }} onJoin={noop} onNotNow={noop} onRetry={noop} />);
    expect(pageText(html).split('Rao')).toHaveLength(2);
    for (const id of ['invite-join', 'invite-not-now', 'invite-preview', 'invite-adult-only']) expect(byId(html, id), id).not.toBeNull();
    const calm = renderToString(<I18nextProvider i18n={i18n}><LookSizes calm><ScaleProvider scale="calm"><LockScreen onUnlock={noop} /></ScaleProvider></LookSizes></I18nextProvider>);
    expect(calm).not.toContain(palettes.green.light.cardSide);
  });
});
