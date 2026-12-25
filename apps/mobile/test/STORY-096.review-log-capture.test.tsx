// STORY-096 AC-3 for the review flow (S5-A11, mobile unit): every screen and state of "Values to check", drawn from canary values with failures of every kind, writes NOTHING to the console (React warnings go there too), and the store reports registered codes only.
// Plan: docs/testing/s5/S5-A11.md (STORY-096 AC-3 rows). The story's own capture test is S4's; this file is new and covers the review. The log registry is packages/core/src/log-codes.json.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReview, type ReviewApi, type ReviewState, type ReviewValue, type ServerAnswer } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import type { Pictures } from '../src/review/pictures.ts';

// the recording double renders a text field without a value prop, so React's own "value without onChange" warning of the other stub cannot hide a real warning
vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { ChangeValue } = await import('../src/review/ChangeValue.tsx');
const { CheckValue } = await import('../src/review/CheckValue.tsx');
const { ReportChecked } = await import('../src/review/ReportChecked.tsx');
const { UnreadableRow } = await import('../src/review/UnreadableRow.tsx');
const { ValuesToCheck } = await import('../src/review/ValuesToCheck.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IX'.replace('IX', 'IN') }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = `${b64({ alg: 'none' })}.${b64({ sub: 'acct-1' })}.sig`;
const CANARIES = ['CANARY-RAW', 'CANARY-MARKER', 'CANARY-NAME', 'CANARY-VALUE'];
const canary = (o: Partial<ReviewValue> = {}): ReviewValue => ({ id: `00000000-0000-4000-8000-${String(Math.floor(Math.random() * 1e12)).padStart(12, '0')}`, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, 0.2, 0.8, 0.03], rawText: 'CANARY-RAW', markerCode: 'LDL_C', valueOriginal: '987.65', unitOriginal: 'mg/dL', valueNormalised: 987.65, unitNormalised: 'mg/dL', refRangeText: '1 - 2', refLow: 1, refHigh: 2, flag: 'H', origin: 'gemini_nano', status: 'pending', ...o });
const PICTURES = { crop: vi.fn(), wholePage: vi.fn(), dispose: vi.fn() } as unknown as Pictures;
afterEach(() => { vi.restoreAllMocks(); });

async function run(answer: ServerAnswer, screens = true) {
  const spies = (['log', 'info', 'warn', 'error', 'debug', 'trace'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
  const codes: string[] = [];
  const values = [canary(), canary(), canary({ markerCode: null, valueOriginal: null }), canary({ documentId: 'd2' })];
  const api = { load: async () => ({ ok: true as const, values, docs: [{ id: 'd1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: 'x' }, { id: 'd2', status: 'ready', deletedAt: null, docDate: '2026-05-03', createdAt: 'y' }] }), stillWaiting: async () => ({ ok: true as const, waiting: true }), answer: async () => answer, sign: async () => ({ ok: false as const, code: 'failed' as const }) };
  const store = createReview({ api: api as unknown as ReviewApi, token: async () => TOKEN, durationMs: () => 15000, startTimer: () => 0, clearTimer: noop, onCode: (c) => { codes.push(c); } });
  await store.load('p1');
  const footer = <footer data-testid="disclaimer-footer">footer</footer>;
  const draw = (s: ReviewState) => {
    if (!screens) return [];
    const v = (s.currentId && s.visit.find((x) => x.id === s.currentId)) || values[0]!;
    return [
      render(<ValuesToCheck state={s} store={store} personName="CANARY-NAME" forName="CANARY-NAME" canAnswer online onBack={noop} onDone={noop} onSeeTrends={noop} footer={footer} />),
      render(<CheckValue state={s} store={store} pictures={PICTURES} value={v} docDate="2026-06-14" personName="CANARY-NAME" forName="CANARY-NAME" canAnswer online footer={footer} onBack={noop} />),
      render(<CheckValue state={s} store={store} pictures={PICTURES} value={v} docDate={null} personName={null} forName="CANARY-NAME" canAnswer={false} online={false} footer={footer} onBack={noop} />),
      render(<ChangeValue state={s} store={store} value={v} online onClose={noop} />),
      render(<UnreadableRow state={s} store={store} pictures={PICTURES} value={values[2]!} docDate="2026-06-14" personName="CANARY-NAME" forName="CANARY-NAME" canAnswer online footer={footer} onBack={noop} />),
      render(<ReportChecked state={s} store={store} footer={footer} />),
    ];
  };
  const pages: string[] = [...draw(store.state())];
  store.start(); pages.push(...draw(store.state()));
  store.answer('matches'); pages.push(...draw(store.state()));
  await store.leave(); pages.push(...draw(store.state()));
  store.start(); await store.change({ value: '182', unit: 'mg/dL' }); pages.push(...draw(store.state()));
  for (const problem of ['saveError', 'gone', 'refused', 'limit', 'field'] as const) pages.push(...draw({ ...store.state(), problem, lastFailed: true }));
  return { spies, codes, pages };
}

describe('STORY-096 AC-3 the review flow with log capture (mobile)', () => {
  it.each(([{ ok: true }, { ok: false, kind: 'network' }, { ok: false, kind: 'server' }, { ok: false, kind: 'rate_limited' }, { ok: false, kind: 'invalid_value' }, { ok: false, kind: 'invalid_transition' }, { ok: false, kind: 'not_allowed' }] as ServerAnswer[]).map((a) => [a.ok ? 'saved' : a.kind, a] as const))('STORY-096 AC-3 every screen and state, with failures of every kind, writes nothing to the console (no React warning either): answer %s', async (_name, answer) => {
    const r = await run(answer);
    expect(r.pages.length).toBeGreaterThan(30);
    for (const s of r.spies) expect(s, JSON.stringify(answer)).not.toHaveBeenCalled();
  });
  it('STORY-096 AC-3 the codes the store reports are registered codes and carry no data', async () => {
    const registered = new Set((JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/core/src/log-codes.json'), 'utf8')) as { events: string[] }).events);
    const all: string[] = [];
    for (const answer of [{ ok: false, kind: 'network' }, { ok: false, kind: 'server' }, { ok: false, kind: 'rate_limited' }] as ServerAnswer[]) all.push(...(await run(answer, false)).codes);
    expect(all.length).toBeGreaterThan(0);
    for (const c of all) { expect(registered.has(c), c).toBe(true); for (const k of CANARIES) expect(c).not.toContain(k); }
  });
  it('STORY-096 AC-3 the headings hold fixed words, never a test, value or name', async () => {
    const r = await run({ ok: true });
    for (const html of r.pages) for (const m of html.matchAll(/accessibilityRole&quot;:&quot;header&quot;[^>]*>([^<]*)</g)) for (const k of CANARIES) expect(m[1]).not.toContain(k);
  });
});
