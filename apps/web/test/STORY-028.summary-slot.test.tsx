// STORY-028 AC-1 to AC-4, AC-7 (S5-B8, web unit): the Home summary as markup. Plan: docs/testing/s5/S5-B8.md. Ids and words: docs/design/contracts/S5-B8.md. The core numbers are proved in packages/core/test/STORY-028.*.
// Component under test (proposed by the qa-lead; tell the qa-lead before renaming): apps/web/src/summary/SummaryRegion.tsx
//   <SummaryRegion view look? names? waiting? onOpenCard? onRetry? initiallyExpanded? />
//     view: SummaryView of @fhr/core (loading | error | offline | empty | empty_read | waiting { count } | content { summary })
//     look: 'standard' (default) | 'calm'      names: optional { [code]: text } that replaces the dictionary name (tests use it for a hostile name)
//     waiting: { by?: string | null; canConfirm?: boolean; onCheck?: () => void }   who may check (S5-A11); `summary-waiting-check` only with canConfirm and onCheck, `summary-waiting-by` with by and no canConfirm
//     onOpenCard: (code) => void. With it a card is ONE link or button; without it a card is plain text (not a dead link).
//     Icon ids beyond the contract's table, by its own naming rule <id>-icon-<name>: summary-waiting-icon-pending_actions, summary-offline-icon-cloud_off (each hidden from screen readers).
//     initiallyExpanded: { out?: boolean; latest?: boolean } for the markup of "after Show all" (the click itself is proved in Playwright).
// Every id and every sentence is the contract's. Numbers come from the real `buildSummary`; the expected sentences from the shared words of @fhr/core where a literal would repeat the build, and as literals for the story's own cases.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { changeSentence, rangeLine, type SummaryCard, type SummaryView } from '@fhr/core'; // cardLabel is no longer compared with equality here
import { createI18n } from '@fhr/i18n';
import { all, byId, idsOf, pageText, parse, text, type El } from './helpers/html.ts';
import { config, content, fine, high, lowv, nonKeyCodes, noRange, UNITS, val } from './helpers/summary-fixtures.ts';

const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { SummarySlot } = await import('../src/home/SummarySlot.tsx');

type Props = Partial<Parameters<typeof SummaryRegion>[0]> & { view: SummaryView };
const render = (p: Props, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}><SummaryRegion {...(p as Parameters<typeof SummaryRegion>[0])} /></I18nextProvider>);
const noop = () => {};
const summaryIds = (html: string) => idsOf(html).filter((i) => i === 'summary' || i.startsWith('summary-'));
const cardsOf = (v: SummaryView): SummaryCard[] => (v.kind === 'content' ? [...v.summary.outAll, ...v.summary.latestAll] : []);
/** Elements with their ancestors, in document order. */
function withAncestors(root: El): Array<{ el: El; up: El[] }> {
  const out: Array<{ el: El; up: El[] }> = [];
  const rec = (e: El, up: El[]) => { for (const c of e.children) if (typeof c !== 'string') { out.push({ el: c, up }); rec(c, [...up, c]); } };
  rec(root, []);
  return out;
}

// the full card: converted, unverified, source deleted, with a previous value (so every element exists)
const FULL = content([
  val('LDL_C', '150', '2025-03-14', { flag: 'H' }),
  { ...val('LDL_C', '143.08', '2026-03-14', { flag: 'H', ref_low: null, ref_high: 2.6, ref_range_text: '< 2.6', verification_status: 'auto_accepted', source_deleted: true }), value_original: '3.7', unit_original: 'mmol/L' },
]);

describe('STORY-028 AC-1 a card holds the contract\'s elements in the contract\'s order', () => {
  const html = render({ view: FULL, onOpenCard: noop });
  const code = 'LDL_C';
  it('STORY-028 AC-1 a card shows summary-name, -value (the number only), -unit, -reported, -status, the chips, -range, -date and -change, in this reading order', () => {
    const at = (k: string) => idsOf(html).indexOf(`summary-${k}-${code}`);
    expect(at('name')).toBeLessThan(at('value'));
    expect(at('value')).toBeLessThan(at('unit'));
    expect(at('unit')).toBeLessThan(at('reported'));
    expect(at('reported')).toBeLessThan(at('status'));
    expect(at('status')).toBeLessThan(Math.min(at('unverified'), at('deleted')));
    expect(Math.max(at('unverified'), at('deleted'))).toBeLessThan(at('range'));
    expect(at('range')).toBeLessThan(at('date'));
    expect(at('date')).toBeLessThan(at('change'));
    for (const k of ['name', 'value', 'unit', 'reported', 'status', 'unverified', 'deleted', 'range', 'date', 'change']) expect(at(k), k).toBeGreaterThan(-1);
  });
  it('STORY-028 AC-1 the value is the number only and the unit is its own element; the name is the dictionary\'s plain name', () => {
    const c = cardsOf(FULL)[0]!;
    expect(text(byId(html, `summary-value-${code}`))).toBe(c.valueText);
    expect(text(byId(html, `summary-unit-${code}`))).toBe('mg/dL');
    expect(text(byId(html, `summary-name-${code}`))).toBe(c.name);
    expect(text(byId(html, `summary-date-${code}`))).toBe('14 Mar 2026');
  });
  it('STORY-028 AC-1 the range line is the shared sentence: "Report range ..." with the converted wording when the value was converted', () => {
    const c = cardsOf(FULL)[0]!;
    expect(text(byId(html, `summary-range-${code}`))).toBe(rangeLine(c));
    expect(text(byId(html, `summary-range-${code}`))).toContain('converted from the printed');
  });
  it('STORY-028 AC-1 a card with no range printed (No range on report) has no summary-range, and says it by the status word', () => {
    const h = render({ view: content([noRange('LDL_C', '120', '2026-01-01')]) });
    expect(idsOf(h)).not.toContain('summary-range-LDL_C');
    expect(text(byId(h, 'summary-status-LDL_C-word'))).toBe('No range on report');
  });
  it('STORY-028 AC-1 range line wording: "Report range 150 to 199 mg/dL", "Report range under 200 mg/dL", "Report range above 40 mg/dL"', () => {
    const rows = [
      val('LDL_C', '170', '2026-01-01', { flag: null, ref_low: 150, ref_high: 199, ref_range_text: '150 - 199' }),
      val('TG', '230', '2026-01-01', { flag: 'H', ref_low: null, ref_high: 200, ref_range_text: '< 200' }),
      val('HDL_C', '30', '2026-01-01', { flag: 'L', ref_low: 40, ref_high: null, ref_range_text: '> 40' }),
    ];
    const h = render({ view: content(rows) });
    expect(text(byId(h, 'summary-range-LDL_C'))).toBe('Report range 150 to 199 mg/dL');
    expect(text(byId(h, 'summary-range-TG'))).toBe('Report range under 200 mg/dL');
    expect(text(byId(h, 'summary-range-HDL_C'))).toBe('Report range above 40 mg/dL');
  });
  it('STORY-028 AC-1 / SC-10 a value reported in another unit shows the display-unit number and "Reported as 3.7 mmol/L"; a value reported in the display unit has no summary-reported', () => {
    expect(text(byId(html, `summary-reported-${code}`))).toBe('Reported as 3.7 mmol/L');
    expect(text(byId(html, `summary-unit-${code}`))).toBe('mg/dL');
    const plain = render({ view: content([val('LDL_C', '130', '2026-01-01')]) });
    expect(idsOf(plain)).not.toContain('summary-reported-LDL_C');
  });
});

describe('STORY-028 AC-2 AC-3 the change line', () => {
  const one = (rows: ReturnType<typeof val>[]) => render({ view: content(rows) });
  it('STORY-028 AC-2 latest 130 and previous 145 mg/dL reads "Down 15 mg/dL since 10 Jan 2026" with a trending_down icon that is hidden from screen readers', () => {
    const h = one([val('LDL_C', '145', '2026-01-10'), val('LDL_C', '130', '2026-06-14')]);
    expect(text(byId(h, 'summary-change-LDL_C'))).toBe('Down 15 mg/dL since 10 Jan 2026');
    const icon = byId(h, 'summary-change-LDL_C-icon-trending_down');
    expect(icon).not.toBeNull();
    const hidden = withAncestors(parse(h)).find((x) => x.el === icon || x.el.attrs['data-testid'] === 'summary-change-LDL_C-icon-trending_down');
    expect([hidden!.el, ...hidden!.up].some((e) => e.attrs['aria-hidden'] === 'true')).toBe(true);
  });
  it('STORY-028 AC-2 up gives trending_up and "Up 15 mg/dL since ..."; the same value gives trending_flat and "Same as on ..."', () => {
    const up = one([val('LDL_C', '130', '2026-01-10'), val('LDL_C', '145', '2026-06-14')]);
    expect(text(byId(up, 'summary-change-LDL_C'))).toBe('Up 15 mg/dL since 10 Jan 2026');
    expect(idsOf(up)).toContain('summary-change-LDL_C-icon-trending_up');
    const same = one([val('LDL_C', '130', '2026-01-10'), val('LDL_C', '130', '2026-06-14')]);
    expect(text(byId(same, 'summary-change-LDL_C'))).toBe('Same as on 10 Jan 2026');
    expect(idsOf(same)).toContain('summary-change-LDL_C-icon-trending_flat');
  });
  it('STORY-028 AC-3 one value reads "First result" with no change icon and no amount', () => {
    const h = one([val('LDL_C', '130', '2026-06-14')]);
    expect(text(byId(h, 'summary-change-LDL_C'))).toBe('First result');
    expect(idsOf(h).filter((i) => i.startsWith('summary-change-LDL_C-icon'))).toEqual([]);
  });
  it('STORY-028 AC-2 no change (no common unit) draws no summary-change at all, and no icon', () => {
    const odd = { ...val('LDL_C', '130', '2026-06-14'), value_original: '130', unit_original: 'furlongs', value_normalised: null, unit_normalised: null };
    const h = one([val('LDL_C', '145', '2026-01-10'), odd]);
    expect(idsOf(h).filter((i) => i.startsWith('summary-change-'))).toEqual([]);
  });
  it('STORY-028 AC-2 no interpretation anywhere on the page: none of better, worse, improving, normal for you, good, bad', () => {
    const h = render({ view: FULL });
    expect(pageText(h)).not.toMatch(/\b(better|worse|improv\w*|normal for you|good|bad)\b/i);
  });
  it('STORY-028 AC-2 the change sentence on the page is the shared one', () => {
    const v = content([val('LDL_C', '145', '2026-01-10'), val('LDL_C', '130', '2026-06-14')]);
    expect(text(byId(render({ view: v }), 'summary-change-LDL_C'))).toBe(changeSentence(cardsOf(v)[0]!));
  });
});

describe('STORY-028 AC-4 Out of range comes first; every card has icon, colour word and the word High or Low', () => {
  const [k] = nonKeyCodes(1);
  const rows = [fine('GLU_FASTING', '90', '2026-02-01'), high(k!, '6', '2026-03-01', UNITS[k!]), lowv('HGB', '9', '2026-03-02', 'g/dL')];
  const h = render({ view: content(rows) });
  it('STORY-028 AC-4 summary-out comes before summary-latest in the document; each has its heading', () => {
    const ids = idsOf(h);
    expect(ids.indexOf('summary-out')).toBeGreaterThan(-1);
    expect(ids.indexOf('summary-out')).toBeLessThan(ids.indexOf('summary-latest'));
    expect(text(byId(h, 'summary-out-title'))).toBe('Out of range');
    expect(text(byId(h, 'summary-latest-title'))).toBe('Latest results');
    expect(byId(h, 'summary-out-title')!.tag).toBe('h2');
    expect(byId(h, 'summary-latest-title')!.tag).toBe('h2');
  });
  it('STORY-028 AC-4 a High card has the arrow_upward icon and the word High, a Low card arrow_downward and Low; an in-range card has check_circle and In range', () => {
    expect(idsOf(h)).toContain(`summary-status-${k}-icon-arrow_upward`);
    expect(text(byId(h, `summary-status-${k}-word`))).toBe('High');
    expect(idsOf(h)).toContain('summary-status-HGB-icon-arrow_downward');
    expect(text(byId(h, 'summary-status-HGB-word'))).toBe('Low');
    expect(idsOf(h)).toContain('summary-status-GLU_FASTING-icon-check_circle');
    expect(text(byId(h, 'summary-status-GLU_FASTING-word'))).toBe('In range');
  });
  it('STORY-028 AC-4 a High potassium (not a key marker) is a card under Out of range and is not in Latest results; a test is in exactly one section', () => {
    expect(config.keyMarkers).not.toContain('K');
    const hk = render({ view: content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')]) });
    const out = byId(hk, 'summary-out')!; const latest = byId(hk, 'summary-latest')!;
    expect(all(out, (e) => e.attrs['data-testid'] === 'summary-card-K')).toHaveLength(1);
    expect(all(latest, (e) => e.attrs['data-testid'] === 'summary-card-K')).toHaveLength(0);
    const cards = idsOf(hk).filter((i) => i.startsWith('summary-card-'));
    expect(new Set(cards).size).toBe(cards.length);
  });
  it('STORY-028 AC-4 "No High or Low in the latest results." with no icon when values exist and none is High or Low; it is absent when something is out of range', () => {
    const none = render({ view: content([fine('GLU_FASTING', '90', '2026-02-01')]) });
    expect(text(byId(none, 'summary-out-none'))).toBe('No High or Low in the latest results.');
    expect(idsOf(none)).not.toContain('summary-out-none-icon-check');
    expect(idsOf(h)).not.toContain('summary-out-none');
  });
  it('STORY-028 AC-4 Latest results is not drawn when it has no card', () => {
    expect(idsOf(render({ view: content([high('K', '6', '2026-03-01', 'mmol/L')]) }))).not.toContain('summary-latest');
  });
});

describe('STORY-028 AC-7 only checked values; unverified and deleted marks', () => {
  it('STORY-028 AC-7 an auto_accepted latest value has summary-unverified with the word "Unverified"; a confirmed one has none', () => {
    const v = render({ view: content([val('LDL_C', '130', '2026-01-01', { verification_status: 'auto_accepted' })]) });
    expect(text(byId(v, 'summary-unverified-LDL_C'))).toContain('Unverified');
    expect(idsOf(render({ view: content([val('LDL_C', '130', '2026-01-01')]) }))).not.toContain('summary-unverified-LDL_C');
  });
  it('STORY-028 AC-7 summary-deleted shows the word "Source deleted" only when the latest value\'s report is in Trash or purged', () => {
    const d = render({ view: content([val('LDL_C', '130', '2026-01-01', { source_deleted: true })]) });
    expect(text(byId(d, 'summary-deleted-LDL_C'))).toContain('Source deleted');
    expect(idsOf(render({ view: content([val('LDL_C', '130', '2026-01-01')]) }))).not.toContain('summary-deleted-LDL_C');
  });
  it('STORY-028 AC-7 a pending value is on the page nowhere: not its number, not a card; only the waiting line says how many wait', () => {
    const v = content([fine('GLU_FASTING', '90', '2026-02-01'), val('LDL_C', '4242', '2026-03-01', { verification_status: 'pending' })]);
    const h = render({ view: v });
    expect(pageText(h)).not.toContain('4242');
    expect(idsOf(h)).not.toContain('summary-card-LDL_C');
    const w = render({ view: content([fine('GLU_FASTING', '90', '2026-02-01')], { pendingElsewhere: 2 }) });
    expect(text(byId(w, 'summary-waiting-more'))).toBe('2 more to check');
    expect(idsOf(w)).toContain('summary-out');
  });
  it('STORY-028 AC-7 one waiting value: "1 more to check"', () => {
    expect(text(byId(render({ view: content([fine('GLU_FASTING', '90', '2026-02-01')], { pendingElsewhere: 1 }) }), 'summary-waiting-more'))).toBe('1 more to check');
  });
});

describe('STORY-028 the card is one target, read once', () => {
  const html = render({ view: FULL, onOpenCard: noop });
  const card = byId(html, 'summary-card-LDL_C')!;
  it('STORY-028 the card has the accessible name of the contract (the shared sentence), once, on the card itself', () => {
    // WCAG 2.5.3 Label in Name (axe label-content-name-mismatch): the name STARTS with the visible text of the card; extra context (units in words, unverified, source deleted) may follow.
    const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const inner = all(card, (e) => (e.attrs.class ?? '').split(' ').includes('summary-card__inner'))[0];
    expect(inner, 'the card keeps its visible copy').toBeDefined();
    // STORY-130: the limits under the range bar belong to the picture (the range words say them), so they are no part of the label
    const limits = text(byId(html, 'summary-rangeline-LDL_C-limits'));
    const visible = norm(text(inner!).replace(limits, ' '));
    expect(visible.length).toBeGreaterThan(10);
    const name = card.attrs['aria-label'] ?? '';
    expect(norm(name).startsWith(visible), `the name "${name}" must start with the visible text "${visible}"`).toBe(true);
    expect(card.attrs['aria-label']).toContain('milligrams per decilitre');
    expect(card.attrs['aria-label']).toMatch(/, unverified, source deleted$/);
  });
  it('STORY-028 with an open handler the card is ONE link or button; every inner text is hidden from screen readers (the label carries them)', () => {
    expect(['a', 'button']).toContain(card.tag);
    const tree = parse(html);
    const cardEl = all(tree, (e) => e.attrs['data-testid'] === 'summary-card-LDL_C')[0]!;
    const inner = withAncestors(tree).filter(({ el, up }) => up.includes(cardEl) && /^summary-(name|value|unit|reported|range|date|change)-/.test(el.attrs['data-testid'] ?? ''));
    expect(inner.length).toBeGreaterThanOrEqual(6);
    for (const { el, up } of inner) expect([el, ...up.slice(up.indexOf(cardEl) + 1)].some((e) => e.attrs['aria-hidden'] === 'true'), el.attrs['data-testid']).toBe(true);
    expect(all(cardEl, (e) => e !== cardEl && (e.tag === 'a' || e.tag === 'button'))).toEqual([]);
  });
  it('STORY-028 without an open handler the card is plain text, not a dead link: no a, no button, no href, no link role', () => {
    const plain = byId(render({ view: FULL }), 'summary-card-LDL_C')!;
    expect(['a', 'button']).not.toContain(plain.tag);
    expect(plain.attrs.href).toBeUndefined();
    expect(['link', 'button']).not.toContain(plain.attrs.role);
  });
  it('STORY-028 no "See on report" is drawn on a card yet (S5-B10), and there is no second target inside the card', () => {
    expect(pageText(html)).not.toMatch(/see on report/i);
    expect(idsOf(html).filter((i) => /^(trend|summary)-see-/.test(i))).toEqual([]);
  });
});

describe('STORY-028 the states (contract section 4)', () => {
  const only = (view: SummaryView, ids: string[], p: Partial<Props> = {}) => {
    const h = render({ view, ...p });
    expect(summaryIds(h).filter((i) => !i.includes('-icon-'))).toEqual(ids);
    return h;
  };
  it('STORY-028 loading draws summary and summary-loading and nothing else of the summary; the words are "Loading results..."', () => {
    const h = only({ kind: 'loading' }, ['summary', 'summary-loading']);
    expect(text(byId(h, 'summary-loading'))).toBe('Loading results...');
    const live = byId(h, 'summary-loading')!;
    expect(live.attrs.role === 'status' || live.attrs['aria-live'] === 'polite').toBe(true);
  });
  it('STORY-028 no reports: summary-empty "No reports yet", and no button of the summary (Add a report is Home\'s own)', () => {
    const h = only({ kind: 'empty' }, ['summary', 'summary-empty']);
    expect(text(byId(h, 'summary-empty'))).toBe('No reports yet');
    expect(all(h, (e) => e.tag === 'button' || e.tag === 'a')).toEqual([]);
  });
  it('STORY-028 reports but nothing read: summary-empty-read with the S5-B7 English', () => {
    const h = only({ kind: 'empty_read' }, ['summary', 'summary-empty-read']);
    expect(text(byId(h, 'summary-empty-read'))).toBe('No results to show');
  });
  it('STORY-028 AC-7 values waiting and none checked: the waiting panel with the plural words, no card, never "No results yet"; "Check them" only when the person may and the host gives the action', () => {
    const h = only({ kind: 'waiting', count: 3 }, ['summary', 'summary-waiting']);
    expect(text(byId(h, 'summary-waiting'))).toContain('3 values to check');
    expect(idsOf(h)).toContain('summary-waiting-icon-pending_actions');
    expect(pageText(h)).not.toMatch(/no results yet/i);
    expect(text(byId(render({ view: { kind: 'waiting', count: 1 } }), 'summary-waiting'))).toContain('1 value to check');
    const check = render({ view: { kind: 'waiting', count: 3 }, waiting: { canConfirm: true, onCheck: noop } });
    expect(text(byId(check, 'summary-waiting-check'))).toBe('Check them');
    expect(byId(check, 'summary-waiting-check')!.tag).toBe('button');
    expect(idsOf(h)).not.toContain('summary-waiting-check');
    expect(idsOf(render({ view: { kind: 'waiting', count: 3 }, waiting: { canConfirm: true } }))).not.toContain('summary-waiting-check');
  });
  it('STORY-028 someone who may not check sees "Waiting for <name> to check them." and no button', () => {
    const h = render({ view: { kind: 'waiting', count: 3 }, waiting: { canConfirm: false, by: 'Olive Owner' } });
    expect(text(byId(h, 'summary-waiting-by'))).toBe('Waiting for Olive Owner to check them.');
    expect(idsOf(h)).not.toContain('summary-waiting-check');
  });
  it('STORY-028 error: summary-error (role alert) with "This did not load." and summary-retry "Try again" (a button)', () => {
    const h = only({ kind: 'error' }, ['summary', 'summary-error', 'summary-retry'], { onRetry: noop });
    expect(byId(h, 'summary-error')!.attrs.role).toBe('alert');
    expect(text(byId(h, 'summary-error'))).toContain('This did not load.');
    expect(text(byId(h, 'summary-retry'))).toBe('Try again');
    expect(byId(h, 'summary-retry')!.tag).toBe('button');
  });
  it('STORY-028 offline and not loaded: summary-offline "Needs a connection" and summary-retry, with no second sentence; never "from the saved copy"', () => {
    const h = only({ kind: 'offline' }, ['summary', 'summary-offline', 'summary-retry'], { onRetry: noop });
    expect(text(byId(h, 'summary-offline'))).toContain('Needs a connection');
    expect(idsOf(h)).toContain('summary-offline-icon-cloud_off');
    expect(text(byId(h, 'summary-offline'))).not.toContain('Connect to the internet');
    expect(pageText(h)).not.toMatch(/saved copy/i);
  });
  it('STORY-028 content exposes one readiness id: summary-out holds the cards or "No High or Low in the latest results." (never the other states\' ids)', () => {
    const h = render({ view: content([high('K', '6', '2026-03-01', 'mmol/L')]) });
    for (const id of ['summary-waiting', 'summary-empty', 'summary-empty-read', 'summary-error', 'summary-offline', 'summary-loading']) expect(idsOf(h), id).not.toContain(id);
    expect(idsOf(h)).toContain('summary-out');
  });
  it('STORY-028 no value, no name and no date of a person is in the loading, empty, error and offline pages', () => {
    for (const view of [{ kind: 'loading' }, { kind: 'empty' }, { kind: 'empty_read' }, { kind: 'error' }, { kind: 'offline' }] as SummaryView[]) expect(idsOf(render({ view })).some((i) => i.startsWith('summary-card-'))).toBe(false);
  });
});

describe('STORY-028 caps and "Show all" (SC-11)', () => {
  const outCodes = nonKeyCodes(7);
  const sevenOut = outCodes.map((c, i) => high(c, '50', `2026-02-0${i + 1}`, UNITS[c] ?? 'mg/dL'));
  const eightKeys = config.keyMarkers.slice(0, 8).map((c) => fine(c, '12', '2026-01-01', c === 'HBA1C' ? '%' : 'mg/dL'));
  const v = content([...sevenOut, ...eightKeys]);
  const cardIds = (h: string, section: string) => all(byId(h, section)!, (e) => (e.attrs['data-testid'] ?? '').startsWith('summary-card-')).map((e) => e.attrs['data-testid']);
  it('STORY-028 more than the cap: the first five out-of-range cards and six latest cards show, with "Show all 7" (spoken: "Show all 7 out of range") and "Show all 8"', () => {
    expect(nonKeyCodes(7)).toHaveLength(7);
    const h = render({ view: v, onOpenCard: noop });
    expect(cardIds(h, 'summary-out')).toHaveLength(config.caps.out);
    expect(cardIds(h, 'summary-latest')).toHaveLength(config.caps.latest);
    const total = v.kind === 'content' ? v.summary.outAll.length : 0;
    expect(text(byId(h, 'summary-out-more'))).toBe(`Show all ${total}`); expect(byId(h, 'summary-out-more')!.attrs['aria-label']).toBe(`Show all ${total} out of range`);
    expect(text(byId(h, 'summary-latest-more'))).toBe(`Show all ${v.kind === 'content' ? v.summary.latestAll.length : 0}`);
    expect(byId(h, 'summary-out-more')!.tag).toBe('button');
  });
  it('STORY-028 after Show all (expanded) every card of the section is drawn, in the same order, and the button is gone', () => {
    const h = render({ view: v, onOpenCard: noop, initiallyExpanded: { out: true, latest: true } });
    if (v.kind !== 'content') throw new Error('content expected');
    expect(cardIds(h, 'summary-out')).toEqual(v.summary.outAll.map((c) => `summary-card-${c.code}`));
    expect(cardIds(h, 'summary-latest')).toEqual(v.summary.latestAll.map((c) => `summary-card-${c.code}`));
    expect(idsOf(h)).not.toContain('summary-out-more');
    expect(idsOf(h)).not.toContain('summary-latest-more');
  });
  it('STORY-028 within the cap there is no Show all button', () => {
    const h = render({ view: content([high('K', '6', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')]) });
    expect(idsOf(h)).not.toContain('summary-out-more');
    expect(idsOf(h)).not.toContain('summary-latest-more');
  });
});

describe('STORY-028 the Calm look and hostile text', () => {
  it('STORY-028 Calm draws the same ids and the same caps as Standard', () => {
    const view = content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')]);
    expect(summaryIds(render({ view, look: 'calm' }))).toEqual(summaryIds(render({ view, look: 'standard' })));
  });
  it('STORY-028 a marker name that is markup is drawn as text: no element is made from it', () => {
    const evil = '<img src=x onerror="alert(1)"> CANARY-LABEL';
    const h = render({ view: content([high('K', '6.1', '2026-03-01', 'mmol/L')]), names: { K: evil } });
    expect(all(h, (e) => e.tag === 'img')).toEqual([]);
    expect(text(byId(h, 'summary-name-K'))).toBe(evil);
    expect(byId(h, 'summary-card-K')?.attrs['aria-label'] ?? '').toContain('CANARY-LABEL');
  });
  it('STORY-028 the pseudo-locale draws no plain English of the summary outside the person\'s own data (every word is from the catalogue)', () => {
    const h = render({ view: content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01')]), look: 'standard' }, 'en-XA');
    expect(pageText(h)).not.toMatch(/Out of range|Latest results|Report range|First result/);
  });
});

describe('STORY-028 the Home seam (S5-0b)', () => {
  it('STORY-028 SummarySlot rendered with no props and no provider draws nothing (the protected S5-0b seam)', () => {
    expect(renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><>{(SummarySlot as (p: object) => React.ReactNode)({})}</></I18nextProvider>)).toBe('');
  });
});
