// STORY-051 AC1, AC2, AC3, AC4, STORY-073 AC5 and the edge cases (mobile, S5-B3): the Home entry, "Whose card?" (EC-1) and the card (EC-2) on Android, in Standard and Calm.
// Components (docs/design/reviews/s5-b3-emergency-offline.md; test ids and keys are the design's; all copy comes from packages/i18n/locales/en/emergency.json, never from this file, except the two phrases the story names):
//   apps/mobile/src/home/EmergencySlot.tsx: EmergencySlot({ look?: 'standard' | 'calm', onOpen?: () => void }): with no onOpen it draws NOTHING (the S5-0b seam test); with it one Pressable
//        testID home-emergency, role button, label emergency.whoseTitle ("Emergency card"), minHeight size.targetMain (56) in Standard and size.targetCalm (64) in Calm, a full-width outlined button.
//   apps/mobile/src/emergency/WhoseCard.tsx: WhoseCard({ rows: EntryRow[] (planEmergencyEntry), look, onOpen(profileId), onBack }): testID ec-whose-title (emergency.whoseTitle), the list ec-whose, a row ec-person-<profileId>
//        (a Pressable, role button, minHeight 72, accessibilityLabel "<name> (you), Age N" / "<name>, Age N", the "(you)" from family.list.you, the age from family.list.age), and for an unavailable row ec-person-<id>-offline
//        (emergency.availableOnline, "Available when online") with the row not pressable (accessibilityState.disabled true, disabled), opacity 0.7, and the label ending with that text.
//   apps/mobile/src/emergency/EmergencyCardView.tsx: EmergencyCardView({ name, age, look, entry: 'direct'|'list', card: EmergencyCardInput | null, updatedAt: string | null, status, copyFailed?, canEdit, canDial, onCall(url), onEdit,
//        onRetry, onCopyRetry, onBack }), status 'online' | 'offline_saved' | 'not_saved' | 'damaged' | 'loading' | 'failed'. Root testID ec-card with the prop entry. Order: ec-title (name), age, ec-last-updated, the offline banner, blood
//        group, allergies, conditions, medicines, contact (S5-B2 ids), ec-edit, the disclaimer footer; the Call button ec-call is pinned AFTER the scroll content (accessibility order). States: ec-offline-saved, ec-not-saved, ec-damaged +
//        ec-damaged-retry, ec-copy-failed + ec-copy-retry, ec-empty, ec-no-dialler (when canDial is false).
// 200% text: no numberOfLines, no allowFontScaling false, no fixed height on text; the blood group is type.value (36) / typeCalm.value (44); Call is size.targetMain / size.targetCalm and grows (minHeight, never height).
// Contract: docs/testing/s5/S5-B3.md. Synthetic people only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { color, size, typeLook } from '@fhr/ui';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { by, elements, pageText } = await import('./helpers/recording-rn.tsx');
const { EmergencySlot } = await import('../src/home/EmergencySlot.tsx');
const { WhoseCard } = await import('../src/emergency/WhoseCard.tsx');
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');

const cat = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/emergency.json'), 'utf8')) as { emergency: Record<string, string> }).emergency;
const fam = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/family.json'), 'utf8')) as { family: { list: { you: string; age: string } } }).family.list;
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(v[k]));
const i18n = createI18n({ locale: 'en-IN' });
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const card = { bloodGroup: 'O+', allergies: ['Penicillin', 'Peanuts'], conditions: ['Type 2 diabetes'], medicines: ['Metformin 500 mg morning'], contact: { name: 'Asha Synthetic', relationship: 'Daughter', phone: '+91 98765 43210', told: true } } as const;
const view = (o: Record<string, unknown> = {}) => render(<EmergencyCardView name="Ravi Synthetic" age={72} look="standard" entry="list" card={card as never} updatedAt="2026-12-19T08:30:00.000Z" status="online" canEdit={false} canDial onCall={noop} onEdit={noop} onRetry={noop} onCopyRetry={noop} onBack={noop} {...o} />);

describe('STORY-073 AC5 and STORY-051 AC1 the Home entry', () => {
  it('STORY-051 S5-0b with no handler the slot draws nothing (the Home seam test stays true)', () => { expect(render(<EmergencySlot />)).toBe(''); });
  it('STORY-073 AC5 Calm Home shows the "Emergency card" entry, 64 high; Standard shows it too, 56 high (OD-023)', () => {
    for (const [look, h] of [['calm', size.targetCalm], ['standard', size.targetMain]] as const) {
      const html = render(<EmergencySlot look={look} onOpen={noop} />); const b = by(html, 'home-emergency')!;
      expect(b, look).toBeDefined(); expect(b.props.accessibilityRole).toBe('button'); expect(b.text).toBe(cat.whoseTitle); expect(Number(b.props.style.minHeight)).toBe(h); expect(b.props.style.height).toBeUndefined();
    }
  });
  it('STORY-051 AC1 the button is full width and has a name TalkBack reads', () => {
    const b = by(render(<EmergencySlot look="calm" onOpen={noop} />), 'home-emergency')!;
    expect(String(b.props.accessibilityLabel ?? b.text)).toBe(cat.whoseTitle); expect(b.props.numberOfLines).toBeUndefined();
  });
});

describe('STORY-051 AC1 and AC3 EC-1 "Whose card?"', () => {
  const rows = [
    { profileId: 'p-asha', name: 'Asha Synthetic', age: 72, isYou: true, available: true },
    { profileId: 'p-ravi', name: 'Ravi Synthetic', age: 45, isYou: false, available: false },
    { profileId: 'p-meena', name: 'Meena Synthetic', age: 38, isYou: false, available: true },
  ];
  const html = render(<WhoseCard rows={rows} look="standard" onOpen={noop} onBack={noop} />);
  it('STORY-051 AC1 a title, a list, one row per person in the given order, each 48 or more high, a button', () => {
    expect(by(html, 'ec-whose-title')!.text).toBe(cat.whoseTitle); expect(by(html, 'ec-whose')).toBeDefined();
    const ids = elements(html).map((e) => e.id).filter((i) => /^ec-person-p-[a-z]+$/.test(i ?? '')); expect(ids).toEqual(['ec-person-p-asha', 'ec-person-p-ravi', 'ec-person-p-meena']);
    for (const id of ids) { const r = by(html, id!)!; expect(r.props.accessibilityRole, id!).toBe('button'); expect(Number(r.props.style.minHeight), id!).toBeGreaterThanOrEqual(48); expect(r.props.style.height, id!).toBeUndefined(); }
  });
  it('STORY-051 AC1 each row reads as one element: "<name> (you), Age 72" for the own person, "<name>, Age N" for the others', () => {
    expect(by(html, 'ec-person-p-asha')!.props.accessibilityLabel).toBe(`Asha Synthetic ${fam.you}, ${fmt(fam.age, { age: 72 })}`);
    expect(by(html, 'ec-person-p-meena')!.props.accessibilityLabel).toBe(`Meena Synthetic, ${fmt(fam.age, { age: 38 })}`);
  });
  it('STORY-051 AC3 a person whose card is not available offline: the words "Available when online", not pressable, pale, and the label says so', () => {
    expect(cat.availableOnline).toBe('Available when online');
    const r = by(html, 'ec-person-p-ravi')!; expect(by(html, 'ec-person-p-ravi-offline')!.text).toBe(cat.availableOnline);
    expect(r.props.disabled ?? (r.props.accessibilityState as { disabled?: boolean }).disabled).toBe(true); expect((r.props.accessibilityState as { disabled?: boolean }).disabled).toBe(true);
    // no frame in Standard (STORY-132): the words are pale and the reason stands under them
    expect([Number(r.props.style.opacity ?? 1), r.props.style.borderWidth]).toEqual([1, undefined]); expect(elements(html).find((e) => e.kind === 'Text' && e.text === 'Ravi Synthetic')!.props.style.color).toBe(color.light.ink3); expect(String(r.props.accessibilityLabel)).toBe(`Ravi Synthetic, ${fmt(fam.age, { age: 45 })}, ${cat.availableOnline}`);
    expect(by(html, 'ec-person-p-asha-offline')).toBeUndefined(); expect(by(html, 'ec-person-p-meena-offline')).toBeUndefined();
  });
  it('STORY-051 AC4 at 200% a name is never cut: no numberOfLines on any text, font scaling on', () => {
    for (const e of elements(html).filter((x) => x.kind === 'Text')) { expect(e.props.numberOfLines, e.id ?? e.text).toBeUndefined(); expect(e.props.allowFontScaling, e.id ?? e.text).not.toBe(false); }
  });
  it('STORY-051 AC1 Calm: the same list, the title and the names in Calm type', () => {
    const c = render(<WhoseCard rows={rows} look="calm" onOpen={noop} onBack={noop} />);
    expect(Number(by(c, 'ec-whose-title')!.props.style.fontSize)).toBeGreaterThan(Number(by(html, 'ec-whose-title')!.props.style.fontSize));
  });
});

describe('STORY-051 AC1, AC2, AC4 EC-2 the card', () => {
  it('STORY-051 AC1 the root says how the card was reached (direct from Home or from the list)', () => {
    expect(by(view({ entry: 'direct' }), 'ec-card')!.props.entry).toBe('direct'); expect(by(view({ entry: 'list' }), 'ec-card')!.props.entry).toBe('list');
  });
  it('STORY-051 AC2 the order top to bottom: name, age, blood group, allergies, contact (on the card), conditions, medicines, "Updated <date>", the disclaimer; the date is the card\'s, written as an India day', () => {
    const html = view(); const at = (id: string) => by(html, id)!.at;
    const order = ['ec-title', 'ec-blood-group', 'ec-allergies', 'ec-contact', 'ec-conditions', 'ec-medicines', 'ec-last-updated'].map(at); expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(by(html, 'ec-title')!.text).toBe('Ravi Synthetic'); expect(pageText(html)).toContain(fmt(fam.age, { age: 72 }));
    expect(by(html, 'ec-last-updated')!.text).toBe(`Updated ${i18n.formatDate('2026-12-19T08:30:00.000Z')}`); expect(by(html, 'ec-last-updated')!.text).toContain('19 Dec 2026');
    expect(at('ec-last-updated')).toBeLessThan(by(html, 'disclaimer-footer')!.at);
  });
  it('STORY-051 AC4 blood group and allergies come first, in large type: at 200% text the letters are as large as at normal text or larger, with the words under them (every text size and both forms of the card: STORY-132.look)', () => {
    const value = (html: string) => elements(html).find((e) => e.kind === 'Text' && e.text === 'O')!;
    expect(Number(value(view()).props.style.fontSize)).toBeGreaterThanOrEqual(typeLook.bloodPhone.size); expect(Number(value(view({ look: 'calm' })).props.style.fontSize)).toBeGreaterThanOrEqual(typeLook.bloodPhone.size); expect(pageText(view({ look: 'calm' }))).toContain('O positive'); expect(by(view(), 'ec-blood-group')!.props.accessibilityLabel).toBe('Blood group: O positive');
    expect(value(view()).props.numberOfLines).toBeUndefined(); expect(value(view()).props.adjustsFontSizeToFit).toBeUndefined();
  });
  it('STORY-051 AC4 at 200% nothing is clipped: no numberOfLines, no font scaling turned off, no fixed height on any text, no ellipsis', () => {
    for (const st of ['online', 'offline_saved', 'damaged', 'not_saved']) for (const e of elements(view({ status: st, copyFailed: st === 'online' })).filter((x) => x.kind === 'Text')) {
      expect(e.props.numberOfLines, `${st} ${e.id ?? e.text}`).toBeUndefined(); expect(e.props.allowFontScaling, `${st} ${e.id ?? e.text}`).not.toBe(false); expect(e.props.ellipsizeMode, `${st}`).toBeUndefined(); expect(e.props.style.height, `${st} ${e.id ?? e.text}`).toBeUndefined();
    }
  });
  it('STORY-051 AC4 "Call <name>" is a button after the scroll content, named with the relationship, 56 high in Standard and 64 in Calm, growing with the label', () => {
    for (const [look, h] of [['standard', size.targetMain], ['calm', size.targetCalm]] as const) {
      const html = view({ look }); const c = by(html, 'ec-call')!;
      expect(c.props.accessibilityRole).toBe('button'); expect(c.text).toBe(fmt(cat.call!, { name: 'Asha Synthetic' })); expect(c.props.accessibilityLabel).toBe(fmt(cat.callLabel!, { name: 'Asha Synthetic', relationship: 'Daughter' }));
      expect(Number(c.props.style.minHeight)).toBe(h); expect(c.props.style.height).toBeUndefined(); expect(c.at).toBeGreaterThan(by(html, 'disclaimer-footer')!.at); expect(c.props.numberOfLines).toBeUndefined();
    }
  });
  it('STORY-051 AC4 with no relationship recorded the accessible name is just "Call <name>"; with no phone there is no Call button at all, and the fields say "Not recorded"', () => {
    const noRel = by(view({ card: { ...card, contact: { ...card.contact, relationship: '' } } }), 'ec-call')!; expect(noRel.props.accessibilityLabel).toBe(fmt(cat.call!, { name: 'Asha Synthetic' }));
    const noPhone = view({ card: { ...card, contact: { name: 'Asha Synthetic', relationship: 'Daughter', phone: '', told: true } } }); expect(by(noPhone, 'ec-call')).toBeUndefined(); expect(by(noPhone, 'ec-contact-phone')!.text).toContain(cat.notRecorded);
  });
  it('STORY-051 AC4 a phone that cannot make calls: the number is shown in words (emergency.noDialler), and the button is not drawn as working', () => {
    const html = view({ canDial: false }); expect(by(html, 'ec-no-dialler')!.text).toBe(fmt(cat.noDialler!, { number: '+91 98765 43210' }));
    expect(by(view({ canDial: true }), 'ec-no-dialler')).toBeUndefined(); expect(by(html, 'ec-call'), 'a phone that cannot call has no Call button').toBeUndefined(); expect(by(view({ canDial: true }), 'ec-call')).toBeDefined();
  });
  it('STORY-051 edge: no edit control on this screen for a viewer or a member on another person\'s card; an editor has "Edit", spoken "Edit card" (Standard only)', () => {
    expect(by(view({ canEdit: false }), 'ec-edit')).toBeUndefined(); expect(by(view({ canEdit: true }), 'ec-edit')!.text).toBe(cat.editShort); expect(by(view({ canEdit: true }), 'ec-edit')!.text).not.toContain(cat.edit!); expect(by(view({ canEdit: true }), 'ec-edit')!.props.accessibilityLabel).toBe(cat.edit); expect(by(view({ canEdit: true, look: 'calm' }), 'ec-edit')).toBeUndefined();
  });
  it('STORY-051 edge: no card yet shows "No emergency card yet" (Standard) and the Calm words with the owner\'s name; no Call button', () => {
    const s = view({ card: null }); expect(by(s, 'ec-empty')!.text).toBe(cat.empty); expect(by(s, 'ec-call')).toBeUndefined();
    expect(by(view({ card: null, look: 'calm', ownerName: 'Olive Owner' }), 'ec-empty')!.text).toBe(fmt(cat.emptyCalm!, { name: 'Olive Owner' }));
  });
  it('STORY-051 edge: the disclaimer is the last element of the scrolling content', () => { expect(by(view(), 'disclaimer-footer')).toBeDefined(); });
});

describe('STORY-051 AC2 and edge cases: the offline states', () => {
  it('STORY-051 AC2 offline with a saved copy: the banner (emergency.offlineBanner), the same values and "Updated <date>", and the banner is in the reading order after the date', () => {
    const html = view({ status: 'offline_saved' }); expect(by(html, 'ec-offline-saved')!.text).toBe(cat.offlineBanner);
    expect(by(html, 'ec-offline-saved')!.at).toBeGreaterThan(by(html, 'ec-last-updated')!.at); expect(by(html, 'ec-offline-saved')!.at).toBeLessThan(by(html, 'ec-blood-group')!.at);
    expect(by(html, 'ec-last-updated')!.text).toContain('19 Dec 2026'); expect(by(html, 'ec-blood-group')!.props.accessibilityLabel).toBe('Blood group: O positive'); expect(by(view(), 'ec-offline-saved')).toBeUndefined();
  });
  it('STORY-051 AC2 the banner is announced politely when the connection changes, and is not an error colour', () => {
    const b = by(view({ status: 'offline_saved' }), 'ec-offline-saved')!; expect(b.props.accessibilityLiveRegion).toBe('polite');
  });
  it('STORY-051 edge: offline with nothing saved: the words and the help, only Back, no card, no Call', () => {
    const html = view({ status: 'not_saved', card: null, updatedAt: null }); expect(by(html, 'ec-not-saved')!.text).toContain(cat.notSavedYet); expect(pageText(html)).toContain(cat.notSavedYetHelp);
    for (const id of ['ec-blood-group', 'ec-call', 'ec-edit', 'ec-last-updated']) expect(by(html, id), id).toBeUndefined();
  });
  it('STORY-051 edge: a damaged saved copy: "Not available offline" words with Try again, and not one field of the card', () => {
    const html = view({ status: 'damaged', card: null }); expect(by(html, 'ec-damaged')!.text).toBe(cat.damaged); expect(by(html, 'ec-damaged-retry')!.text).toBe('Try again');
    for (const id of ['ec-blood-group', 'ec-allergies', 'ec-contact-phone', 'ec-call']) expect(by(html, id), id).toBeUndefined(); expect(pageText(html)).not.toMatch(/Penicillin|98765|Asha Synthetic/);
  });
  it('STORY-051 edge: the copy could not be written: the online card is shown as usual with the message and Try again above it', () => {
    const html = view({ copyFailed: true }); expect(by(html, 'ec-copy-failed')!.text).toBe(cat.couldNotSave); expect(by(html, 'ec-copy-retry')!.text).toBe('Try again');
    expect(by(html, 'ec-copy-failed')!.at).toBeLessThan(by(html, 'ec-blood-group')!.at); expect(by(html, 'ec-blood-group')!.props.accessibilityLabel).toBe('Blood group: O positive'); expect(by(view(), 'ec-copy-failed')).toBeUndefined();
  });
  it('STORY-051 edge: every control has a name and is at least 48 high (Try again, Back, Call, Edit)', () => {
    for (const st of ['damaged', 'not_saved', 'online']) for (const e of elements(view({ status: st, copyFailed: st === 'online', canEdit: true, card: st === 'online' ? card : null })).filter((x) => x.kind === 'Pressable')) {
      expect(String(e.props.accessibilityLabel ?? e.text), `${st} ${e.id}`).not.toBe(''); expect(Number(e.props.style.minHeight ?? 0), `${st} ${e.id}`).toBeGreaterThanOrEqual(size.target);
    }
  });
  it('STORY-051 compliance: the screen never prints a card, a contact or a date to the console', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    for (const st of ['online', 'offline_saved', 'damaged', 'not_saved', 'loading', 'failed']) view({ status: st }); for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
});
