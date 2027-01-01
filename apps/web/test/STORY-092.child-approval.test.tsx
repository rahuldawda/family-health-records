// STORY-092 AC1 (FS-4 screen), AC7, AC9, AC12 (UI, web): the parental consent screen C10 with its two ticks, and the owner's approval dialog with the confirmed
// Decline. Server render. Contract: docs/testing/SLICE3_ACCEPTANCE.md section 6; copy: docs/design/web/family-setup.md FS-3/FS-4 and
// docs/design/mobile/family-setup.md FS-4; text: docs/compliance/consent-texts/parental-fab506db.md (every entry, in file order, name filled in).
//   ChildConsentScreen  apps/web/src/ChildConsentScreen.tsx  { childName, parentTicked?, agreeTicked?, notParent?, status?: 'idle'|'saving'|'failed', online?,
//                         onTickParent, onTickAgree, onAgree, onCancel, onOk }
//   ChildApprovalDialog apps/web/src/ChildApprovalDialog.tsx { name, age, addedBy ('Carol Caregiver'), confirming?, status?: 'idle'|'approving'|'declining'|'failed',
//                         result?: 'declined' | null, online?, onApprove, onDecline, onConfirmDecline, onCancel }
// Ids: child-title (the h1), child-text, child-tick-parent, child-tick-agree, child-agree, child-reason, child-cancel, child-banner, child-notparent,
//      child-notparent-ok; approval-name, approval-age, approval-by, approval-approve, approval-decline, approval-confirm-text, approval-confirm-yes,
//      approval-confirm-cancel, approval-banner, approval-reason, approval-snackbar.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ChildApprovalDialog } from '../src/ChildApprovalDialog.tsx';
import { ChildConsentScreen } from '../src/ChildConsentScreen.tsx';
import { consentEntries } from './helpers/consent-text.ts';
import { all, byId, isDisabled, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const fs4 = (o: Record<string, unknown> = {}) => render(<ChildConsentScreen childName="Kiran Kid" onTickParent={noop} onTickAgree={noop} onAgree={noop} onCancel={noop} onOk={noop} {...o} />);
const dialog = (o: Record<string, unknown> = {}) => render(<ChildApprovalDialog name="Kiran Kid" age={10} addedBy="Carol Caregiver" onApprove={noop} onDecline={noop} onConfirmDecline={noop} onCancel={noop} {...o} />);
const entries = consentEntries('parental-fab506db', 'Kiran Kid');
const E = (k: string) => entries.find((e) => e.key === `consent.parental.${k}`)!.text;

describe('STORY-092 AC1 FS-4 shows the parental text, all of it, once', () => {
  it('STORY-092 FS-4 the h1 is the consent title "You are adding a child\'s profile" (consent.parental.title, fixed by the text hash)', () => {
    const html = fs4();
    expect(all(html, (e) => e.tag === 'h1')).toHaveLength(1);
    expect(text(byId(html, 'child-title'))).toBe(E('title'));
    expect(E('title')).toBe('You are adding a child\'s profile');
  });
  it('STORY-092 FS-4 the title is not repeated in the body', () => {
    expect(pageText(fs4()).split(E('title')).length - 1).toBe(1);
  });
  it('STORY-092 FS-4 every entry of the shipped text appears in file order with the child\'s name filled in: body, promise, withdraw, grievance', () => {
    const shown = text(byId(fs4(), 'child-text'));
    let at = 0;
    for (const k of ['body', 'promise', 'withdraw', 'grievance']) {
      const i = shown.indexOf(E(k), at);
      expect(i, `missing or out of order: ${k}`).toBeGreaterThanOrEqual(at);
      at = i + E(k).length;
    }
    expect(shown).not.toContain('{{');
  });
  it('STORY-092 FS-4 the file has exactly the entries this test expects (guard against a changed text)', () => {
    expect(entries.map((e) => e.key.replace('consent.parental.', ''))).toEqual(['title', 'body', 'promise', 'withdraw', 'grievance', 'tickParent', 'tickAgree', 'reason', 'notParent']);
  });
});

describe('STORY-092 AC1 the two ticks', () => {
  it('STORY-092 FS-4 two unticked rows "I am the parent or legal guardian" and "I agree"', () => {
    const html = fs4();
    expect(text(byId(html, 'child-tick-parent'))).toBe(E('tickParent'));
    expect(text(byId(html, 'child-tick-agree'))).toBe(E('tickAgree'));
    for (const id of ['child-tick-parent', 'child-tick-agree']) {
      const e = byId(html, id);
      expect(e?.attrs['aria-checked'] ?? (e?.attrs.checked !== undefined ? 'true' : 'false'), id).toBe('false');
    }
  });
  it('STORY-092 FS-4 the main button "I agree" is disabled until both are ticked, with the reason "Tick both boxes to continue"', () => {
    for (const o of [{}, { parentTicked: true }, { agreeTicked: true }]) {
      const html = fs4(o);
      expect(isDisabled(byId(html, 'child-agree')), JSON.stringify(o)).toBe(true);
      expect(text(byId(html, 'child-reason'))).toBe(E('reason'));
    }
    const both = fs4({ parentTicked: true, agreeTicked: true });
    expect(isDisabled(byId(both, 'child-agree'))).toBe(false);
    expect(byId(both, 'child-reason')).toBeNull();
    expect(text(byId(both, 'child-agree'))).toBe('I agree');
  });
  it('STORY-092 AC12 "Cancel" is there, as a text button, and saves nothing (the screen has no other way to leave with a save)', () => {
    expect(text(byId(fs4(), 'child-cancel'))).toBe('Cancel');
    expect(all(fs4(), (e) => e.tag === 'button' && /save/i.test(text(e)))).toHaveLength(0);
  });
  it('STORY-092 AC12 a person who is not the parent presses Cancel and the page says "Ask Kiran Kid\'s parent or guardian to add them." with "OK"', () => {
    const html = fs4({ notParent: true });
    expect(text(byId(html, 'child-notparent'))).toBe(E('notParent'));
    expect(E('notParent')).toBe('Ask Kiran Kid\'s parent or guardian to add them.');
    expect(text(byId(html, 'child-notparent-ok'))).toBe('OK');
  });
  it('STORY-092 FS-4 states: "Saving..." and disabled while saving; "Nothing was saved. Try again." on failure; "Needs a connection" offline', () => {
    const both = { parentTicked: true, agreeTicked: true };
    expect(text(byId(fs4({ ...both, status: 'saving' }), 'child-agree'))).toBe('Saving...');
    expect(isDisabled(byId(fs4({ ...both, status: 'saving' }), 'child-agree'))).toBe(true);
    expect(byId(fs4({ ...both, status: 'failed' }), 'child-banner')?.attrs.role).toBe('alert');
    expect(text(byId(fs4({ ...both, online: false }), 'child-reason'))).toBe('Needs a connection');
    expect(isDisabled(byId(fs4({ ...both, online: false }), 'child-agree'))).toBe(true);
  });
});

describe('STORY-092 AC7 the owner approves a waiting child', () => {
  it('STORY-092 AC7 the dialog shows the child\'s name and age, who added it, and "Approve" and "Decline"', () => {
    const html = dialog();
    expect(text(byId(html, 'approval-name'))).toContain('Kiran Kid');
    expect(text(byId(html, 'approval-age'))).toMatch(/\b10\b/);
    expect(text(byId(html, 'approval-by'))).toContain('Carol Caregiver');
    expect(text(byId(html, 'approval-approve'))).toBe('Approve');
    expect(text(byId(html, 'approval-decline'))).toBe('Decline');
    expect(byId(html, 'approval-confirm-text')).toBeNull();
  });
  it('STORY-092 N9 working: "Approving..." or "Declining..." and the buttons are not usable', () => {
    const a = dialog({ status: 'approving' });
    expect(text(byId(a, 'approval-approve'))).toBe('Approving...');
    expect([byId(a, 'approval-approve'), byId(a, 'approval-decline')].map(isDisabled)).toEqual([true, true]);
    const d = dialog({ status: 'declining', confirming: true });
    expect(text(byId(d, 'approval-confirm-yes'))).toBe('Declining...');
    expect(isDisabled(byId(d, 'approval-confirm-yes'))).toBe(true);
  });
  it('STORY-092 N9 error: "Nothing was changed. Try again."; offline: both buttons disabled with "Needs a connection"', () => {
    expect(text(byId(dialog({ status: 'failed' }), 'approval-banner'))).toBe('Nothing was changed. Try again.');
    expect(byId(dialog({ status: 'failed' }), 'approval-banner')?.attrs.role).toBe('alert');
    const off = dialog({ online: false });
    expect([byId(off, 'approval-approve'), byId(off, 'approval-decline')].map(isDisabled)).toEqual([true, true]);
    expect(text(byId(off, 'approval-reason'))).toBe('Needs a connection');
  });
});

describe('STORY-092 AC9 Decline deletes everything and asks first', () => {
  const html = dialog({ confirming: true });
  it('STORY-092 AC9 the confirm says what is deleted and that this cannot be undone, and that the creator is not told', () => {
    const t = text(byId(html, 'approval-confirm-text'));
    expect(t).toContain('Decline and delete? Kiran Kid\'s profile and the parent\'s agreement will be deleted. This cannot be undone.');
    expect(t).toContain('Carol will not be told.');
    expect(text(byId(html, 'approval-confirm-yes'))).toBe('Decline and delete');
    expect(text(byId(html, 'approval-confirm-cancel'))).toBe('Cancel');
  });
  it('STORY-092 AC9 "Cancel" comes before "Decline and delete" (first focus on the safe choice)', () => {
    expect(html.indexOf('approval-confirm-cancel')).toBeLessThan(html.indexOf('approval-confirm-yes'));
  });
  it('STORY-092 AC9 the confirm is a dialog with a name for screen readers', () => {
    const d = all(html, (e) => e.attrs.role === 'dialog' || e.attrs.role === 'alertdialog' || e.tag === 'dialog')[0];
    expect(d).toBeTruthy();
    expect(d?.attrs['aria-labelledby'] ?? d?.attrs['aria-label']).toBeTruthy();
  });
  it('STORY-092 AC9 afterwards the snackbar says "Declined. The profile is deleted." and offers no Undo (the data is gone)', () => {
    const done = dialog({ result: 'declined' });
    expect(text(byId(done, 'approval-snackbar'))).toBe('Declined. The profile is deleted.');
    expect(pageText(done)).not.toMatch(/undo/i);
  });
  it('STORY-092 AC9 no message about the child is addressed to the creator: nothing like "did not approve" appears anywhere', () => {
    expect(pageText(dialog({ result: 'declined' })) + pageText(html)).not.toMatch(/did not approve|was not approved|rejected/i);
  });
});

describe('STORY-093 pseudo-locale', () => {
  it('STORY-092 the approval words are catalogue strings (the parental text itself is the versioned text and is checked against its file above)', () => {
    const t = pageText(render(<ChildApprovalDialog name="Kiran Kid" age={10} addedBy="Carol Caregiver" confirming onApprove={noop} onDecline={noop} onConfirmDecline={noop} onCancel={noop} />, 'en-XA'));
    for (const s of ['Decline and delete', 'This cannot be undone', 'will not be told']) expect(t, s).not.toContain(s);
  });
});
