// STORY-009 AC-3, AC-4 and STORY-010 (S5-A9, Android): the first render of UP-7 "Check before saving" with the repeat warning, in Standard and Calm: the same ids, words and states as the web
// (docs/design/contracts/S5-A9.md), with the phone's differences: buttons are disabled through accessibilityState (never the `disabled` prop, so they stay focusable), the card has the surfaceContainerHigh
// background and a 1 dp outline, Skip is 56 dp (Calm 64), Save anyway at least 48 dp (Calm 64). Team-lead decisions of 22 Dec 2026: Save anyway saves at once; Save report stays disabled until Skip or Save anyway.
// The sentences are written out here on purpose. Taps, focus, the snackbar and the requests are driven by e2e/mobile/STORY-009-duplicate-file.yaml on an emulator. Synthetic people only.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { color, size } from '@fhr/ui';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const { by, elements, pageText } = await import('./helpers/upload-rn.tsx');
const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { RepeatWarning } = await import('../src/upload/RepeatWarning.tsx');

const ROOT = resolve(import.meta.dirname, '../../..');
const CAT: Record<string, unknown> = Object.assign({}, ...readdirSync(join(ROOT, 'packages/i18n/locales/en')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(ROOT, 'packages/i18n/locales/en', f), 'utf8')) as object));
const lookup = (key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), CAT);
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const TODAY = '2026-12-22';
const people = [{ id: 'ravi', name: 'Ravi Fixture' }, { id: 'asha', name: 'Asha Fixture' }, { id: 'kid', name: 'Kiran Kid', waiting: true }];
const FOUND = { type: 'lab_report' as string | null, date: '2026-03-14', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', namedId: null as string | null };
const result = { kind: 'made_smaller', beforeBytes: 2_000_000, afterBytes: 1_000_000, keptPages: 1, removedPages: 0 } as const;
const row = (o: Record<string, unknown> = {}) => ({ documentId: 'doc-1', profileId: 'ravi', docDate: '2026-06-14', savedOn: '2026-06-15', inTrash: false, deletedAt: null, ...o });
type Dup = { ok: true; matches: ReturnType<typeof row>[] } | { ok: false };
const same = (extra: Record<string, unknown> = {}): Dup => ({ ok: true, matches: [row(extra)] });
const view = (o: { d?: Dup; s?: Partial<typeof FOUND>; look?: 'standard' | 'calm'; online?: boolean; saving?: boolean; failed?: boolean; checking?: boolean; personId?: string; plist?: typeof people } = {}) => render(
  <UploadReview person="Ravi Fixture" result={result} online={o.online ?? true} saving={o.saving ?? false} failed={o.failed ?? false} look={o.look ?? 'standard'} onSave={() => {}} onCancel={() => {}} onSkip={() => {}}
    duplicates={o.d as never} checking={o.checking ?? false} suggestions={{ ...FOUND, ...o.s } as never} people={o.plist ?? people} personId={o.personId ?? 'ravi'} onlyId={null} today={TODAY} />,
);
const state = (h: string, id: string) => (by(h, id)?.props.accessibilityState ?? {}) as { disabled?: boolean };
const off = (h: string, id: string) => state(h, id).disabled === true;
const gone = (h: string, ids: string[]) => { for (const id of ids) expect(by(h, id), id).toBeUndefined(); };
const at = (h: string, id: string) => by(h, id)?.at ?? -1;
const inOrder = (h: string, ids: string[]) => { const v = ids.map((id) => at(h, id)); expect(v.every((i) => i >= 0), `every id is drawn: ${ids.filter((id) => at(h, id) < 0).join(', ')}`).toBe(true); expect([...v].sort((a, b) => a - b)).toEqual(v); };
const words = (h: string, id: string) => by(h, id)?.text.replace(/^ℹ\s*/, '') ?? null;

describe('STORY-009 AC-3 the same file for the chosen person', () => {
  const h = view({ d: same() });
  it('STORY-009 AC-3 upload-repeat-same reads "This file is already saved for Ravi Fixture (14 Jun 2026)." and the date is the report\'s date', () => {
    expect(words(h, 'upload-repeat-same')).toBe('This file is already saved for Ravi Fixture (14 Jun 2026).');
  });
  it('STORY-009 AC-3 the card is neutral, not an alert: surfaceContainerHigh background, a 1 dp outline, no error container, no alert role, the info mark hidden from TalkBack', () => {
    const card = by(h, 'upload-repeat')!; expect(card.props.style.backgroundColor).toBe(color.light.surfaceContainerHigh); expect(card.props.style.backgroundColor).not.toBe(color.light.errorContainer);
    expect(card.props.style.borderWidth).toBe(1); expect(card.props.style.borderColor).toBe(color.light.outline);
    expect(card.props.accessibilityRole).not.toBe('alert'); expect(card.props.accessibilityLiveRegion).toBeUndefined();
    const inside = elements(h).filter((e) => e.at > card.at && e.at <= at(h, 'upload-repeat-save'));
    for (const e of inside) { expect(e.props.accessibilityRole, `${e.id}`).not.toBe('alert'); expect(e.props.accessibilityLiveRegion, `${e.id}`).toBeUndefined(); }
    expect(h).toContain('importantForAccessibility');
  });
  it('STORY-009 AC-3 buttons "Skip" (filled) and "Save anyway" (text), both real buttons; Skip is 56 dp, Save anyway at least 48 dp', () => {
    const skip = by(h, 'upload-repeat-skip')!; const save = by(h, 'upload-repeat-save')!;
    expect(skip.text).toBe('Skip'); expect(save.text).toBe('Save anyway'); expect(skip.props.accessibilityRole).toBe('button'); expect(save.props.accessibilityRole).toBe('button');
    expect(Number(skip.props.style.minHeight)).toBe(size.targetMain); expect(Number(save.props.style.minHeight)).toBeGreaterThanOrEqual(size.target);
    expect(skip.props.style.backgroundColor).not.toBe('transparent'); expect(save.props.style.backgroundColor).toBe('transparent');
  });
  it('STORY-009 AC-3 decision 1: Save report is disabled through accessibilityState (never the disabled prop) with the reason "Choose Skip or Save anyway above."', () => {
    expect(off(h, 'upload-save')).toBe(true); expect(by(h, 'upload-save')!.props.disabled, 'never the disabled prop').toBeUndefined();
    expect(by(h, 'upload-save-reason')!.text).toBe('Choose Skip or Save anyway above.');
  });
  it('STORY-009 AC-4 Save anyway and Skip are available when nothing else blocks, and neither uses the disabled prop', () => {
    expect(off(h, 'upload-repeat-save')).toBe(false); expect(off(h, 'upload-repeat-skip')).toBe(false); expect(by(h, 'upload-repeat-save')!.props.disabled).toBeUndefined();
  });
  it('STORY-009 AC-3 the order: person, type, suggestions, result lines, the warning (sentence, Skip, Save anyway), the reason, Save report, Cancel', () => {
    inOrder(h, ['upload-person-line', 'upload-type-chip', 'upload-suggest', 'upload-kept-pages', 'upload-repeat', 'upload-repeat-same', 'upload-repeat-skip', 'upload-repeat-save', 'upload-save-reason', 'upload-save', 'upload-cancel']);
  });
});

describe('STORY-009 AC-3 the same file for another person, the dates, the Trash and a person the app does not know', () => {
  it('STORY-009 AC-3 another person is named with the date and the button names the chosen person: "Save for Ravi Fixture anyway"', () => {
    const h = view({ d: same({ profileId: 'asha', docDate: '2026-02-10' }) });
    expect(words(h, 'upload-repeat-other')).toBe('This file is already saved for Asha Fixture (10 Feb 2026).'); gone(h, ['upload-repeat-same']);
    expect(by(h, 'upload-repeat-save')!.text).toBe('Save for Ravi Fixture anyway');
  });
  it('STORY-009 AC-3 a person waiting for approval is in the list and is named (the reader may not add for them; the warning names them anyway)', () => {
    expect(words(view({ d: same({ profileId: 'kid' }) }), 'upload-repeat-other')).toContain('Kiran Kid');
  });
  it('STORY-009 AC-3 no report date: "(added 15 Jun 2026)"', () => {
    expect(words(view({ d: same({ docDate: null }) }), 'upload-repeat-same')).toBe('This file is already saved for Ravi Fixture (added 15 Jun 2026).');
  });
  it('STORY-009 AC-3 Trash: "This file is in the Trash for Asha Fixture. It is deleted permanently on 12 Jan 2027." with no Open Trash, no restore line, and only two buttons', () => {
    const h = view({ d: { ok: true, matches: [row({ profileId: 'asha', inTrash: true, deletedAt: '2026-12-13T10:00:00+00:00' })] } });
    expect(words(h, 'upload-repeat-trash')).toBe('This file is in the Trash for Asha Fixture. It is deleted permanently on 12 Jan 2027.');
    expect(pageText(h)).not.toMatch(/Open Trash|restore/i);
    const card = at(h, 'upload-repeat'); const end = at(h, 'upload-save-reason'); const buttons = elements(h).filter((e) => e.at > card && e.at < end && e.props.accessibilityRole === 'button');
    expect(buttons.map((b) => b.id)).toEqual(['upload-repeat-skip', 'upload-repeat-save']);
    expect(by(h, 'upload-repeat-save')!.text).toBe('Save for Ravi Fixture anyway'); expect(off(h, 'upload-save')).toBe(true);
  });
  it('STORY-009 AC-3 Trash for the chosen person, late in the UTC day: the day is the India day of the 30th day (13 Jan 2027), and the button is a plain "Save anyway"', () => {
    const h = view({ d: { ok: true, matches: [row({ inTrash: true, deletedAt: '2026-12-13T20:00:00+00:00' })] } });
    expect(words(h, 'upload-repeat-trash')).toBe('This file is in the Trash for Ravi Fixture. It is deleted permanently on 13 Jan 2027.'); expect(by(h, 'upload-repeat-save')!.text).toBe('Save anyway');
  });
  it('STORY-009 AC-3 a person who is not in the list: "This file is already saved in your family." with no name and no date, and "Save for Ravi Fixture anyway"', () => {
    const h = view({ d: same({ profileId: 'someone-unseen' }) });
    expect(words(h, 'upload-repeat-family')).toBe('This file is already saved in your family.'); expect(by(h, 'upload-repeat-save')!.text).toBe('Save for Ravi Fixture anyway');
    expect(pageText(h)).not.toMatch(/someone-unseen|doc-1/);
  });
  it('STORY-009 AC-3 only one warning is drawn when several match, and the chosen person\'s wins', () => {
    const h = view({ d: { ok: true, matches: [row({ documentId: 'a', profileId: 'asha' }), row({ documentId: 'b', inTrash: true, deletedAt: '2026-12-13T10:00:00+00:00' }), row({ documentId: 'c' })] } });
    expect(elements(h).filter((e) => /^upload-repeat-(same|other|trash|family)$/.test(e.id ?? ''))).toHaveLength(1); expect(by(h, 'upload-repeat-same')).toBeDefined();
  });
});

describe('STORY-009 AC-4 Save anyway never bypasses an S5-A8 blocker; Save report waits for an answer', () => {
  it('STORY-009 AC-4 type not chosen: Save anyway is disabled and the one reason names the type', () => {
    const h = view({ d: same(), s: { type: null } }); expect(off(h, 'upload-repeat-save')).toBe(true); expect(by(h, 'upload-save-reason')!.text).toBe('Choose a type first'); expect(off(h, 'upload-save')).toBe(true);
  });
  it('STORY-009 AC-4 the name question unanswered: Save anyway is disabled; one reason line, the name question', () => {
    const h = view({ d: same(), s: { namedId: 'asha' } }); expect(off(h, 'upload-repeat-save')).toBe(true);
    expect(elements(h).filter((e) => e.id === 'upload-save-reason')).toHaveLength(1); expect(by(h, 'upload-save-reason')!.text).toBe('Please answer the question above.');
  });
  it('STORY-009 AC-4 offline: Save anyway is disabled', () => { expect(off(view({ d: same(), online: false }), 'upload-repeat-save')).toBe(true); });
  it('STORY-009 AC-4 decision 1: after a failed save the warning stays, upload-save-failed shows, Save anyway is available again and Save report stays disabled', () => {
    const h = view({ d: same(), failed: true });
    expect(by(h, 'upload-save-failed')).toBeDefined(); expect(by(h, 'upload-repeat-same')).toBeDefined(); expect(off(h, 'upload-repeat-save')).toBe(false); expect(off(h, 'upload-repeat-skip')).toBe(false); expect(off(h, 'upload-save')).toBe(true);
    expect(by(h, 'upload-save-reason')!.text).toBe('Choose Skip or Save anyway above.');
  });
  it('STORY-009 AC-4 while a save runs every button is inert', () => {
    const h = view({ d: same(), saving: true }); for (const id of ['upload-repeat-save', 'upload-repeat-skip', 'upload-save']) expect(off(h, id), id).toBe(true);
  });
});

describe('STORY-009 AC-3 the pressed button says "Saving..."', () => {
  const props = { view: { id: 'same', key: 'same', name: 'Ravi Fixture', date: '2026-06-14', forOther: false } as never, failed: false, checking: false, who: 'Ravi Fixture', blocked: false, onSkip: () => {}, onSaveAnyway: () => {} };
  it('STORY-009 AC-3 Save anyway pressed: it reads "Saving...", both warning buttons are inert, Skip keeps its word', () => {
    const h = render(<RepeatWarning {...props} saving pressed="anyway" />);
    expect(by(h, 'upload-repeat-save')!.text).toBe('Saving...'); expect(off(h, 'upload-repeat-save')).toBe(true); expect(off(h, 'upload-repeat-skip')).toBe(true); expect(by(h, 'upload-repeat-skip')!.text).toBe('Skip');
  });
  it('STORY-009 AC-3 Save report pressed: Save anyway keeps its words and is inert', () => {
    const h = render(<RepeatWarning {...props} saving pressed="report" />); expect(by(h, 'upload-repeat-save')!.text).toBe('Save anyway'); expect(off(h, 'upload-repeat-save')).toBe(true);
  });
});

describe('STORY-009 edge: the check could not run, a re-check, no match', () => {
  const failed = view({ d: { ok: false } });
  it('STORY-009 edge Error: upload-repeat-failed reads "We could not check for repeats. You can still save."; no buttons in the card; Save report is enabled with no repeat reason', () => {
    expect(words(failed, 'upload-repeat-failed')).toBe('We could not check for repeats. You can still save.'); gone(failed, ['upload-repeat-skip', 'upload-repeat-save', 'upload-repeat-same', 'upload-save-reason']);
    expect(off(failed, 'upload-save')).toBe(false); expect(pageText(failed)).not.toMatch(/PGRST|postgres|P0001|bad_request|42501/i);
  });
  it('STORY-009 edge Offline: the failed line and the offline line show; Save is disabled by the offline line only', () => {
    const h = view({ d: { ok: false }, online: false }); expect(by(h, 'upload-repeat-failed')).toBeDefined(); expect(by(h, 'upload-offline-reason')).toBeDefined(); expect(off(h, 'upload-save')).toBe(true); gone(h, ['upload-save-reason']);
  });
  it('STORY-009 question 3 a re-check: upload-repeat-checking reads "Checking for repeats...", is a live region, there are no buttons, and Save report is disabled with the same words as its reason', () => {
    const h = view({ d: { ok: false }, checking: true });
    expect(by(h, 'upload-repeat-checking')!.text).toBe('Checking for repeats...'); expect(by(h, 'upload-repeat-checking')!.props.accessibilityLiveRegion).toBe('polite');
    gone(h, ['upload-repeat-skip', 'upload-repeat-save', 'upload-repeat-failed']); expect(off(h, 'upload-save')).toBe(true);
    expect(pageText(h)).toContain('Checking for repeats...');
  });
  it('STORY-009 edge Empty: no match: no warning, Save enabled, no repeat words', () => {
    const h = view({ d: { ok: true, matches: [] } }); gone(h, ['upload-repeat', 'upload-repeat-same', 'upload-repeat-failed', 'upload-repeat-checking', 'upload-repeat-skip', 'upload-repeat-save', 'upload-save-reason']);
    expect(off(h, 'upload-save')).toBe(false); expect(pageText(h)).not.toMatch(/already saved|Checking for repeats|could not check/i);
  });
  it('STORY-009 edge: with no check wired (no duplicates prop) the screen is the S5-A8 screen unchanged', () => { const h = view({}); gone(h, ['upload-repeat', 'upload-repeat-skip']); expect(off(h, 'upload-save')).toBe(false); });
  it('STORY-010 (S6-A1 owns it) upload-repeat-content is not drawn by S5-A9, and a real file match still shows upload-repeat', () => {
    for (const d of [same(), { ok: true, matches: [] } as Dup, { ok: false } as Dup]) expect(by(view({ d }), 'upload-repeat-content')).toBeUndefined();
    expect(by(view({ d: same() }), 'upload-repeat')).toBeDefined();
  });
});

describe('STORY-009 Calm shows the same warning with 64 dp buttons', () => {
  const c = view({ d: same({ profileId: 'asha' }), look: 'calm' });
  it('STORY-009 Calm: the same sentence; Skip is 64 dp and filled; "Save for Ravi Fixture anyway" is a text button of 64 dp', () => {
    expect(words(c, 'upload-repeat-other')).toBe('This file is already saved for Asha Fixture (14 Jun 2026).');
    expect(Number(by(c, 'upload-repeat-skip')!.props.style.minHeight)).toBe(size.targetCalm); expect(Number(by(c, 'upload-repeat-save')!.props.style.minHeight)).toBe(size.targetCalm);
    expect(by(c, 'upload-repeat-skip')!.props.style.backgroundColor).not.toBe('transparent'); expect(by(c, 'upload-repeat-save')!.props.style.backgroundColor).toBe('transparent'); expect(by(c, 'upload-repeat-save')!.text).toBe('Save for Ravi Fixture anyway');
  });
  it('STORY-009 Calm: position 7: after the date line and the result lines, before the reason and Save report; Save report disabled with the same reason', () => {
    inOrder(c, ['upload-person-line', 'upload-date-line', 'upload-kept-pages', 'upload-repeat', 'upload-repeat-skip', 'upload-repeat-save', 'upload-save-reason', 'upload-save', 'upload-cancel']);
    expect(off(c, 'upload-save')).toBe(true); expect(by(c, 'upload-save-reason')!.text).toBe('Choose Skip or Save anyway above.');
  });
});

describe('STORY-009 privacy and copy', () => {
  const canary = { hash: 'c0ffee'.repeat(10) + 'abcd', id: 'doc-CANARY-7f3a', file: 'CANARY-report-final.pdf', lab: 'CANARY Lab Name' };
  it('STORY-009 privacy: a document id, a hash, a file name or a lab in the answer is never drawn; a person named with markup is text', () => {
    const h = view({ d: { ok: true, matches: [row({ documentId: canary.id, sha256: canary.hash, source_sha256: canary.hash, fileName: canary.file, lab: canary.lab, profileId: 'evil' })] }, plist: [...people, { id: 'evil', name: '<img src=x onerror=alert(1)>' }] });
    for (const v of Object.values(canary)) expect(h.includes(v), 'a field of the answer reached the screen').toBe(false);
    expect(words(h, 'upload-repeat-other')).toContain('<img src=x onerror=alert(1)>');
  });
  it('STORY-009 copy: the keys of the contract are text in the English catalogue, with the contract\'s words', () => {
    for (const k of ['same', 'sameAdded', 'other', 'trash', 'content', 'failed', 'checking', 'skip', 'saveAnyway', 'saveFor', 'reason', 'skipped', 'family']) expect(typeof lookup(`upload.repeat.${k}`), `upload.repeat.${k}`).toBe('string');
    expect(lookup('upload.repeat.reason')).toBe('Choose Skip or Save anyway above.'); expect(lookup('upload.repeat.failed')).toBe('We could not check for repeats. You can still save.'); expect(lookup('upload.repeat.skipped')).toBe('Skipped. Nothing was added.');
  });
  it('STORY-009 copy: the phone screens carry no literal English of the warning', () => {
    for (const f of ['RepeatWarning.tsx', 'UploadReview.tsx', 'UploadHost.tsx']) {
      const src = readFileSync(join(ROOT, 'apps/mobile/src/upload', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
      for (const phrase of ['already saved', 'Save anyway', 'Skipped.', 'could not check', 'Checking for repeats', 'deleted permanently']) expect(src.includes(phrase), `${f} has the words "${phrase}"`).toBe(false);
    }
  });
});
