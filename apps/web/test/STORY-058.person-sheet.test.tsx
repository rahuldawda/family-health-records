// STORY-058 (S5-B4, web unit): the "Whose reports?" sheet, the person button and the two short messages, as markup. Plan: docs/testing/s5/S5-B4.md (PC-1 to 4, 6 to 9, 12, 14 markup). Ids and words: docs/design/contracts/S5-B4.md.
// The screen shows exactly the people it is given (the server decides who is listed): it adds none and removes none.
// Components under test (proposed by the qa-lead; tell the qa-lead before renaming), all exported from apps/web/src/person/PersonSheet.tsx:
//   <PersonSheet people selectedId everyone showEveryone status offline onPick onClose onRetry />   people: { id, name, age, isYou?, waiting?, withdrawn? }[]; status: 'ready' | 'loading' | 'error'
//   <WhoseButton name isYou everyone expanded onOpen />      text "Showing: <name> (you)" or "Showing: Everyone"
//   <WhoseGone onDismiss />   <WhoseNotSaved />
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { PersonSheet, WhoseButton, WhoseGone, WhoseNotSaved } from '../src/person/PersonSheet.tsx';
import { all, allById, byId, idsOf, isDisabled, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const P = {
  O: { id: 'p-o', name: 'Olive Owner', age: 51 },
  C: { id: 'p-c', name: 'Carol Caregiver', age: 46 },
  M: { id: 'p-m', name: 'Mina Member', age: 41, isYou: true },
  V: { id: 'p-v', name: 'Vik Viewer', age: 36 },
  X: { id: 'p-x', name: 'Xavier Xtra', age: 76 },
  Y: { id: 'p-y', name: 'Yara Yonder', age: 74, withdrawn: true },
  K: { id: 'p-k', name: 'Kiran Kid', age: 10, waiting: true },
  K2: { id: 'p-k2', name: 'Kavi Kid', age: 8 },
};
const visibleSet = [P.M, P.O, P.C, P.V, P.X, P.K2];
const sheet = (o: Record<string, unknown> = {}) =>
  render(<PersonSheet people={visibleSet} selectedId="p-m" everyone={false} showEveryone={false} status="ready" offline={false} onPick={noop} onClose={noop} onRetry={noop} {...o} />);
const rowsOf = (html: string) => all(html, (e) => /^whose-row-(?!everyone$)/.test(e.attrs['data-testid'] ?? '')).map((e) => e.attrs['data-testid']!.replace('whose-row-', ''));

describe('STORY-058 the sheet lists exactly what it is given', () => {
  it('STORY-058 a member sees exactly the visible set, own person first with (you), and no chip', () => {
    const html = sheet();
    expect(rowsOf(html)).toEqual(['p-m', 'p-o', 'p-c', 'p-v', 'p-x', 'p-k2']);
    expect(text(byId(html, 'whose-row-p-m'))).toContain('(you)');
    expect(idsOf(html).filter((i) => /^whose-(waiting|withdrawn)-/.test(i))).toEqual([]);
    expect(pageText(html)).not.toContain('Waiting for the owner to approve');
  });
  it('STORY-058 each row has the full name and the age', () => {
    const html = sheet();
    expect(text(byId(html, 'whose-row-p-o'))).toContain('Olive Owner');
    expect(text(byId(html, 'whose-row-p-o'))).toMatch(/\b51\b/);
  });
  it.each(['owner', 'caregiver'] as const)('STORY-058 for the %s the waiting child and the withdrawn adult are listed with their chips and cannot be chosen', () => {
    const html = sheet({ people: [...visibleSet, P.Y, P.K] });
    expect(rowsOf(html).sort()).toEqual(['p-c', 'p-k', 'p-k2', 'p-m', 'p-o', 'p-v', 'p-x', 'p-y'].sort());
    expect(text(byId(html, 'whose-waiting-p-k'))).toBe('Waiting for the owner to approve');
    expect(text(byId(html, 'whose-withdrawn-p-y')).length).toBeGreaterThan(0);
    for (const id of ['p-k', 'p-y']) expect(isDisabled(byId(html, `whose-row-${id}`)), id).toBe(true);
    for (const id of ['p-m', 'p-o', 'p-x']) expect(isDisabled(byId(html, `whose-row-${id}`)), id).toBe(false);
    expect(allById(html, 'whose-waiting-p-k')).toHaveLength(1);
  });
  it('STORY-058 the sheet has no search field and holds fifteen rows when it is given fifteen', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ id: `p-${i}`, name: `Person ${i}`, age: 20 + i, isYou: i === 0 }));
    const html = sheet({ people: many, selectedId: 'p-0' });
    expect(rowsOf(html)).toHaveLength(15);
    expect(all(html, (e) => e.tag === 'input')).toHaveLength(0);
  });
  it('STORY-058 no name that was not given appears', () => {
    expect(pageText(sheet())).not.toMatch(/Max Member|Ola Owner|CANARY/);
  });
});

describe('STORY-058 the title, close and the selected row', () => {
  it('STORY-058 the dialog is labelled, has the title "Whose reports?" and a Close button', () => {
    const html = sheet();
    expect(byId(html, 'whose-sheet')!.attrs.role).toBe('dialog');
    expect(byId(html, 'whose-sheet')!.attrs['aria-modal']).toBe('true');
    expect(text(byId(html, 'whose-title'))).toBe('Whose reports?');
    expect(text(byId(html, 'whose-close'))).toBe('Close');
    expect(byId(html, 'whose-sheet')!.attrs['aria-labelledby']).toBeTruthy();
  });
  it('STORY-058 exactly one row is selected: a check, the word "Selected" and aria-current', () => {
    const html = sheet({ selectedId: 'p-x' });
    const marks = all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('whose-selected-'));
    expect(marks.map((m) => m.attrs['data-testid'])).toEqual(['whose-selected-p-x']);
    expect(text(marks[0]!)).toContain('Selected');
    expect(byId(html, 'whose-row-p-x')!.attrs['aria-current']).toBe('true');
    expect(all(html, (e) => e.attrs['aria-current'] === 'true')).toHaveLength(1);
  });
  it('STORY-058 the selected word is text, not only an icon or a colour', () => {
    expect(pageText(sheet())).toContain('Selected');
  });
});

describe('STORY-058 Everyone belongs to Reports only', () => {
  it('STORY-058 without showEveryone there is no Everyone row, and no id of it', () => {
    const html = sheet();
    expect(byId(html, 'whose-row-everyone')).toBeNull();
    expect(pageText(html)).not.toContain('Everyone');
  });
  it('STORY-058 with showEveryone it is the first row, before the people, with its name only', () => {
    const html = sheet({ showEveryone: true });
    const order = all(html, (e) => /^whose-row-/.test(e.attrs['data-testid'] ?? '')).map((e) => e.attrs['data-testid']);
    expect(order[0]).toBe('whose-row-everyone');
    expect(text(byId(html, 'whose-row-everyone'))).toContain('Everyone');
    expect(pageText(html)).not.toContain('newest first');
  });
  it('STORY-058 when Everyone is chosen only its row is selected', () => {
    const html = sheet({ showEveryone: true, everyone: true, selectedId: null });
    expect(all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('whose-selected-')).map((e) => e.attrs['data-testid'])).toEqual(['whose-selected-everyone']);
  });
});

describe('STORY-058 the states of the sheet', () => {
  it('STORY-058 loading: the sheet is there, "Loading people..." replaces the list and no list is rendered with it', () => {
    const html = sheet({ status: 'loading', people: [] });
    expect(byId(html, 'whose-sheet')).not.toBeNull();
    expect(text(byId(html, 'whose-loading'))).toBe('Loading people...');
    expect(byId(html, 'whose-list')).toBeNull();
    expect(byId(html, 'whose-error')).toBeNull();
    expect(byId(html, 'whose-close')).not.toBeNull();
  });
  it('STORY-058 ready: the list is rendered and neither loading nor error is', () => {
    const html = sheet();
    expect(byId(html, 'whose-list')).not.toBeNull();
    expect(byId(html, 'whose-loading')).toBeNull();
    expect(byId(html, 'whose-error')).toBeNull();
  });
  it('STORY-058 error: an alert with the words and a Try again button; no list', () => {
    const html = sheet({ status: 'error', people: [] });
    expect(byId(html, 'whose-error')!.attrs.role).toBe('alert');
    expect(text(byId(html, 'whose-error'))).toContain('This did not load.');
    expect(text(byId(html, 'whose-retry'))).toBe('Try again');
    expect(byId(html, 'whose-list')).toBeNull();
  });
  it('STORY-058 offline: the list stays readable, the selected row stays selectable, every other row is aria-disabled with the reason "Needs a connection" shown as text', () => {
    const html = sheet({ offline: true, showEveryone: true });
    expect(byId(html, 'whose-list')).not.toBeNull();
    expect(isDisabled(byId(html, 'whose-row-p-m'))).toBe(false);
    for (const id of ['p-o', 'p-c', 'p-v', 'p-x', 'p-k2', 'everyone']) {
      expect(isDisabled(byId(html, `whose-row-${id}`)), id).toBe(true);
      expect(text(byId(html, `whose-offline-reason-${id}`)), id).toBe('Needs a connection');
    }
    expect(byId(html, 'whose-offline-reason-p-m')).toBeNull();
  });
  it('STORY-058 online: no row is disabled by the connection and no reason is shown', () => {
    const html = sheet();
    expect(idsOf(html).filter((i) => i.startsWith('whose-offline-reason-'))).toEqual([]);
    for (const id of ['p-m', 'p-o', 'p-c', 'p-v', 'p-x', 'p-k2']) expect(isDisabled(byId(html, `whose-row-${id}`)), id).toBe(false);
  });
});

describe('STORY-058 the person button', () => {
  const button = (o: Record<string, unknown> = {}) => render(<WhoseButton name="Mina Member" isYou everyone={false} expanded={false} onOpen={noop} {...o} />);
  it('STORY-058 it shows "<name> (you)" for the own person and "<name>" for another, and is spoken "Showing: ..."', () => {
    expect(text(byId(button(), 'whose-name'))).toBe('Mina Member (you)'); expect(byId(button(), 'whose-button')!.attrs['aria-label']).toBe('Showing: Mina Member (you)');
    const other = button({ name: 'Xavier Xtra', isYou: false });
    expect(text(byId(other, 'whose-name'))).toBe('Xavier Xtra'); expect(byId(other, 'whose-button')!.attrs['aria-label']).toBe('Showing: Xavier Xtra');
  });
  it('STORY-058 on Reports with Everyone it shows "Everyone" and is spoken "Showing: Everyone"', () => {
    const html = button({ everyone: true });
    expect(text(byId(html, 'whose-name'))).toBe('Everyone'); expect(byId(html, 'whose-button')!.attrs['aria-label']).toBe('Showing: Everyone');
  });
  it('STORY-058 it is a button whose expanded state is set while the sheet is open', () => {
    expect(byId(button({ expanded: true }), 'whose-button')!.attrs['aria-expanded']).toBe('true');
    expect(byId(button({ expanded: false }), 'whose-button')!.attrs['aria-expanded']).toBe('false');
    expect(byId(button(), 'whose-button')!.tag).toBe('button');
  });
  it('STORY-058 a long name wraps: no nowrap, ellipsis or clamp in the inline style', () => {
    const style = byId(button({ name: 'A Very Long Full Name That Keeps Going Beyond One Line' }), 'whose-button')!.attrs.style ?? '';
    expect(style).not.toMatch(/nowrap|ellipsis|line-clamp|overflow:\s*hidden/);
  });
});

describe('STORY-058 the short messages', () => {
  it('STORY-058 "person gone" is one nameless string: a status with a Dismiss text button, no placeholder, no name', () => {
    const html = render(<WhoseGone onDismiss={noop} />);
    expect(byId(html, 'whose-gone')!.attrs.role).toBe('status');
    expect(text(byId(html, 'whose-gone'))).toContain('This person is not available any more. Showing you.');
    expect(pageText(html)).not.toMatch(/\{\{|undefined|CANARY/);
    expect(text(byId(html, 'whose-gone-dismiss'))).toBe('Dismiss');
    expect(byId(html, 'whose-gone-dismiss')!.tag).toBe('button');
  });
  it('STORY-058 "person gone" gives no reason: no word about consent, hiding, leaving or removing', () => {
    expect(pageText(render(<WhoseGone onDismiss={noop} />))).not.toMatch(/consent|hidden|withdrawn|left|removed/i);
  });
  it('STORY-058 "not saved" is a status line with the words', () => {
    const html = render(<WhoseNotSaved />);
    expect(byId(html, 'whose-not-saved')!.attrs.role).toBe('status');
    expect(text(byId(html, 'whose-not-saved'))).toBe('We could not remember your choice.');
  });
  it('STORY-058 the live regions: loading, error, not saved and gone are announced', () => {
    const live = (html: string, id: string) => { const a = byId(html, id)!.attrs; return a['aria-live'] ?? a.role; };
    expect(live(sheet({ status: 'loading', people: [] }), 'whose-loading')).toMatch(/status|polite/);
    expect(live(sheet({ status: 'error', people: [] }), 'whose-error')).toMatch(/alert|assertive/);
    expect(live(render(<WhoseNotSaved />), 'whose-not-saved')).toMatch(/status|polite/);
    expect(live(render(<WhoseGone onDismiss={noop} />), 'whose-gone')).toMatch(/status|polite/);
  });
  it('STORY-058 inside an outer live region (the Trends tab, S5-B7) the two messages take `live={false}`: no role and no aria-live of their own, so nothing is announced twice; text and ids are unchanged', () => {
    const gone = render(<WhoseGone onDismiss={noop} live={false} />);
    const saved = render(<WhoseNotSaved live={false} />);
    for (const [html, id] of [[gone, 'whose-gone'], [saved, 'whose-not-saved']] as const) {
      expect(byId(html, id), `${id} is still rendered`).not.toBeNull();
      expect(byId(html, id)!.attrs.role, `${id} has no role`).toBeUndefined();
      expect(byId(html, id)!.attrs['aria-live'], `${id} has no aria-live`).toBeUndefined();
    }
    expect(text(byId(gone, 'whose-gone'))).toContain('This person is not available any more. Showing you.');
    expect(text(byId(gone, 'whose-gone-dismiss'))).toBe('Dismiss');
    expect(text(byId(saved, 'whose-not-saved'))).toBe('We could not remember your choice.');
  });
});

describe('STORY-058 the words come from the catalogue', () => {
  it('STORY-058 under the pseudo-locale en-XA no plain English word of the sheet is left', () => {
    const html = render(<PersonSheet people={[P.M, P.O]} selectedId="p-m" everyone={false} showEveryone status="ready" offline onPick={noop} onClose={noop} onRetry={noop} />, 'en-XA');
    const plain = pageText(html).replace(/Mina Member|Olive Owner/g, ' ').split(/[^A-Za-z\u00C0-\u024F]+/).filter((w) => /^[A-Za-z]{3,}$/.test(w));
    expect(plain).toEqual([]);
  });
});
