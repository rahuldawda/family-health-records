// STORY-009 AC-3, AC-4 and STORY-010 (S5-A9, web): the first render of UP-7 "Check before saving" with the repeat warning, in Standard and Calm: what is drawn, which words, which ids, which states (docs/design/contracts/S5-A9.md,
// team-lead decisions of 22 Dec 2026: "Save anyway" saves at once; "Save report" stays aria-disabled until Skip or Save anyway; after a failed Save anyway the warning stays and Save report stays disabled).
// The sentences are the contract's and are written out here on purpose (a changed sentence must be a changed test). Interactions (focus, Skip, Save anyway, requests) are in e2e/web/STORY-009-duplicate-file.spec.ts.
//   UploadReview props of S5-A9: duplicates { ok: true, matches: Match[] } | { ok: false } (absent = no warning, as S5-A8), checking: boolean, onSkip; the people list names the person of a match.
// Synthetic people only.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { RepeatWarning } from '../src/upload/RepeatWarning.tsx';
import { UploadReview } from '../src/upload/UploadReview.tsx';

const ROOT = resolve(import.meta.dirname, '../../..');
const CAT: Record<string, unknown> = Object.assign({}, ...readdirSync(join(ROOT, 'packages/i18n/locales/en')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(ROOT, 'packages/i18n/locales/en', f), 'utf8')) as object));
const lookup = (key: string): unknown => key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), CAT);
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const tag = (h: string, id: string) => new RegExp(`<[a-z0-9]+\\b[^>]*data-testid="${id}"[^>]*>`).exec(h)?.[0] ?? null;
const text = (h: string, id: string) => { const o = new RegExp(`<([a-z0-9]+)\\b[^>]*data-testid="${id}"[^>]*>`).exec(h); if (!o) return null; const from = o.index + o[0].length; const end = h.indexOf(`</${o[1]}>`, from); return decode(h.slice(from, end < 0 ? undefined : end).replace(/<[^>]+>/g, ' ')).replace(/\\s+/g, ' ').trim(); };
const attr = (t: string | null, name: string) => (t === null ? null : new RegExp(`\\s${name}="([^"]*)"`, 'i').exec(t)?.[1] ?? null);
const index = (h: string, id: string) => h.indexOf(`data-testid="${id}"`);
/** the markup of the warning element, from its opening tag to the end of its section */
const warning = (h: string) => { const i = h.indexOf('data-testid="upload-repeat"'); if (i < 0) return null; const s = h.lastIndexOf('<section', i); return h.slice(s, h.indexOf('</section>', i) + 10); };
const plain = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const ABSENT = (h: string, ids: string[]) => { for (const id of ids) expect(tag(h, id), id).toBeNull(); };
const saveOff = (h: string) => attr(tag(h, 'upload-save'), 'aria-disabled') === 'true';
const off = (h: string, id: string) => attr(tag(h, id), 'aria-disabled') === 'true';

const TODAY = '2026-12-22';
const people = [{ id: 'ravi', name: 'Ravi Fixture' }, { id: 'asha', name: 'Asha Fixture' }, { id: 'kid', name: 'Kiran Kid', waiting: true }];
const FOUND = { type: 'lab_report' as string | null, date: '2026-03-14', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', namedId: null as string | null };
const result = { kind: 'made_smaller', beforeBytes: 2_000_000, afterBytes: 1_000_000, keptPages: 1, removedPages: 0 } as const;
const row = (o: Record<string, unknown> = {}) => ({ documentId: 'doc-1', profileId: 'ravi', docDate: '2026-06-14', savedOn: '2026-06-15', inTrash: false, deletedAt: null, ...o });
type Dup = { ok: true; matches: ReturnType<typeof row>[] } | { ok: false };
const view = (o: { d?: Dup; s?: Partial<typeof FOUND>; look?: 'standard' | 'calm'; online?: boolean; saving?: boolean; failed?: boolean; checking?: boolean; personId?: string; plist?: typeof people } = {}) => render(
  <UploadReview person="Ravi Fixture" result={result} online={o.online ?? true} saving={o.saving ?? false} failed={o.failed ?? false} look={o.look ?? 'standard'} onSave={() => {}} onCancel={() => {}} onSkip={() => {}}
    duplicates={o.d as never} checking={o.checking ?? false} suggestions={{ ...FOUND, ...o.s } as never} people={o.plist ?? people} personId={o.personId ?? 'ravi'} onlyId={null} today={TODAY} />,
);
const same = (extra: Record<string, unknown> = {}): Dup => ({ ok: true, matches: [row(extra)] });

describe('STORY-009 AC-3 AC-4 the same file for the chosen person', () => {
  const h = view({ d: same() });
  it('STORY-009 AC-4 upload-repeat-same reads "This file is already saved for Ravi Fixture (14 Jun 2026)." and the date is the report\'s date', () => {
    expect(text(h, 'upload-repeat-same')).toMatch(/This file is already saved for Ravi Fixture \(14 Jun 2026\)\.$/);
  });
  it('STORY-009 AC-3 the warning is one neutral group labelled by its sentence, with the info mark hidden from readers, and holds exactly the sentence and two buttons', () => {
    const w = warning(h)!; expect(w).not.toBeNull();
    const labelled = attr(tag(h, 'upload-repeat'), 'aria-labelledby')!; expect(labelled).toBeTruthy();
    expect(w).toContain(`id="${labelled}"`); expect(plain(w.slice(w.indexOf(`id="${labelled}"`)))).toContain('already saved for Ravi Fixture');
    expect(w).toContain('aria-hidden="true"');
    expect(w.match(/<button\b/g)).toHaveLength(2);
    expect(tag(h, 'upload-repeat-skip')).not.toBeNull(); expect(tag(h, 'upload-repeat-save')).not.toBeNull();
  });
  it('STORY-009 AC-3 the buttons read "Skip" and "Save anyway", in that order, and both are real buttons (type="button")', () => {
    expect(text(h, 'upload-repeat-skip')).toBe('Skip'); expect(text(h, 'upload-repeat-save')).toBe('Save anyway');
    expect(attr(tag(h, 'upload-repeat-skip'), 'type')).toBe('button'); expect(attr(tag(h, 'upload-repeat-save'), 'type')).toBe('button');
    expect(index(h, 'upload-repeat-skip')).toBeLessThan(index(h, 'upload-repeat-save'));
    expect(attr(tag(h, 'upload-repeat-skip'), 'class')).toContain('btn-primary'); expect(attr(tag(h, 'upload-repeat-save'), 'class')).not.toContain('btn-primary');
  });
  it('STORY-009 AC-3 neutral style, not an alert: no role="alert", no assertive live region, no error class inside the warning', () => {
    const w = warning(h)!;
    expect(w).not.toMatch(/role="alert"/); expect(w).not.toMatch(/aria-live="assertive"/); expect(w).not.toMatch(/banner-error|error/i);
    expect(w).not.toMatch(/role="(status|alert)"/); // present when the page opens: read in order, never announced
  });
  it('STORY-009 AC-3 decision 1: Save report is aria-disabled (not disabled) with the reason "Choose Skip or Save anyway above." as its description, and stays focusable', () => {
    expect(saveOff(h)).toBe(true); expect(tag(h, 'upload-save')).not.toMatch(/\sdisabled(=|\s|>)/);
    expect(text(h, 'upload-save-reason')).toBe('Choose Skip or Save anyway above.');
    expect(attr(tag(h, 'upload-save'), 'aria-describedby')).toContain('upload-save-reason');
  });
  it('STORY-009 AC-4 Save anyway is available (not aria-disabled) when nothing else blocks, and is not `disabled` either', () => {
    expect(off(h, 'upload-repeat-save')).toBe(false); expect(tag(h, 'upload-repeat-save')).not.toMatch(/\sdisabled(=|\s|>)/);
    expect(off(h, 'upload-repeat-skip')).toBe(false);
  });
  it('STORY-009 AC-4 the order in the page: person, type, suggestions, result lines, the warning (sentence, Skip, Save anyway), the reason, Save report, Cancel', () => {
    const order = ['upload-person-line', 'upload-type-chip', 'upload-suggest', 'upload-kept-pages', 'upload-repeat', 'upload-repeat-skip', 'upload-repeat-save', 'upload-save-reason', 'upload-save', 'upload-cancel'].map((id) => index(h, id));
    expect(order.every((i) => i >= 0), 'every part is drawn').toBe(true); expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('STORY-009 AC-4 the same file for another person, and the dates', () => {
  it('STORY-009 AC-4 another person (one the reader cannot add for is named too): the sentence names that person with the date, and the button names the chosen person: "Save for Ravi Fixture anyway"', () => {
    const h = view({ d: same({ profileId: 'asha', docDate: '2026-02-10' }) });
    expect(text(h, 'upload-repeat-other')).toMatch(/This file is already saved for Asha Fixture \(10 Feb 2026\)\.$/);
    expect(tag(h, 'upload-repeat-same')).toBeNull();
    expect(text(h, 'upload-repeat-save')).toBe('Save for Ravi Fixture anyway'); expect(text(h, 'upload-repeat-skip')).toBe('Skip');
  });
  it('STORY-009 AC-4 a person who is waiting for approval is in the list and still named (the warning may name a person the reader cannot add for)', () => {
    const h = view({ d: same({ profileId: 'kid' }) }); expect(text(h, 'upload-repeat-other')).toContain('Kiran Kid');
  });
  it('STORY-009 AC-3 a match with no report date says when it was added: "(added 15 Jun 2026)", for the chosen person and for another', () => {
    expect(text(view({ d: same({ docDate: null }) }), 'upload-repeat-same')).toMatch(/This file is already saved for Ravi Fixture \(added 15 Jun 2026\)\.$/);
    expect(text(view({ d: same({ docDate: null, profileId: 'asha' }) }), 'upload-repeat-other')).toMatch(/This file is already saved for Asha Fixture \(added 15 Jun 2026\)\.$/);
  });
  it('STORY-009 AC-4 the person is changed on this screen\'s own list: with Asha chosen, a match for Asha is "same" and its button has no name', () => {
    const h = view({ d: same({ profileId: 'asha' }), personId: 'asha' });
    expect(text(h, 'upload-repeat-same')).toContain('Asha Fixture'); expect(text(h, 'upload-repeat-save')).toBe('Save anyway');
  });
  it('STORY-009 AC-3 only one warning is drawn when several match: a match for the chosen person wins over another person\'s and over the Trash', () => {
    const h = view({ d: { ok: true, matches: [row({ documentId: 'a', profileId: 'asha' }), row({ documentId: 'b', inTrash: true, deletedAt: '2026-12-13T10:00:00+00:00' }), row({ documentId: 'c' })] } });
    expect(h.match(/data-testid="upload-repeat"/g)).toHaveLength(1); expect(h.match(/data-testid="upload-repeat-(same|other|trash|family)"/g)).toHaveLength(1);
    expect(tag(h, 'upload-repeat-same')).not.toBeNull();
  });
});

describe('STORY-009 AC-3 a file in the Trash, and a person the app does not know', () => {
  const bin = view({ d: { ok: true, matches: [row({ profileId: 'asha', inTrash: true, deletedAt: '2026-12-13T10:00:00+00:00' })] } });
  it('STORY-009 AC-3 Trash: "This file is in the Trash for Asha Fixture. It is deleted permanently on 12 Jan 2027." (the day it was moved plus 30 days)', () => {
    expect(text(bin, 'upload-repeat-trash')).toMatch(/This file is in the Trash for Asha Fixture\. It is deleted permanently on 12 Jan 2027\.$/);
  });
  it('STORY-009 AC-3 Trash: no "Open Trash", no "You can restore it there." (S6-B5), and no control other than Skip and Save anyway', () => {
    const w = warning(bin)!; expect(plain(w)).not.toMatch(/Open Trash|restore/i); expect(w.match(/<button\b/g)).toHaveLength(2); expect(w).not.toMatch(/<a\b/);
    expect(text(bin, 'upload-repeat-save')).toBe('Save for Ravi Fixture anyway');
  });
  it('STORY-009 AC-3 Trash for the chosen person: the same sentence and a plain "Save anyway"', () => {
    const mine = view({ d: { ok: true, matches: [row({ inTrash: true, deletedAt: '2026-12-13T20:00:00+00:00' })] } });
    expect(text(mine, 'upload-repeat-trash')).toMatch(/for Ravi Fixture\. It is deleted permanently on 13 Jan 2027\.$/); expect(text(mine, 'upload-repeat-save')).toBe('Save anyway');
  });
  it('STORY-009 AC-3 Save report is aria-disabled with the same reason when the warning is about the Trash', () => { expect(saveOff(bin)).toBe(true); expect(text(bin, 'upload-save-reason')).toBe('Choose Skip or Save anyway above.'); });
  it('STORY-009 AC-3 a match for a person who is not in the list: "This file is already saved in your family." with no name and no date; buttons "Skip" and "Save for Ravi Fixture anyway"', () => {
    const h = view({ d: same({ profileId: 'someone-unseen' }) });
    expect(text(h, 'upload-repeat-family')).toMatch(/This file is already saved in your family\.$/);
    expect(plain(warning(h)!)).not.toMatch(/\(|\d{4}|someone-unseen|doc-1/); expect(text(h, 'upload-repeat-save')).toBe('Save for Ravi Fixture anyway');
  });
});

describe('STORY-009 AC-4 Save anyway never bypasses an S5-A8 blocker, and Save report waits for an answer', () => {
  it('STORY-009 AC-4 type not chosen (the suggester failed): Save anyway is aria-disabled and the reason names the type, not the warning', () => {
    const h = view({ d: same(), s: { type: null } }); expect(off(h, 'upload-repeat-save')).toBe(true); expect(text(h, 'upload-save-reason')).toBe('Choose a type first'); expect(saveOff(h)).toBe(true);
  });
  it('STORY-009 AC-4 the name question unanswered: Save anyway is aria-disabled, and the one reason is the name question (the first blocker in screen order)', () => {
    const h = view({ d: same(), s: { namedId: 'asha' } }); expect(off(h, 'upload-repeat-save')).toBe(true);
    expect(h.match(/data-testid="upload-save-reason"/g)).toHaveLength(1); expect(text(h, 'upload-save-reason')).toBe('Please answer the question above.');
  });
  it('STORY-009 AC-4 offline: Save anyway is aria-disabled with the offline line before it in the description (nothing is saved offline)', () => {
    const h = view({ d: same(), online: false }); expect(off(h, 'upload-repeat-save')).toBe(true); expect(tag(h, 'upload-offline-reason')).not.toBeNull();
  });
  it('STORY-009 AC-4 decision 1: after a failed save the warning stays, upload-save-failed shows, Save anyway can be tried again, and Save report stays aria-disabled', () => {
    const h = view({ d: same(), failed: true });
    expect(tag(h, 'upload-save-failed')).not.toBeNull(); expect(tag(h, 'upload-repeat-same')).not.toBeNull();
    expect(off(h, 'upload-repeat-save')).toBe(false); expect(off(h, 'upload-repeat-skip')).toBe(false); expect(saveOff(h)).toBe(true);
    expect(text(h, 'upload-save-reason')).toBe('Choose Skip or Save anyway above.');
  });
  it('STORY-009 AC-4 while a save runs every button is inert: Save anyway, Skip and Save report are aria-disabled', () => {
    const h = view({ d: same(), saving: true }); for (const id of ['upload-repeat-save', 'upload-repeat-skip', 'upload-save']) expect(off(h, id), id).toBe(true);
  });
});

describe('STORY-009 AC-3 the pressed button says "Saving..." and the other one does not', () => {
  const props = { view: { id: 'same', key: 'same', name: 'Ravi Fixture', date: '2026-06-14', forOther: false } as never, failed: false, checking: false, who: 'Ravi Fixture', blocked: false, onSkip: () => {}, onSaveAnyway: () => {} };
  it('STORY-009 AC-3 Save anyway was pressed: it reads "Saving...", both warning buttons are aria-disabled', () => {
    const h = render(<RepeatWarning {...props} saving pressed="anyway" />);
    expect(text(h, 'upload-repeat-save')).toBe('Saving...'); expect(off(h, 'upload-repeat-save')).toBe(true); expect(off(h, 'upload-repeat-skip')).toBe(true); expect(text(h, 'upload-repeat-skip')).toBe('Skip');
  });
  it('STORY-009 AC-3 Save report was pressed (no warning was shown for it): Save anyway keeps its words and is inert; a person with no warning never sees it', () => {
    const h = render(<RepeatWarning {...props} saving pressed="report" />);
    expect(text(h, 'upload-repeat-save')).toBe('Save anyway'); expect(off(h, 'upload-repeat-save')).toBe(true);
  });
  it('STORY-009 AC-3 not saving: both buttons are available', () => {
    const h = render(<RepeatWarning {...props} saving={false} pressed="report" />); expect(off(h, 'upload-repeat-save')).toBe(false); expect(off(h, 'upload-repeat-skip')).toBe(false);
  });
});

describe('STORY-009 edge: the check could not run, a re-check, and no match', () => {
  const failed = view({ d: { ok: false } });
  it('STORY-009 edge Error: upload-repeat-failed reads "We could not check for repeats. You can still save."; no Skip, no Save anyway; Save report is enabled with no repeat reason', () => {
    expect(text(failed, 'upload-repeat-failed')).toMatch(/We could not check for repeats\. You can still save\.$/);
    ABSENT(failed, ['upload-repeat-skip', 'upload-repeat-save', 'upload-repeat-same', 'upload-save-reason']);
    expect(saveOff(failed)).toBe(false); expect(warning(failed)!.match(/<button\b/g)).toBeNull();
  });
  it('STORY-009 edge Error: no server text in the page: nothing of a PostgREST message is drawn', () => {
    expect(failed).not.toMatch(/PGRST|postgres|P0001|bad_request|42501|"message"|\bdetails\b/i);
  });
  it('STORY-009 edge Offline: the failed line, the offline line, and Save aria-disabled by the offline line only', () => {
    const h = view({ d: { ok: false }, online: false });
    expect(tag(h, 'upload-repeat-failed')).not.toBeNull(); expect(tag(h, 'upload-offline-reason')).not.toBeNull(); expect(saveOff(h)).toBe(true); ABSENT(h, ['upload-save-reason']);
  });
  it('STORY-009 question 3 a re-check: upload-repeat-checking is a polite status reading "Checking for repeats...", no buttons, and Save report is aria-disabled while it runs', () => {
    const h = view({ d: { ok: false }, checking: true });
    expect(text(h, 'upload-repeat-checking')).toBe('Checking for repeats...'); expect(attr(tag(h, 'upload-repeat-checking'), 'role')).toBe('status');
    ABSENT(h, ['upload-repeat-skip', 'upload-repeat-save', 'upload-repeat-failed']); expect(saveOff(h)).toBe(true);
    const description = (attr(tag(h, 'upload-save'), 'aria-describedby') ?? '').split(/\s+/).map((id) => (id === 'upload-repeat-checking' ? text(h, 'upload-repeat-checking') : text(h, id))).join(' ');
    expect(description).toContain('Checking for repeats...');
  });
  it('STORY-009 edge Empty: no match: nothing of the warning is drawn, Save report is enabled with no reason and no repeat words anywhere', () => {
    const h = view({ d: { ok: true, matches: [] } });
    ABSENT(h, ['upload-repeat', 'upload-repeat-same', 'upload-repeat-failed', 'upload-repeat-checking', 'upload-repeat-skip', 'upload-repeat-save', 'upload-save-reason']); expect(saveOff(h)).toBe(false);
    expect(plain(h)).not.toMatch(/already saved|Skip|Checking for repeats|could not check/i);
  });
  it('STORY-009 edge: a screen with no check wired (no duplicates prop) is the S5-A8 screen unchanged', () => {
    const h = view({}); ABSENT(h, ['upload-repeat', 'upload-repeat-skip']); expect(saveOff(h)).toBe(false);
  });
  it('STORY-010 (S6-A1 owns it) the same-content warning is not drawn by S5-A9: upload-repeat-content is absent whatever the check found, and a real file match still shows upload-repeat', () => {
    for (const d of [same(), { ok: true, matches: [] } as Dup, { ok: false } as Dup]) expect(tag(view({ d }), 'upload-repeat-content')).toBeNull();
    expect(tag(view({ d: same() }), 'upload-repeat')).not.toBeNull();
  });
});

describe('STORY-009 Calm shows the same warning in plain words, with the same ids', () => {
  const c = view({ d: same({ profileId: 'asha' }), look: 'calm' });
  it('STORY-009 Calm: the same sentence, Skip as the large button and Save for Ravi Fixture anyway as the large text button, both with the Calm size class', () => {
    expect(text(c, 'upload-repeat-other')).toMatch(/This file is already saved for Asha Fixture \(14 Jun 2026\)\.$/);
    expect(attr(tag(c, 'upload-repeat-skip'), 'class')).toContain('btn-primary'); expect(attr(tag(c, 'upload-repeat-skip'), 'class')).toContain('upload-save--calm');
    expect(attr(tag(c, 'upload-repeat-save'), 'class')).toContain('upload-save--calm'); expect(attr(tag(c, 'upload-repeat-save'), 'class')).not.toContain('btn-primary');
  });
  it('STORY-009 Calm: position 7 of the Calm order: after the date line and the result lines, before the reason and Save report', () => {
    const order = ['upload-person-line', 'upload-date-line', 'upload-kept-pages', 'upload-repeat', 'upload-repeat-skip', 'upload-repeat-save', 'upload-save-reason', 'upload-save', 'upload-cancel'].map((id) => index(c, id));
    expect(order.every((i) => i >= 0), 'every part is drawn').toBe(true); expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('STORY-009 Calm: Save report is aria-disabled with the same reason; Calm has no other repeat control', () => {
    expect(saveOff(c)).toBe(true); expect(text(c, 'upload-save-reason')).toBe('Choose Skip or Save anyway above.'); expect(warning(c)!.match(/<button\b/g)).toHaveLength(2);
  });
});

describe('STORY-009 privacy and text: the warning is built from a display name and a date only', () => {
  const canary = { hash: 'c0ffee'.repeat(10) + 'abcd', id: 'doc-CANARY-7f3a', file: 'CANARY-report-final.pdf', lab: 'CANARY Lab Name' };
  it('STORY-009 text: a person named with markup renders as text, never as an element', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const h = view({ d: same({ profileId: 'evil' }), plist: [...people, { id: 'evil', name: evil }] });
    expect(h).not.toContain('<img src=x'); expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;'); expect(text(h, 'upload-repeat-other')).toContain(evil);
  });
  it('STORY-009 privacy: a document id, a hash, a file name or a lab in the answer is never drawn', () => {
    const h = view({ d: { ok: true, matches: [row({ documentId: canary.id, sha256: canary.hash, source_sha256: canary.hash, fileName: canary.file, lab: canary.lab })] } });
    for (const v of Object.values(canary)) expect(h.includes(v), 'a field of the answer reached the markup').toBe(false);
  });
  it('STORY-009 privacy: no person id is drawn either (the people list gives names; ids stay in code)', () => {
    expect(warning(view({ d: same({ profileId: 'asha' }) }))).not.toMatch(/\basha\b(?! Fixture)/);
  });
});

describe('STORY-009 copy keys: every words of the warning is in the English catalogue, and none is typed in the screens', () => {
  it('STORY-009 copy: the keys of the contract exist as text under upload.repeat', () => {
    for (const k of ['same', 'sameAdded', 'other', 'trash', 'content', 'failed', 'checking', 'skip', 'saveAnyway', 'saveFor', 'reason', 'skipped', 'family']) expect(typeof lookup(`upload.repeat.${k}`), `upload.repeat.${k}`).toBe('string');
  });
  it('STORY-009 copy: the English words of the contract are the catalogue\'s words (a changed sentence needs the qa-lead)', () => {
    expect(lookup('upload.repeat.skip')).toBe('Skip'); expect(lookup('upload.repeat.saveAnyway')).toBe('Save anyway'); expect(lookup('upload.repeat.reason')).toBe('Choose Skip or Save anyway above.');
    expect(lookup('upload.repeat.failed')).toBe('We could not check for repeats. You can still save.'); expect(lookup('upload.repeat.skipped')).toBe('Skipped. Nothing was added.'); expect(lookup('upload.repeat.checking')).toBe('Checking for repeats...');
    expect(lookup('upload.repeat.family')).toBe('This file is already saved in your family.');
    expect(lookup('upload.repeat.content')).toBe('A report from {{lab}} on {{date}} with the same values is already saved.');
  });
  it('STORY-009 copy: the screens carry no literal English of the warning', () => {
    for (const f of ['RepeatWarning.tsx', 'UploadReview.tsx', 'UploadHost.tsx']) {
      const src = readFileSync(join(ROOT, 'apps/web/src/upload', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, ''); // code only: comments may quote the words
      for (const phrase of ['already saved', 'Save anyway', 'Skipped.', 'could not check', 'Checking for repeats', 'deleted permanently']) expect(src.includes(phrase), `${f} has the words "${phrase}"`).toBe(false);
    }
  });
});
