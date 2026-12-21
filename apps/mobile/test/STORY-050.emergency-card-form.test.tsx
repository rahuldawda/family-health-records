// STORY-050 AC6, AC7, the edge cases and compliance (mobile, S5-B2): the emergency card, read-only and the edit form (EC-3). Component under test: apps/mobile/src/emergency/EditEmergencyCard.tsx, the same props, texts and
// test ids as the web one (apps/web/test/STORY-050.emergency-card-form.test.tsx), with testID for data-testid; the blood group is a row of nine radio buttons ec-bg-option-<value> (a fixed list, no typing), the tick is
// ec-told with accessibilityRole "checkbox". The components are drawn by a recording double of react-native: every prop the screen gets is read back (labels, roles, styles, keyboard). OD-023: the main controls are 56 dp
// (size.targetMain), every control at least 48 (size.target), never the Calm 64. Synthetic data only. Contract: docs/testing/s5/S5-B2.md.
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { BLOOD_GROUPS, emptyCard } from '@fhr/core';
import { size } from '@fhr/ui';

vi.mock('react-native', () => {
  const flatten = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flatten)) : s && typeof s === 'object' ? { ...(s as object) } : {});
  const TAG: Record<string, string> = { Text: 'p', TextInput: 'input', Pressable: 'button', TouchableOpacity: 'button', Switch: 'input', View: 'div', ScrollView: 'div', FlatList: 'div' };
  const rec = (name: string) => (props: Record<string, unknown> & { children?: ReactNode }) => {
    const { children, testID, ...others } = props;
    return createElement(TAG[name] ?? 'div', { 'data-testid': testID as string | undefined, 'data-kind': name, 'data-props': JSON.stringify({ ...others, style: flatten(others.style), onPress: undefined, onChangeText: undefined, onValueChange: undefined }) }, name === 'TextInput' || name === 'Switch' ? undefined : children);
  };
  return new Proxy({ StyleSheet: { create: <T,>(s: T) => s, flatten }, Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default }, useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 2 }), __esModule: true } as Record<string, unknown>, {
    get(t, k: string) { if (k in t) return t[k]; if (k === 'default') return t; if (typeof k !== 'string' || k === 'then') return undefined; return /^use[A-Z]/.test(k) ? () => undefined : rec(k); }, has: () => true,
  });
});
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const base = { card: null as never, canEdit: true, editing: false, online: true, status: 'idle' as const, onAdd: noop, onEdit: noop, onChange: noop, onSave: noop, onCancel: noop };
const draw = (o: Record<string, unknown> = {}) => render(<EditEmergencyCard {...base} {...o} />);
const filled = { bloodGroup: 'B+', allergies: ['Penicillin', 'Peanuts'], conditions: ['Type 2 diabetes'], medicines: ['Metformin 500 mg morning'], contact: { name: 'Asha Synthetic', relationship: 'Daughter', phone: '+91 98765 43210', told: true } };
type El = { id: string | null; kind: string; props: Record<string, unknown> & { style: Record<string, unknown> }; text: string };
/** every element the screen drew, in order, with the props it got and the text inside it */
function elements(html: string): El[] {
  const out: El[] = []; const re = /<(p|input|button|div)\b([^>]*?data-kind="([^"]+)"[^>]*)>/g; let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[2]!; const id = /data-testid="([^"]+)"/.exec(attrs)?.[1] ?? null; const raw = /data-props="([^"]*)"/.exec(attrs)?.[1] ?? '{}';
    const close = m[1] === 'input' ? m.index + m[0].length : html.indexOf(`</${m[1]}>`, m.index);
    out.push({ id, kind: m[3]!, props: JSON.parse(decode(raw)), text: m[1] === 'input' ? '' : decode(html.slice(m.index + m[0].length, close < 0 ? undefined : close).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() });
  }
  return out;
}
const by = (html: string, id: string) => elements(html).find((e) => e.id === id);
const FIELDS = ['ec-blood-group', 'ec-allergies', 'ec-conditions', 'ec-medicines', 'ec-contact-name', 'ec-contact-relationship', 'ec-contact-phone'];

describe('STORY-050 edge: no card yet', () => {
  it('STORY-050 edge: a viewer, or a member on someone else\'s card, sees "No emergency card yet" and no Add button', () => {
    const html = draw({ canEdit: false });
    expect(by(html, 'ec-empty')?.text).toBe('No emergency card yet');
    expect(elements(html).filter((e) => ['ec-add', 'ec-edit', 'ec-form', 'ec-save'].includes(e.id ?? ''))).toEqual([]);
  });
  it('STORY-050 edge: an editor sees the same words and an "Add" action', () => {
    const html = draw({ canEdit: true }); expect(by(html, 'ec-empty')?.text).toBe('No emergency card yet'); expect(by(html, 'ec-add')?.text).toBe('Add');
  });
});

describe('STORY-050 AC6 an empty card shows "Not recorded" in every empty field', () => {
  const html = draw({ card: emptyCard() });
  it.each(FIELDS)('STORY-050 AC6 %s says "Not recorded", and nothing else that could be read as a fact', (id) => {
    const e = by(html, id); expect(e?.text).toContain('Not recorded');
    expect(e!.text).not.toMatch(/\bNone\b|No allergies|No conditions|No medicines|Unknown|N\/A|--|\bnull\b|undefined/);
  });
  it('STORY-050 compliance 1: the contact is labelled "Emergency contact (not a user of this app)", once', () => {
    expect(by(html, 'ec-contact')?.text).toBe('Emergency contact (not a user of this app)'); expect(html.split('Emergency contact (not a user of this app)').length - 1).toBe(1);
  });
  it('STORY-050 AC6 "Unknown" is shown when the person chose it, and only then', () => {
    const h = draw({ card: { ...emptyCard(), bloodGroup: 'Unknown' } }); expect(by(h, 'ec-blood-group')?.text).toContain('Unknown'); expect(by(h, 'ec-blood-group')?.text).not.toContain('Not recorded');
  });
});

describe('STORY-050 a card with values, read-only', () => {
  it('STORY-050 AC1 every value is shown, each list item on its own line, and no "Not recorded"', () => {
    const html = draw({ card: filled });
    expect(by(html, 'ec-blood-group')?.text).toContain('B+');
    for (const v of ['Penicillin', 'Peanuts']) expect(elements(html).some((e) => e.kind === 'Text' && e.text === v), v).toBe(true);
    expect(by(html, 'ec-medicines')?.text).toContain('Metformin 500 mg morning'); expect(by(html, 'ec-contact-phone')?.text).toContain('+91 98765 43210'); expect(html).not.toContain('Not recorded');
  });
  it('STORY-050 edge: an editor has "Edit card"; a viewer has read-only and no edit control', () => {
    expect(by(draw({ card: filled, canEdit: true }), 'ec-edit')?.text).toBe('Edit card');
    expect(elements(draw({ card: filled, canEdit: false })).filter((e) => e.kind === 'TextInput' || ['ec-edit', 'ec-add', 'ec-form', 'ec-save'].includes(e.id ?? ''))).toEqual([]);
  });
});

describe('STORY-050 AC7 the form: labels for TalkBack, targets of 48 dp and more, a fixed list', () => {
  const html = draw({ card: filled, editing: true });
  it('STORY-050 AC7 every input, button, radio and the tick has an accessibilityLabel (or readable text for a button), and a role', () => {
    const inputs = elements(html).filter((e) => e.kind === 'TextInput'); expect(inputs.length).toBeGreaterThanOrEqual(6);
    for (const e of inputs) expect(String(e.props.accessibilityLabel ?? ''), e.id ?? 'input').not.toBe('');
    const pressables = elements(html).filter((e) => e.kind === 'Pressable'); expect(pressables.length).toBeGreaterThanOrEqual(15);
    for (const e of pressables) { expect(String(e.props.accessibilityLabel ?? e.text), e.id ?? 'button').not.toBe(''); expect(['button', 'radio', 'checkbox'], e.id ?? 'button').toContain(e.props.accessibilityRole); }
  });
  it('STORY-050 AC7 the labels are the design\'s words', () => {
    const labels = elements(html).map((e) => `${e.props.accessibilityLabel ?? ''} ${e.text}`).join(' | ');
    for (const l of ['Blood group', 'Allergies', 'Conditions', 'Medicines', 'Emergency contact name', 'Relationship', 'Phone number', 'I have told them', 'Add allergy', 'Add condition', 'Add medicine', 'Save']) expect(labels, l).toContain(l);
  });
  it('STORY-050 EC-3 the blood group is a fixed list: nine radio buttons, in order, the chosen one selected, nothing to type', () => {
    const opts = elements(html).filter((e) => (e.id ?? '').startsWith('ec-bg-option-'));
    expect(opts.map((e) => e.id!.slice('ec-bg-option-'.length))).toEqual([...BLOOD_GROUPS]);
    for (const e of opts) { expect(e.props.accessibilityRole).toBe('radio'); expect((e.props.accessibilityState as { selected?: boolean }).selected).toBe(e.id === 'ec-bg-option-B+'); }
    expect(elements(html).some((e) => e.id === 'ec-input-blood-group' && e.kind === 'TextInput')).toBe(false);
  });
  it('STORY-050 EC-3 the phone field has the phone keyboard and the lists add one item at a time, each item with a Remove button that names it', () => {
    expect(by(html, 'ec-input-contact-phone')?.props.keyboardType).toBe('phone-pad');
    for (const [kind, items] of [['allergy', ['Penicillin', 'Peanuts']], ['condition', ['Type 2 diabetes']], ['medicine', ['Metformin 500 mg morning']]] as const) {
      expect(by(html, `ec-input-${kind}`), kind).toBeDefined(); expect(by(html, `ec-add-${kind}`), kind).toBeDefined();
      items.forEach((item, n) => { const b = by(html, `ec-remove-${kind}-${n}`); expect(b, `${kind} ${n}`).toBeDefined(); expect(`${b!.props.accessibilityLabel ?? ''} ${b!.text}`, `${kind} ${n}`).toContain(item); });
    }
  });
  it('STORY-050 AC7 and OD-023: every control is at least 48 dp high, Save and the inputs are the Standard main size 56, never the Calm 64', () => {
    for (const e of elements(html).filter((x) => ['TextInput', 'Pressable'].includes(x.kind))) expect(Number(e.props.style.minHeight ?? e.props.style.height ?? 0), `${e.id ?? e.kind}`).toBeGreaterThanOrEqual(size.target);
    expect(by(html, 'ec-save')!.props.style.minHeight).toBe(size.targetMain);
    for (const id of ['ec-input-contact-name', 'ec-input-contact-relationship', 'ec-input-contact-phone']) expect(by(html, id)!.props.style.minHeight, id).toBe(size.targetMain);
    for (const e of elements(html)) expect([e.props.style.minHeight, e.props.style.height], e.id ?? e.kind).not.toContain(size.targetCalm);
  });
  it('STORY-050 AC7 the text scales with the system font and is never cut: no numberOfLines on any Text, allowFontScaling not off', () => {
    for (const e of elements(html).filter((x) => x.kind === 'Text')) { expect(e.props.numberOfLines, e.id ?? e.text).toBeUndefined(); expect(e.props.allowFontScaling, e.id ?? e.text).not.toBe(false); }
  });
});

describe('STORY-050 compliance 1: the contact tick', () => {
  it('STORY-050 the tick "I have told them" is a checkbox, unticked for a new contact, ticked when given; the question names the contact', () => {
    const open = draw({ card: filled, editing: true, draft: { ...filled, contact: { ...filled.contact, told: false } } });
    expect(by(open, 'ec-told')!.props.accessibilityRole).toBe('checkbox'); expect((by(open, 'ec-told')!.props.accessibilityState as { checked?: boolean }).checked ?? by(open, 'ec-told')!.props.value).toBeFalsy();
    const ticked = draw({ card: filled, editing: true }); expect((by(ticked, 'ec-told')!.props.accessibilityState as { checked?: boolean }).checked ?? by(ticked, 'ec-told')!.props.value).toBe(true);
    expect(open).toContain('Have you told Asha Synthetic?');
  });
  it('STORY-050 a missing tick is shown at the tick in words, no code', () => {
    const html = draw({ editing: true, card: emptyCard(), draft: { ...filled, contact: { ...filled.contact, told: false } }, errors: { contact: 'contact_told_required' } });
    expect(by(html, 'ec-error-contact')!.text.length).toBeGreaterThan(5); expect(by(html, 'ec-error-contact')!.text).not.toMatch(/contact_told_required|_/);
  });
  it('STORY-050 only name, relationship and phone: no input for an email or an address', () => {
    for (const e of elements(draw({ card: filled, editing: true })).filter((x) => x.kind === 'TextInput')) { expect(e.props.keyboardType).not.toBe('email-address'); expect(String(e.props.accessibilityLabel)).not.toMatch(/mail|address/i); }
  });
});

describe('STORY-050 edge: errors, offline and failure keep what was typed', () => {
  const draft = { ...filled, contact: { ...filled.contact, phone: '98765 4' } };
  it('STORY-050 EC-3 a phone that is not a number says "Enter a phone number" at the field and the input is marked invalid', () => {
    const html = draw({ editing: true, card: filled, draft, errors: { phone: 'phone_invalid' } });
    expect(by(html, 'ec-error-phone')?.text).toBe('Enter a phone number');
    expect((by(html, 'ec-input-contact-phone')!.props.accessibilityState as { invalid?: boolean } | undefined)?.invalid ?? by(html, 'ec-input-contact-phone')!.props['aria-invalid']).toBeTruthy();
    expect(draw({ editing: true, card: filled })).not.toContain('Enter a phone number');
  });
  it('STORY-050 AC5 a blood group error shows in words', () => {
    const html = draw({ editing: true, card: filled, errors: { bloodGroup: 'blood_group_invalid' } });
    expect(by(html, 'ec-error-blood-group')!.text.length).toBeGreaterThan(5); expect(by(html, 'ec-error-blood-group')!.text).not.toMatch(/blood_group_invalid|_/);
  });
  it('STORY-050 edge offline: "Needs a connection to save", Save disabled, the draft still on the screen', () => {
    const html = draw({ editing: true, card: filled, draft, online: false });
    expect(by(html, 'ec-offline')?.text).toBe('Needs a connection to save');
    expect(by(html, 'ec-save')!.props.disabled ?? (by(html, 'ec-save')!.props.accessibilityState as { disabled?: boolean }).disabled).toBe(true);
    expect(by(html, 'ec-input-contact-phone')!.props.value).toBe('98765 4'); expect(by(html, 'ec-input-contact-name')!.props.value).toBe('Asha Synthetic');
  });
  it('STORY-050 edge: a failed save says "We could not save. Try again.", keeps every typed value, Save works again, nothing technical', () => {
    const html = draw({ editing: true, card: filled, draft, status: 'failed' });
    expect(by(html, 'ec-save-failed')?.text).toBe('We could not save. Try again.');
    expect(by(html, 'ec-save')!.props.disabled ?? (by(html, 'ec-save')!.props.accessibilityState as { disabled?: boolean } | undefined)?.disabled).toBeFalsy();
    expect(by(html, 'ec-input-contact-phone')!.props.value).toBe('98765 4'); expect(by(html, 'ec-input-contact-relationship')!.props.value).toBe('Daughter');
    expect(html.replace(/data-props="[^"]*"/g, '')).not.toMatch(/\b(HTTP|409|error:|undefined|null|exception)\b/i);
  });
  it('STORY-050 edge: while saving, Save is disabled and busy', () => {
    const html = draw({ editing: true, card: filled, status: 'saving' }); const s = by(html, 'ec-save')!;
    expect(s.props.disabled ?? (s.props.accessibilityState as { disabled?: boolean }).disabled).toBe(true); expect((s.props.accessibilityState as { busy?: boolean }).busy).toBe(true);
  });
  it('STORY-050 edge: Cancel leaves the form; a viewer given editing=true still gets no form', () => {
    expect(by(draw({ editing: true, card: filled }), 'ec-cancel')).toBeDefined();
    expect(elements(draw({ editing: true, card: filled, canEdit: false })).filter((e) => e.kind === 'TextInput' || e.id === 'ec-form')).toEqual([]);
  });
});
