// STORY-122: each page says a thing once. The screens whose words repeated, had no singular, or had a hole where a name should be. Made-up people only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { buildFamily, createReview, type PersonChoiceController, type ReviewApi, type ReviewState } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ChildApprovalDialog } = await import('../src/ChildApprovalDialog.tsx');
const { FamilyScreen } = await import('../src/FamilyScreen.tsx');
const { InviteOnlyScreen } = await import('../src/InviteOnlyScreen.tsx');
const { LeaveScreen } = await import('../src/LeaveScreen.tsx');
const { PersonScreen } = await import('../src/PersonScreen.tsx');
const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');
const { cacheCounts, clearReviewAccess, setReviewAccess } = await import('../src/review/access.ts');
const { ReviewCard } = await import('../src/review/ReviewCard.tsx');
const { ValuesToCheck } = await import('../src/review/ValuesToCheck.tsx');
const { progressLine } = await import('../src/review/words.ts');
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { TrendsTab } = await import('../src/trends/TrendsTab.tsx');
const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { UploadSaved } = await import('../src/upload/UploadSaved.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
/** Every word on the screen, in order. */
const screenText = (el: React.ReactElement) => pageText(render(el)).replace(/\s+/g, ' ').trim();

/** A family with a child waiting for the owner, added by `managedBy`. Removing that member from the family sets managed_by to null (app.move_member_to_new_group). */
const familyWithChild = (managedBy: string | null) => buildFamily({
  memberships: [{ account_id: 'a-owner', group_id: 'g', role: 'owner', own_profile_id: 'p-owner' }, { account_id: 'a-carol', group_id: 'g', role: 'caregiver', own_profile_id: 'p-carol' }],
  profiles: [
    { id: 'p-owner', full_name: 'Asha Synthetic', date_of_birth: '1980-01-01', account_id: 'a-owner', managed_by: null, approved_at: '2026-01-01' },
    { id: 'p-carol', full_name: 'Carol Caregiver', date_of_birth: '1981-01-01', account_id: 'a-carol', managed_by: null, approved_at: '2026-01-01' },
    { id: 'p-kid', full_name: 'Kiran Kid', date_of_birth: '2017-01-01', account_id: null, managed_by: managedBy, approved_at: null },
  ],
}, 'a-owner', '2027-01-01')!;

describe('STORY-122 AC2 approving a child whose "added by" is not known', () => {
  const dialog = (managedBy: string | null) => {
    const f = familyWithChild(managedBy);
    expect(f.people.find((x) => x.id === 'p-kid')?.waiting).toBe(true);
    return render(<ChildApprovalDialog name="Kiran Kid" age={10} addedBy={f.addedByName('p-kid')} onApprove={noop} onDecline={noop} onConfirmDecline={noop} onCancel={noop} />);
  };
  it('STORY-122 AC2 the adult who added the child was removed: no "Added by" line at all', () => {
    expect(byId(dialog(null), 'approval-by')).toBeNull();
  });
  it('STORY-122 AC2 the adult is in the family: the line says who', () => {
    expect(text(byId(dialog('a-carol'), 'approval-by'))).toBe('Added by Carol Caregiver');
  });
  const decline = (addedBy: string) => text(byId(render(<ChildApprovalDialog name="Kiran Kid" age={10} addedBy={addedBy} confirming onApprove={noop} onDecline={noop} onConfirmDecline={noop} onCancel={noop} />), 'approval-confirm-text'));
  it('STORY-122 AC2 declining: who will not be told is said only when there is a name to say', () => {
    expect(decline('Carol Caregiver')).toMatch(/ Carol will not be told\.$/);
    const nobody = decline('');
    expect(nobody).toContain('Kiran Kid');
    expect(nobody).not.toContain('told');
    expect(nobody).toBe(nobody.trim());
  });
});

const report = { id: 'd1', type: 'lab_report', documentDate: '2026-06-14' as string | null, lab: 'Example Diagnostics Lab', doctor: null, personName: 'Asha', adder: { kind: 'you' as const }, addedOn: '2026-06-15', pages: 3, removedPages: 2, labels: [] as string[], handwritten: false, values: { read: 4, checked: 4, waiting: 0 } };
describe('STORY-122 AC4 the report page says the person, the type and the date once', () => {
  const page = (o: Partial<typeof report> = {}) => screenText(<ReportScreen report={{ ...report, ...o }} onBack={noop} onRetry={noop} />);
  it('STORY-122 AC4 with a date: the title has the type and the date, and "Added by" has neither the person nor the word "for"', () => {
    const s = page();
    expect(s.split('Lab report')).toHaveLength(2);
    expect(s.split('14 Jun 2026')).toHaveLength(2);
    expect(s.split('Asha')).toHaveLength(2);
    expect(s).not.toContain('Date of report');
    expect(s).toContain('Added by you on 15 Jun 2026');
    expect(s).toContain('2 blank pages removed'); // OD-013
  });
  it('STORY-122 AC4 with no date: the page says that it was not found', () => {
    expect(page({ documentDate: null })).toContain('Date of report: not found');
  });
});

const upload = { kind: 'made_smaller' as const, beforeBytes: 400_000, afterBytes: 300_000, keptPages: 3, removedPages: 0, hasText: true };
const review = (r: Record<string, unknown>) => screenText(<UploadReview person="Asha" result={{ ...upload, ...r }} online saving={false} failed={false} onSave={noop} onCancel={noop} />);
describe('STORY-122 AC5 "Check before saving"', () => {
  it.each([[1, 1, '1 page kept, 1 blank page removed.'], [1, 2, '1 page kept, 2 blank pages removed.'], [3, 1, '3 pages kept, 1 blank page removed.'], [3, 0, '3 pages kept.'], [1, 0, '1 page kept.']])('STORY-122 AC5 %i kept and %i removed: one line', (keptPages, removedPages, line) => {
    expect(review({ keptPages, removedPages })).toContain(line);
  });
  it('STORY-122 AC5 a size is said only when the file got smaller; a photo says only that it is not read yet', () => {
    expect(review({})).toContain('Made smaller: 400 KB to 300 KB.');
    expect(review({ kind: 'same_size' })).not.toMatch(/ KB|size/i);
    const photo = review({ kind: 'photo', keptPages: 1, hasText: false });
    expect(photo).toContain('The app cannot read photos yet.');
    expect(photo).not.toMatch(/ KB|original size/i);
  });
});

describe('STORY-122 AC6 "Saved"', () => {
  // the sentences are Calm's; Standard says only how many there are to check (STORY-132.fewer-words.test.tsx)
  const saved = (values: Record<string, unknown>, personName: string | undefined = 'Asha') => screenText(<UploadSaved look="calm" result={{ ...upload, values: { state: 'saved', count: 3, toCheck: 3, unreadPages: 0, unreadRows: 0, dated: true, ...values } } as never} personName={personName} onDone={noop} />);
  it('STORY-122 AC6 the title says whose reports; with no name it says "Saved"', () => {
    expect(saved({})).toContain("Saved to Asha's reports");
    const s = saved({}, '');
    expect(s).toContain('Saved');
    expect(s).not.toContain('Saved to');
  });
  it('STORY-122 AC6 every value waits: one sentence, for one value, for more, and with no promise when a value may not fit on a chart', () => {
    expect(saved({})).toContain('The app read 3 values. Check them to see them in Trends.');
    expect(saved({ count: 1, toCheck: 1 })).toContain('The app read 1 value. Check it to see it in Trends.');
    expect(saved({ undrawable: true })).toContain('The app read 3 values. After they are checked, they show in Trends if the app can put them on a chart.');
    expect(saved({ count: 1, toCheck: 1, undrawable: true })).toContain('The app read 1 value. After it is checked, it shows in Trends if the app can put it on a chart.');
    expect(saved({})).not.toContain('waiting to be checked');
  });
  it('STORY-122 AC6 no date, or only some wait: the sentences stay as they were, because each says something else', () => {
    expect(saved({ dated: false })).toContain('3 values are waiting to be checked.');
    expect(saved({ toCheck: 1 })).toContain('1 value is waiting to be checked.');
  });
});

describe('STORY-122 AC7 "Values to check"', () => {
  const t = createI18n({ locale: 'en-IN' }).instance.t as never;
  it('STORY-122 AC7 the progress is "1 of 2"; how many wait in other reports is not said', () => {
    expect(progressLine(t, { n: 1, total: 2 })).toBe('1 of 2');
  });
  it('STORY-122 AC7 the next report is named without its number of values', () => {
    const i = createI18n({ locale: 'en-IN' });
    expect(i.t('review.rest.next', { report: 'Lab report, 3 May 2026' })).toBe('Next: Lab report, 3 May 2026');
  });
});

describe('STORY-122 AC7 "Values to check" says its number once, in the title', () => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const value = (i: number, status: string) => ({ id: `v${i}`, documentId: 'd1', profileId: 'p', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'x', markerCode: 'LDL_C', valueOriginal: '1', unitOriginal: 'mg/dL', valueNormalised: 1, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status });
  const page = async (waiting: number, checked: number, o: Partial<ReviewState> = {}) => {
    const values = Array.from({ length: waiting + checked }, (_, i) => value(i, i < checked ? 'confirmed' : 'pending'));
    const api = { load: async () => ({ ok: true, values, docs: [{ id: 'd1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }] }) };
    const store = createReview({ api: api as unknown as ReviewApi, token: async () => `${b64({ alg: 'none' })}.${b64({ sub: 'acct-1' })}.sig`, durationMs: () => 15000, startTimer: () => 0, clearTimer: noop });
    await store.load('p');
    return render(<ValuesToCheck state={{ ...store.state(), ...o }} store={store} personName="Asha" forName="Asha" canAnswer online onBack={noop} onDone={noop} onSeeTrends={noop} footer={null} />);
  };
  it('STORY-122 AC7 91 of 93 wait: the title has the number, the report row says how many are checked, and no other line repeats either', async () => {
    const html = await page(91, 2);
    expect(text(byId(html, 'review-title'))).toBe('91 values to check');
    expect(text(byId(html, 'review-report-d1'))).toContain('2 of 93 checked');
    expect(pageText(html).match(/91/g)).toHaveLength(1);
    expect(text(byId(html, 'review-start'))).toBe('Carry on checking');
  });
  it('STORY-122 AC7 one value waits: "1 value to check"', async () => {
    expect(text(byId(await page(1, 0), 'review-title'))).toBe('1 value to check');
  });
  it('STORY-122 AC7 loading, failed, offline and all done: the title has no number', async () => {
    for (const status of ['loading', 'error', 'offline'] as const) expect(text(byId(await page(3, 0, { status }), 'review-title')), status).toBe('Values to check');
    expect(text(byId(await page(0, 3), 'review-title'))).toBe('Values to check');
  });
});

describe('STORY-122 AC6 "Check it" for one value, "Check them" for more', () => {
  const both = (words: (count: number) => string) => { expect(words(1)).toBe('Check it'); expect(words(2)).toBe('Check them'); };
  it('STORY-122 AC6 "Saved"', () => {
    both((count) => text(byId(render(<UploadSaved look="calm" result={{ ...upload, values: { state: 'saved', count, toCheck: count, unreadPages: 0, unreadRows: 0, dated: true } } as never} personName="Asha" onDone={noop} onCheck={noop} />), 'upload-check-values')));
    expect([1, 2].map((count) => text(byId(render(<UploadSaved result={{ ...upload, values: { state: 'saved', count, toCheck: count, unreadPages: 0, unreadRows: 0, dated: true } } as never} personName="Asha" onDone={noop} onCheck={noop} />), 'upload-check-values')))).toEqual(['Check 1 value', 'Check 2 values']);
  });
  it('STORY-122 AC6 STORY-132 "Values to check" on Home: one row that says how many and leads there', () => {
    const state = { status: 'ready', people: [{ id: 'p', name: 'Asha', isYou: true }] };
    const choice = { subscribe: () => noop, state: () => state, resolve: () => ({ personId: 'p' }) } as unknown as PersonChoiceController;
    setReviewAccess({ role: 'owner', ownPersonId: 'p' });
    const words = (waiting: number) => { cacheCounts('p', { waiting, checked: 1 }); return text(byId(render(<ReviewCard look="standard" choice={choice} token={async () => null} online />), 'review-card-check')); };
    expect([words(1), words(2)]).toEqual(['1 value to check', '2 values to check']);
    clearReviewAccess();
  });
  it('STORY-122 AC6 STORY-132 what waits on Home and in Trends: one line that says how many and leads there; in Calm the panels with their button', () => {
    const counts = (words: (count: number) => string) => expect([words(1), words(2)]).toEqual(['1 value to check', '2 values to check']);
    counts((count) => text(byId(render(<SummaryRegion view={{ kind: 'waiting', count } as never} waiting={{ canConfirm: true, onCheck: noop }} />), 'summary-waiting-check')));
    counts((count) => text(byId(render(<TrendsTab calm={false} series={[]} query="" onQuery={noop} onOpenTest={noop} onOpenPreset={noop} onMore={noop} emptyKind="read" waiting={{ count, canConfirm: true, onCheck: noop } as never} />), 'trends-waiting-check')));
    both((count) => text(byId(render(<SummaryRegion look="calm" view={{ kind: 'waiting', count } as never} waiting={{ canConfirm: true, onCheck: noop }} />), 'summary-waiting-check')));
    both((count) => text(byId(render(<TrendsTab calm series={[]} query="" onQuery={noop} onOpenTest={noop} onOpenPreset={noop} onMore={noop} emptyKind="read" waiting={{ count, canConfirm: true, onCheck: noop } as never} />), 'trends-waiting-check')));
  });
});

describe('STORY-122 AC6 STORY-132 TalkBack: the two rows on "Check before saving"', () => {
  it('STORY-122 AC6 each row says what stands there, and then that a press changes it', () => {
    const html = render(<UploadReview person="Asha" result={upload} online saving={false} failed={false} onSave={noop} onCancel={noop} suggestions={{ type: 'lab_report', date: '2026-03-14', lab: '', doctor: '', namedId: null } as never} people={[{ id: 'a', name: 'Asha' }, { id: 'b', name: 'Bina' }]} personId="a" onlyId={null} today="2027-01-01" />);
    for (const [id, says, name] of [['upload-person-change', 'For Asha', 'Change person'], ['upload-type-change', 'Type, Lab report, Suggested', 'Change type']] as const) {
      expect(byId(html, id)?.attrs['aria-label'], id).toBe(says);
      expect(byId(html, id)?.attrs['aria-description'], id).toBe(name);
    }
  });
});

describe('STORY-122 AC9 "invite only" (Android)', () => {
  it('STORY-122 AC9 the button for a link says what it is for, so no line above it repeats it', () => {
    const s = screenText(<InviteOnlyScreen onBack={noop} onUseInvite={noop} />);
    expect(s.match(/I have an invite link/g)).toHaveLength(1);
    expect(s).not.toContain('Have a link?');
  });
});

describe('STORY-122 AC10 the family pages', () => {
  const family = (leaveRequests?: number | 'unknown') => screenText(<FamilyScreen role="owner" people={[{ id: 'a', name: 'Asha', age: 40, isYou: true, hasSignIn: true }]} leaveRequests={leaveRequests} onOpenPerson={noop} onApprove={noop} onAdd={noop} onInvite={noop} onRoles={noop} onRequests={noop} onLeave={noop} />);
  it('STORY-122 AC10 "Leave requests" is there only when someone asked', () => {
    for (const none of [undefined, 0]) { expect(family(none)).not.toContain('Leave requests'); }
    expect(family(1)).toMatch(/Leave requests\W*1/);
  });
  it('STORY-122 AC10 when they could not be read the row is there without a number', () => {
    expect(family('unknown')).toContain('Leave requests'); expect(family('unknown')).not.toMatch(/Leave requests\W*\d/);
  });
  const person = (relationship?: string) => screenText(<PersonScreen person={{ id: 'p', name: 'Nani', age: 74, relationship, hasLogin: false }} canWithdraw={false} canUndo={false} withdrawal={null} now="2027-01-01T00:00:00Z" onBack={noop} onWithdraw={noop} onUndo={noop} onRetry={noop} />);
  it('STORY-122 AC10 the relationship and the age are one line; not known, or "other": the age alone', () => {
    expect(person('grandparent')).toMatch(/Grandparent, age 74/);
    for (const r of [undefined, 'other']) { expect(person(r)).toContain('Age 74'); expect(person(r)).not.toMatch(/, age 74/i); }
  });
  it('STORY-122 AC10 the owner who wants to leave reads once what to do first', () => {
    const s = screenText(<LeaveScreen isOwner counts={{ goes: 0, stays: 0 }} status="form" onConfirm={noop} onCancel={noop} onTransfer={noop} onCancelRequest={noop} />);
    expect(s).toContain('You are the owner. Make someone else the owner first.');
    expect(s.match(/owner first/g)).toHaveLength(1);
  });
});
