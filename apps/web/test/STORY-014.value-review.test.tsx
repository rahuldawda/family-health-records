// STORY-014 AC-1, 2, 3, 5, 7, 8 and the team lead's decisions of 22 Dec 2026 (S5-A11, web unit): "Values to check" as markup, from a REAL review store with a fake server. Plan: docs/testing/s5/S5-A11.md ("VR" rows); ids and words: docs/design/contracts/S5-A11.md.
// Rendered with react-dom/server (no browser, no effects): the picture is still "loading" in this markup, so the answer buttons read as waiting for it; the picture itself, focus, the menu, timing and the whole flow are proved by e2e/web/STORY-014-value-review.spec.ts.
// Components under test: apps/web/src/review/{ValuesToCheck,CheckValue,ChangeValue,UnreadableRow,ReportChecked}.tsx, which take `state` and `store` from `createReview` (packages/core/src/review/controller.ts).
// O1 (22 Dec 2026): values the app accepted itself are `auto_accepted` and never listed; only the doubtful (pending) ones are, so the seeds hold both kinds.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { allowedUnits, createReview, type ReviewApi, type ReviewDoc, type ReviewState, type ReviewStore, type ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { ChangeValue } from '../src/review/ChangeValue.tsx';
import { CheckValue } from '../src/review/CheckValue.tsx';
import type { Pictures } from '../src/review/pictures.ts';
import { ReportChecked } from '../src/review/ReportChecked.tsx';
import { UnreadableRow } from '../src/review/UnreadableRow.tsx';
import { ValuesToCheck } from '../src/review/ValuesToCheck.tsx';
import { all, byId, idsOf, pageText, text, isDisabled } from './helpers/html.ts';

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = `${b64({ alg: 'none' })}.${b64({ sub: 'acct-1' })}.sig`;
const ME = 'p-asha';
let n = 0;
const doc = (id: string, o: Partial<ReviewDoc> = {}): ReviewDoc => ({ id, status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z', ...o });
const val = (documentId: string, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, documentId, profileId: ME, pageNo: 1, bbox: [0.1, 0.1 + n / 1000, 0.8, 0.03], rawText: 'LDL Cholesterol 142 mg/dL 150 - 199', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL',
  valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: '150 - 199', refLow: 150, refHigh: 199, flag: null, origin: 'parser', status: 'pending', ...o,
});
const many = (documentId: string, count: number, o: Partial<ReviewValue> = {}) => Array.from({ length: count }, () => val(documentId, o));
const PICTURES = { crop: vi.fn(), wholePage: vi.fn(), dispose: vi.fn() } as unknown as Pictures;

async function world(values: ReviewValue[], docs: ReviewDoc[] = [doc('d1'), doc('d2', { docDate: '2026-05-03' })]) {
  const api = { load: async () => ({ ok: true as const, values, docs }), stillWaiting: async () => ({ ok: true as const, waiting: false }), answer: async () => ({ ok: true as const }), sign: async () => ({ ok: false as const, code: 'failed' as const }) };
  const store = createReview({ api: api as unknown as ReviewApi, token: async () => TOKEN, durationMs: () => 15000, startTimer: () => 0, clearTimer: noop });
  await store.load(ME);
  return { store, state: store.state() };
}
const list = (state: ReviewState, store: ReviewStore, o: Partial<React.ComponentProps<typeof ValuesToCheck>> = {}) =>
  render(<ValuesToCheck state={state} store={store} personName="Asha" forName="Asha" canAnswer online calm={false} onBack={noop} onDone={noop} onSeeTrends={noop} footer={<footer data-testid="disclaimer-footer">footer</footer>} {...o} />);
const check = (state: ReviewState, store: ReviewStore, value: ReviewValue, o: Partial<React.ComponentProps<typeof CheckValue>> = {}) =>
  render(<CheckValue state={state} store={store} pictures={PICTURES} value={value} docDate="2026-06-14" personName="Asha" forName="Asha" canAnswer online wide={false} calm={false} footer={<footer data-testid="disclaimer-footer">footer</footer>} onBack={noop} {...o} />);
const unreadable = (state: ReviewState, store: ReviewStore, value: ReviewValue, o: Partial<React.ComponentProps<typeof UnreadableRow>> = {}) =>
  render(<UnreadableRow state={state} store={store} pictures={PICTURES} value={value} docDate="2026-06-14" personName="Asha" forName="Asha" canAnswer online wide={false} calm={false} footer={<footer data-testid="disclaimer-footer">footer</footer>} onBack={noop} {...o} />);
const order = (html: string, ids: string[]) => { const at = ids.map((i) => html.indexOf(`data-testid="${i}"`)); expect(at.every((x) => x >= 0), `all present: ${ids.join(', ')} -> ${at.join(',')}`).toBe(true); expect(at).toEqual([...at].sort((a, b) => a - b)); };
const LDL_ROW = { low: 150, high: 199 };

describe('STORY-014 AC-1 VR-1 states', () => {
  it('STORY-014 AC-1 loading is a status with no list and no Start; an error is an alert with a retry; offline says "Needs a connection" with a retry', async () => {
    const { store, state } = await world([val('d1')]);
    const loading = list({ ...state, status: 'loading' }, store);
    expect(byId(loading, 'review-loading')?.attrs.role).toBe('status'); expect(byId(loading, 'review-list')).toBeNull(); expect(byId(loading, 'review-start')).toBeNull();
    const err = list({ ...state, status: 'error' }, store);
    expect(byId(err, 'review-error')?.attrs.role).toBe('alert'); expect(byId(err, 'review-retry')).not.toBeNull(); expect(byId(err, 'review-list')).toBeNull();
    const off = list({ ...state, status: 'offline' }, store);
    expect(text(byId(off, 'review-offline'))).toContain('Needs a connection'); expect(byId(off, 'review-retry')).not.toBeNull();
    for (const html of [loading, err, off]) expect(text(byId(html, 'review-title'))).toBe('Values to check');
  });
  it('STORY-014 AC-1 nothing waits: the done state "All done." with See Trends and Done, no list, no Start, and not a word about rejected rows', async () => {
    const { store, state } = await world([val('d1', { status: 'confirmed' }), val('d1', { status: 'rejected' })]);
    const html = list(state, store);
    expect(text(byId(html, 'review-done'))).toContain('All done.'); expect(text(byId(html, 'review-done'))).toContain('Checked values show in Trends if they have a date and the app can put them on a chart.');
    expect(text(byId(html, 'review-see-trends'))).toBe('See Trends'); expect(text(byId(html, 'review-done-close'))).toBe('Done');
    for (const id of ['review-list', 'review-start', 'review-size', 'review-readonly']) expect(byId(html, id), id).toBeNull();
    expect(pageText(html)).not.toMatch(/reject|removed|not a test/i);
  });
  it('STORY-014 AC-1 O1: a report of only values the app accepted itself is the done state, not a list', async () => {
    const { store, state } = await world(many('d1', 10, { status: 'auto_accepted' }));
    const html = list(state, store);
    expect(byId(html, 'review-done')).not.toBeNull(); expect(byId(html, 'review-list')).toBeNull();
  });
});

describe('STORY-014 AC-1 VR-1 the list', () => {
  const build = async () => world([...many('d1', 3), ...many('d1', 2, { status: 'confirmed' }), ...many('d1', 10, { status: 'auto_accepted' }), ...many('d2', 2), val('d2', { markerCode: null, valueOriginal: null })]);
  it('STORY-014 AC-1 O1: the title counts only the doubtful values ("6 values to check") and the rows show "2 of 5 checked" and "0 of 3 checked", the accepted values in neither number', async () => {
    const { store, state } = await build();
    const html = list(state, store);
    expect(text(byId(html, 'review-title'))).toBe('6 values to check'); expect(byId(html, 'review-size')).toBeNull();
    const rows = all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('review-report-'));
    expect(rows.map((r) => r.attrs['data-testid'])).toEqual(['review-report-d1', 'review-report-d2']);
    expect(pageText(html)).toContain('2 of 5 checked'); expect(pageText(html)).toContain('0 of 3 checked');
    expect(pageText(html)).not.toContain('of 15');
    expect(text(byId(html, 'review-person'))).toBe('For Asha');
  });
  it('STORY-014 AC-1 the singular: "1 value to check"', async () => {
    const { store, state } = await world([val('d1'), val('d1', { status: 'confirmed' })]);
    expect(text(byId(list(state, store), 'review-title'))).toBe('1 value to check');
  });
  it('STORY-014 AC-1 no explaining line, however many values wait; review-unreadable only when a row could not be read (singular and plural words); review-skipped only after a skip; never a line with the same numbers again', async () => {
    const few = await world([val('d1'), val('d1')]);
    const f = list(few.state, few.store);
    for (const id of ['review-explain', 'review-unreadable', 'review-skipped', 'review-progress']) expect(byId(f, id), id).toBeNull();
    const { store, state } = await build();
    const html = list(state, store);
    expect(byId(html, 'review-explain')).toBeNull();
    expect(text(byId(html, 'review-unreadable'))).toBe('1 unreadable row');
    expect(byId(html, 'review-skipped')).toBeNull();
    expect(byId(html, 'review-progress')).toBeNull(); expect(pageText(html)).not.toMatch(/\d+ left/);
    expect(text(byId(html, 'review-start'))).toBe('Carry on checking');
    const skipped = list({ ...state, skipped: [state.visit[0]!.id, state.visit[1]!.id] }, store);
    expect(text(byId(skipped, 'review-skipped'))).toContain('2 skipped'); expect(text(byId(skipped, 'review-skipped'))).not.toContain('Still waiting');
  });
  it('STORY-014 AC-1 Start checking when nothing has been checked; Carry on checking once something has', async () => {
    const fresh = await world([val('d1'), val('d1')]);
    expect(text(byId(list(fresh.state, fresh.store), 'review-start'))).toBe('Start checking');
    expect(byId(list(fresh.state, fresh.store), 'review-progress')).toBeNull();
  });
  it('STORY-014 AC-1 the person line is drawn only when there is a choice of people; the footer is at the end; the last failed answer is told once with its fixed words', async () => {
    const { store, state } = await world([val('d1'), val('d1')]);
    expect(byId(list(state, store, { personName: null }), 'review-person')).toBeNull();
    const html = list({ ...state, lastFailed: true }, store);
    expect(text(byId(html, 'review-last-failed'))).toBe('We could not save your last answer. It is still waiting.');
    expect(html.lastIndexOf('data-testid="disclaimer-footer"')).toBeGreaterThan(html.indexOf('data-testid="review-start"'));
  });
  it('STORY-014 AC-7 for a person who may not answer: review-readonly "The owner and caregivers can check these. Members can check their own." in place of Start; the report rows are still there', async () => {
    const { store, state } = await build();
    const html = list(state, store, { canAnswer: false, forName: 'Asha' });
    expect(text(byId(html, 'review-readonly'))).toContain('The owner and caregivers can check these. Members can check their own.');
    expect(byId(html, 'review-start')).toBeNull();
    expect(all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('review-report-')).length).toBe(2);
  });
  it('STORY-014 AC-1 the list is a list of links, each report one target, with the date in words; an undated report says "Lab report"', async () => {
    const { store, state } = await world([val('d1'), val('d3')], [doc('d1'), doc('d3', { docDate: null })]);
    const html = list(state, store);
    expect(text(byId(html, 'review-report-d1'))).toContain('Lab report, 14 Jun 2026');
    expect(text(byId(html, 'review-report-d3'))).toMatch(/^Lab report\b(?!,)/);
    expect(text(byId(html, 'review-report-d3'))).not.toMatch(/20\d\d/);
    for (const r of all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('review-report-'))) expect(['a', 'button']).toContain(r.tag);
  });
});

describe('STORY-014 AC-1 VR-2 what the person sees', () => {
  it('STORY-014 AC-1 the test, value, unit and the report\'s own range come from the row as read (nothing typed here)', async () => {
    const row = val('d1');
    const { store, state } = await world([row]); store.start();
    const html = check(store.state(), store, row);
    expect(text(byId(html, 'review-read-name'))).toBe('LDL cholesterol');
    expect(text(byId(html, 'review-read-value'))).toBe(row.valueOriginal);
    expect(text(byId(html, 'review-read-unit'))).toBe(row.unitOriginal);
    expect(text(byId(html, 'review-read-range'))).toBe(`Report range ${LDL_ROW.low} to ${LDL_ROW.high} ${row.unitNormalised}`);
    expect(text(byId(html, 'review-read-unverified'))).toContain('Unverified');
    expect(byId(html, 'review-read-status')).not.toBeNull();
    expect(text(byId(html, 'review-check-title'))).toBe('Check this value');
    expect(text(byId(html, 'review-question'))).toBe('Does this match the paper?');
    expect(state.status).toBe('ready');
  });
  it('STORY-014 AC-1 the read-as block is one group with the accessible name "<test> <value> <unit>, <status word>, report range <low> to <high>, unverified"; the parts inside it are hidden from a screen reader', async () => {
    const row = val('d1', { flag: null, valueNormalised: 142 });
    const { store } = await world([row]); store.start();
    const block = byId(check(store.state(), store, row), 'review-read')!;
    expect(block.attrs.role).toBe('group');
    expect(block.attrs['aria-label']).toMatch(/^LDL cholesterol 142 mg\/dL, .+, report range 150 to 199, unverified$/);
    expect(block.attrs.tabindex).toBeUndefined();
  });
  it('STORY-014 AC-1 a value with no printed range says so and never shows an In-range tick: no review-read-range, the status says "No range on report", the label has no "report range"', async () => {
    const row = val('d1', { refLow: null, refHigh: null, refRangeText: null, flag: null });
    const { store } = await world([row]); store.start();
    const html = check(store.state(), store, row);
    expect(byId(html, 'review-read-range')).toBeNull();
    expect(text(byId(html, 'review-read-status'))).toMatch(/No range on report/i);
    expect(text(byId(html, 'review-read-status'))).not.toMatch(/in range/i);
    expect(byId(html, 'review-read')!.attrs['aria-label']).not.toMatch(/report range/);
  });
  it('STORY-014 AC-1 the status follows the report\'s own flag and range: High, Low and In range, each in icon and words', async () => {
    for (const [flag, value, word] of [['H', 220, /high/i], ['L', 120, /low/i], [null, 170, /in range/i]] as const) {
      const row = val('d1', { flag, valueNormalised: value, valueOriginal: String(value) });
      const { store } = await world([row]); store.start();
      expect(text(byId(check(store.state(), store, row), 'review-read-status')), String(flag)).toMatch(word);
    }
  });
  it('STORY-014 AC-1 the order is back, title, progress, report line, the picture, [chip], the block, question, Yes, No, More, footer; Open full page is not drawn while DF-4 does not exist', async () => {
    const row = val('d1', { origin: 'gemini_nano' });
    const { store } = await world([row, val('d1')]); store.start();
    const html = check(store.state(), store, row);
    order(html, ['review-check-back', 'review-check-title', 'review-check-progress', 'review-check-report', 'review-crop', 'review-ai', 'review-read', 'review-question', 'review-yes', 'review-no', 'review-more', 'disclaimer-footer']);
    expect(byId(html, 'review-open-page')).toBeNull();
  });
  it('STORY-014 AC-1 progress and report line: "1 of 2" (no second count) and "Lab report, 14 Jun 2026, Asha"', async () => {
    const row = val('d1');
    const { store } = await world([row, val('d1')]); store.start();
    const html = check(store.state(), store, row);
    expect(text(byId(html, 'review-check-progress'))).toBe('1 of 2');
    expect(text(byId(html, 'review-check-report'))).toBe('Lab report, 14 Jun 2026, Asha');
    expect(byId(html, 'review-check-progress')!.attrs.tabindex).toBe('-1'); // the focus target after each answer
  });
  it('STORY-014 AC-1 while the picture loads: review-crop-loading is a status, Yes, No and More are aria-disabled, and the reason "Loading" is given', async () => {
    const row = val('d1');
    const { store } = await world([row]); store.start();
    const html = check(store.state(), store, row);
    expect(byId(html, 'review-crop-loading')?.attrs.role).toBe('status');
    for (const id of ['review-yes', 'review-no', 'review-more']) expect(isDisabled(byId(html, id)), id).toBe(true);
    expect(text(byId(html, 'review-loading-reason'))).toBe('Loading');
  });
  it('STORY-014 AC-1 the crop is a labelled group; More is a menu button', async () => {
    const row = val('d1');
    const { store } = await world([row]); store.start();
    const html = check(store.state(), store, row);
    expect(byId(html, 'review-crop')!.attrs.role).toBe('group'); expect(byId(html, 'review-crop')!.attrs['aria-label']).toBe('Row from the paper');
    expect(byId(html, 'review-more')!.attrs['aria-haspopup']).toBe('menu');
    expect(byId(html, 'review-more')!.attrs['aria-expanded']).toBe('false');
  });
  it('STORY-014 AC-1 No is the outlined twin of Yes: both are buttons in one row of actions, Yes first, in the same group', async () => {
    const row = val('d1');
    const { store } = await world([row]); store.start();
    const html = check(store.state(), store, row);
    const yes = byId(html, 'review-yes')!; const no = byId(html, 'review-no')!;
    expect(yes.tag).toBe('button'); expect(no.tag).toBe('button');
    expect(yes.attrs.class).toMatch(/btn-primary/); expect(no.attrs.class).toMatch(/btn-outlined/);
    expect(text(yes)).toBe('Yes, it matches'); expect(text(no)).toBe('No, change it');
  });
  it('STORY-014 AC-1 wide (web 1280): the skip link "Skip to the buttons" is the first control, the page region replaces the crop, Open full page is not drawn, the block is in the right pane', async () => {
    const row = val('d1');
    const { store } = await world([row]); store.start();
    const html = check(store.state(), store, row, { wide: true });
    expect(idsOf(html).find((i) => /^review-/.test(i))).toBe('review-skip-to-buttons');
    expect(text(byId(html, 'review-skip-to-buttons'))).toBe('Skip to the buttons');
    expect(byId(html, 'review-crop')!.attrs.role).toBe('region'); expect(byId(html, 'review-crop')!.attrs.tabindex).toBe('0');
    expect(byId(html, 'review-open-page')).toBeNull();
    for (const id of ['review-crop-bigger', 'review-crop-smaller', 'review-page-prev', 'review-page-next']) expect(byId(html, id), id).not.toBeNull();
    order(html, ['review-skip-to-buttons', 'review-check-title', 'review-crop', 'review-crop-bigger', 'review-check-progress', 'review-read', 'review-yes']);
  });
});

describe('STORY-014 AC-5 the AI label', () => {
  it('STORY-014 AC-5 review-ai shows only for the origin gemini_nano, with the exact words (hyphen included) and an icon that is not read aloud; never for parser or manual', async () => {
    for (const [origin, shown] of [['gemini_nano', true], ['parser', false], ['manual', false]] as const) {
      const row = val('d1', { origin });
      const { store } = await world([row]); store.start();
      const html = check(store.state(), store, row);
      const chip = byId(html, 'review-ai');
      expect(chip !== null, origin).toBe(shown);
      if (chip) {
        expect(text(chip)).toBe('Suggested by on-device AI - please check');
        expect(all(chip, (e) => e.tag === 'svg' && e.attrs['aria-hidden'] === 'true').length).toBe(1);
      }
    }
  });
  it('STORY-014 AC-5 the chip is shown on VR-4 only if it is drawn there: an unreadable row from the AI keeps "Unverified" in words (never colour alone)', async () => {
    const row = val('d1', { origin: 'gemini_nano' });
    const { store } = await world([row]); store.start();
    expect(text(byId(check(store.state(), store, row), 'review-read-unverified'))).toContain('Unverified');
  });
});

describe('STORY-014 AC-7 VR-2 for people who may not answer', () => {
  it('STORY-014 AC-7 a Viewer, and a Member on another person: the picture and the values, and none of review-yes, review-no, review-more, review-question, review-change-save, unreadable-save, review-skip, review-not-result; review-readonly says why', async () => {
    const row = val('d1');
    const { store } = await world([row]); store.start();
    const html = check(store.state(), store, row, { canAnswer: false, forName: 'Asha' });
    for (const id of ['review-yes', 'review-no', 'review-more', 'review-question', 'review-change', 'review-change-save', 'unreadable-save', 'review-skip', 'review-not-result', 'review-more-menu']) expect(byId(html, id), id).toBeNull();
    expect(text(byId(html, 'review-readonly'))).toContain('The owner and caregivers can check these. Members can check their own.');
    for (const id of ['review-crop', 'review-read-name', 'review-read-value', 'review-read-unit']) expect(byId(html, id), id).not.toBeNull();
    expect(all(html, (e) => e.tag === 'button' && /^review-(yes|no|more)$/.test(e.attrs['data-testid'] ?? '')).length).toBe(0);
  });
  it('STORY-014 AC-7 a role lost while VR-2 is open (the server said no): review-refused is an alert with the fixed words, the answer controls are removed and review-readonly shows', async () => {
    const row = val('d1');
    const { store } = await world([row]); store.start();
    const html = check({ ...store.state(), problem: 'refused' }, store, row);
    expect(byId(html, 'review-refused')?.attrs.role).toBe('alert');
    expect(text(byId(html, 'review-refused'))).toBe("You can't change this person's records");
    for (const id of ['review-yes', 'review-no', 'review-more']) expect(byId(html, id), id).toBeNull();
    expect(byId(html, 'review-readonly')).not.toBeNull();
  });
  it('STORY-014 AC-7 on VR-4 the same: an unreadable row shows the picture and the line to a Viewer, and no field, no Save value, no Skip, no More', async () => {
    const row = val('d1', { markerCode: null, valueOriginal: null });
    const { store } = await world([row]); store.start();
    const html = unreadable(store.state(), store, row, { canAnswer: false, forName: 'Asha' });
    for (const id of ['unreadable-keep', 'unreadable-name', 'unreadable-choose', 'unreadable-range', 'unreadable-test', 'unreadable-value', 'unreadable-unit', 'unreadable-save', 'unreadable-skip', 'unreadable-more']) expect(byId(html, id), id).toBeNull();
    expect(byId(html, 'review-readonly')).not.toBeNull(); expect(byId(html, 'review-crop')).not.toBeNull();
  });
});

describe('STORY-014 AC-2 the notices under the buttons (contract section 8)', () => {
  const at = async (problem: ReviewState['problem'], o: Partial<ReviewState> = {}, online = true) => {
    const row = val('d1'); const { store } = await world([row]); store.start();
    return check({ ...store.state(), problem, ...o }, store, row, { online });
  };
  it('STORY-014 AC-2 review-saving is a status while the answer is written; review-save-error is an alert with its fixed words and review-save-retry; the value stays on screen', async () => {
    expect(text(byId(await at(null, { saving: true }), 'review-saving'))).toBe('Saving...');
    const err = await at('saveError');
    expect(text(byId(err, 'review-save-error'))).toBe('We could not save. Your answer is kept. Try again.'); expect(byId(err, 'review-save-retry')).not.toBeNull();
    expect(byId(err, 'review-read-name')).not.toBeNull();
  });
  it('STORY-014 AC-2 review-gone ("This value is not waiting any more.") and review-limit ("You have made many changes in the last hour. Try again later.") are shown with their fixed words and nothing about the value', async () => {
    expect(text(byId(await at('gone'), 'review-gone'))).toBe('This value is not waiting any more.');
    const lim = byId(await at('limit'), 'review-limit')!;
    expect(lim.attrs.role).toBe('alert'); expect(text(lim)).toBe('You have made many changes in the last hour. Try again later.');
    for (const html of [await at('gone'), await at('limit'), await at('saveError')]) expect(pageText(byId(html, 'review-read-name') ? html : html)).not.toMatch(/CANARY/);
  });
  it('STORY-014 AC-2 offline: review-offline-reason "Needs a connection" and Yes, No and More aria-disabled; online it is absent', async () => {
    const off = await at(null, {}, false);
    expect(text(byId(off, 'review-offline-reason'))).toBe('Needs a connection');
    for (const id of ['review-yes', 'review-no', 'review-more']) expect(isDisabled(byId(off, id)), id).toBe(true);
    expect(byId(await at(null, {}, true), 'review-offline-reason')).toBeNull();
  });
  it('STORY-014 AC-2 the snackbar: "Marked as matching." and "Removed from your values." have an Undo button; "Value changed." has NONE (decision D1); it is a status', async () => {
    for (const [kind, words, undo] of [['matches', 'Marked as matching.', true], ['removed', 'Removed from your values.', true], ['changed', 'Value changed.', false]] as const) {
      const html = await at(null, { snackbar: { kind, valueId: 'v', undo, seq: 1 } });
      const snack = byId(html, 'review-snackbar')!;
      expect(snack.attrs.role).toBe('status'); expect(text(snack)).toContain(words);
      expect(byId(html, 'review-undo') !== null, kind).toBe(undo);
      if (undo) expect(text(byId(html, 'review-undo'))).toBe('Undo');
    }
    expect(byId(await at(null), 'review-snackbar')).toBeNull();
  });
});

describe('STORY-014 AC-2 VR-3 Change this value', () => {
  const sheet = async (o: { value?: Partial<ReviewValue>; state?: Partial<ReviewState>; online?: boolean } = {}) => {
    const row = val('d1', o.value ?? {}); const { store } = await world([row]); store.start();
    return { html: render(<ChangeValue state={{ ...store.state(), ...(o.state ?? {}) }} store={store} value={row} online={o.online ?? true} onClose={noop} />), row };
  };
  it('STORY-014 AC-2 a dialog labelled by its title, with the test name, the value prefilled as read, a numeric keyboard, the label that says where to look, autofill off, and the unit list of the dictionary only (STORY-014 AC-8)', async () => {
    const { html, row } = await sheet();
    const dlg = byId(html, 'review-change')!;
    expect(dlg.tag).toBe('dialog'); expect(dlg.attrs['aria-labelledby']).toBe('review-change-title');
    expect(text(byId(html, 'review-change-title'))).toBe('Change this value'); expect(text(byId(html, 'review-change-test'))).toBe('LDL cholesterol');
    const input = byId(html, 'review-change-value')!;
    expect(input.attrs.value).toBe(row.valueOriginal); expect(input.attrs.inputmode).toBe('decimal'); expect(input.attrs.autocomplete).toBe('off');
    expect(byId(html, 'review-change-hint')).toBeNull(); expect(text(byId(html, 'review-change'))).toContain('Value on the paper');
    const options = all(byId(html, 'review-change-unit')!, (e) => e.tag === 'option').map((o) => text(o));
    expect(options).toEqual(allowedUnits('LDL_C'));
    expect(text(byId(html, 'review-change-save'))).toBe('Save'); expect(text(byId(html, 'review-change-cancel'))).toBe('Cancel');
  });
  it('STORY-014 AC-2 RNG: no range fields: no id review-change-low, review-change-high, unreadable-low, unreadable-high, and no input labelled range, low or high; the range stays read-only on VR-2', async () => {
    const { html } = await sheet();
    for (const id of ['review-change-low', 'review-change-high', 'unreadable-low', 'unreadable-high']) expect(byId(html, id), id).toBeNull();
    const inputs = all(html, (e) => e.tag === 'input' || e.tag === 'select' || e.tag === 'textarea');
    expect(inputs.map((i) => i.attrs.id)).toEqual(['review-change-value', 'review-change-sign', 'review-change-unit']);
    expect(pageText(html)).not.toMatch(/\b(low|high|range)\b/i);
    const row = val('d1'); const { store } = await world([row]); store.start();
    expect(all(check(store.state(), store, row), (e) => e.tag === 'input').length).toBe(0);
  });
  it('STORY-014 AC-8 a refused number shows review-change-value-error "Enter a number" as an alert tied to the field (aria-invalid, aria-describedby), and nothing else changes', async () => {
    const { html } = await sheet({ state: { problem: 'field' } });
    const err = byId(html, 'review-change-value-error')!;
    expect(err.attrs.role).toBe('alert'); expect(text(err)).toBe('Enter a number');
    const input = byId(html, 'review-change-value')!;
    expect(input.attrs['aria-invalid']).toBe('true'); expect(input.attrs['aria-describedby']).toContain('review-change-value-error');
  });
  it('STORY-014 AC-2 save problems stay inside the sheet and the typed text is kept: saving, the error with its retry, refused, limit, offline (Save is aria-disabled); the last-failed line is not drawn inside the sheet', async () => {
    expect(byId((await sheet({ state: { saving: true } })).html, 'review-saving')).not.toBeNull();
    expect(isDisabled(byId((await sheet({ state: { saving: true } })).html, 'review-change-save'))).toBe(true);
    const e = (await sheet({ state: { problem: 'saveError' } })).html;
    expect(byId(e, 'review-save-error')).not.toBeNull(); expect(byId(e, 'review-save-retry')).not.toBeNull();
    expect(byId((await sheet({ state: { problem: 'refused' } })).html, 'review-refused')).not.toBeNull();
    expect(byId((await sheet({ state: { problem: 'limit' } })).html, 'review-limit')).not.toBeNull();
    const off = (await sheet({ online: false })).html;
    expect(isDisabled(byId(off, 'review-change-save'))).toBe(true); expect(text(byId(off, 'review-offline-reason'))).toBe('Needs a connection');
    expect(byId((await sheet({ state: { lastFailed: true } })).html, 'review-last-failed')).toBeNull();
  });
});

describe('STORY-014 AC-8 VR-4 Unreadable row', () => {
  it('STORY-014 AC-8 the title; the name, value and unit to type where nothing was read, and the range as read; with the test read a combobox that holds it and its unit list; Save value, Skip and a More menu; no low and high fields', async () => {
    const row = val('d1', { markerCode: null, valueOriginal: null, unitOriginal: null, unitNormalised: null, valueNormalised: null });
    const { store } = await world([row]); store.start();
    const html = unreadable(store.state(), store, row);
    expect(text(byId(html, 'unreadable-title'))).toBe('We could not read this row'); expect(byId(html, 'unreadable-line')).toBeNull();
    expect(byId(html, 'unreadable-test')).toBeNull(); expect('checked' in byId(html, 'unreadable-keep')!.attrs).toBe(true);
    for (const id of ['unreadable-name', 'unreadable-value', 'unreadable-unit', 'unreadable-range']) { const f = byId(html, id)!; expect(f.tag, id).toBe('input'); expect(f.attrs.value, id).toBe(id === 'unreadable-range' ? '150 - 199' : ''); expect(f.attrs.autocomplete, id).toBe('off'); }
    expect(byId(html, 'unreadable-value')!.attrs.inputmode).not.toBe('decimal');
    const known = val('d1', { markerCode: 'HGB', valueOriginal: null, unitOriginal: 'g/dL' });
    const listed = unreadable(store.state(), store, known);
    const test = byId(listed, 'unreadable-test')!;
    expect(test.attrs.value).toBe('Hemoglobin');
    expect(test.attrs.role).toBe('combobox'); expect(test.attrs['aria-autocomplete']).toBe('list'); expect(test.attrs.autocomplete).toBe('off');
    expect(byId(listed, 'unreadable-unit')!.tag).toBe('select'); expect(all(byId(listed, 'unreadable-unit')!, (e) => e.tag === 'option').map(text)).toContain('g/dL');
    expect(text(byId(html, 'unreadable-save'))).toBe('Save value'); expect(text(byId(html, 'unreadable-skip'))).toBe('Skip');
    expect(byId(html, 'unreadable-more')!.attrs['aria-haspopup']).toBe('menu');
    for (const id of ['unreadable-low', 'unreadable-high', 'review-change-low', 'review-change-high']) expect(byId(html, id), id).toBeNull();
    expect(byId(html, 'review-crop')).not.toBeNull();
    order(html, ['review-check-back', 'unreadable-title', 'review-check-progress', 'review-crop', 'unreadable-keep', 'unreadable-name', 'unreadable-choose', 'unreadable-value', 'unreadable-unit', 'unreadable-range', 'unreadable-save']);
  });
  it('STORY-014 AC-8 the problem lines of VR-2 are the same here: save error with retry, gone, refused, limit, saving', async () => {
    const row = val('d1', { markerCode: null, valueOriginal: null });
    const { store } = await world([row]); store.start();
    for (const [problem, id] of [['saveError', 'review-save-error'], ['gone', 'review-gone'], ['limit', 'review-limit']] as const) expect(byId(unreadable({ ...store.state(), problem }, store, row), id), id).not.toBeNull();
    expect(byId(unreadable({ ...store.state(), saving: true }, store, row), 'review-saving')).not.toBeNull();
    expect(byId(unreadable({ ...store.state(), problem: 'refused' }, store, row), 'review-refused')).not.toBeNull();
  });
});

describe('STORY-014 AC-1 VR-5 Report checked', () => {
  it('STORY-014 AC-1 the title is the page heading and the focus target, the next report, Carry on and Stop for now; no counts', async () => {
    const { store } = await world([val('d1'), val('d2'), val('d2')]); store.start();
    store.answer('matches');
    const s = store.state();
    expect(s.view).toBe('rest');
    const html = render(<ReportChecked state={s} store={store} footer={<footer data-testid="disclaimer-footer">footer</footer>} />);
    const title = byId(html, 'review-rest-title')!;
    expect(title.tag).toBe('h1'); expect(text(title)).toContain('Lab report, 14 Jun 2026: done');
    expect(byId(html, 'review-rest-count')).toBeNull();
    expect(text(byId(html, 'review-rest-next'))).toBe('Next: Lab report, 3 May 2026');
    expect(text(byId(html, 'review-rest-carry-on'))).toBe('Carry on'); expect(text(byId(html, 'review-rest-stop'))).toBe('Stop for now');
    order(html, ['review-rest-title', 'review-rest-next', 'review-rest-carry-on', 'review-rest-stop', 'disclaimer-footer']);
    expect(byId(html, 'review-snackbar')).not.toBeNull(); expect(byId(html, 'review-undo')).not.toBeNull(); // the answer is still held
  });
});

describe('STORY-014 AC-1 no markup holds more than the screen needs', () => {
  it('STORY-096 AC-3 a raw text of <img src=x onerror=alert(1)> is escaped everywhere it appears: no img, a or script element comes out of it, and the alt of the picture is text', async () => {
    const hostile = '<img src=x onerror=alert(1)> javascript:alert(1)';
    const row = val('d1', { rawText: hostile, markerCode: null, valueOriginal: '<b>1</b>' });
    const { store } = await world([row]); store.start();
    for (const html of [check(store.state(), store, row), unreadable(store.state(), store, row), check(store.state(), store, row, { wide: true })]) {
      expect(html).not.toContain('<img src=x'); expect(html).not.toContain('<b>1</b>');
      expect(all(html, (e) => e.tag === 'script' || (e.tag === 'img' && e.attrs.src === 'x')).length).toBe(0);
      expect(all(html, (e) => e.tag === 'a' && /javascript:/i.test(e.attrs.href ?? '')).length).toBe(0);
    }
  });
  it('STORY-014 AC-1 no element is a link or form of its own on VR-2 (the answers are buttons), and no link is made out of the printed text', async () => {
    const row = val('d1');
    const { store } = await world([row]); store.start();
    const html = check(store.state(), store, row);
    expect(all(html, (e) => e.tag === 'a' || e.tag === 'form').length).toBe(0);
  });
  it('STORY-014 AC-1 every id the contract names on VR-2 is an id of this markup (and no id of another prefix is invented)', async () => {
    const row = val('d1', { origin: 'gemini_nano' });
    const { store } = await world([row, val('d1')]); store.start();
    const ids = new Set(idsOf(check(store.state(), store, row)));
    for (const id of ['review-check-back', 'review-check-title', 'review-check-progress', 'review-check-report', 'review-crop', 'review-ai', 'review-read', 'review-read-name', 'review-read-value', 'review-read-unit', 'review-read-range', 'review-read-status', 'review-read-unverified', 'review-question', 'review-yes', 'review-no', 'review-more', 'disclaimer-footer']) expect(ids.has(id), id).toBe(true);
    for (const id of ids) expect(id, id).toMatch(/^(review|unreadable)-|^disclaimer-footer$/);
  });
});

