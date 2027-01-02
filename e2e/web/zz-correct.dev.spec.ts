// Throwaway diagnosis on the branch try/webkit-two, never merged. Made-up people only. Prints what happens around "Correct this value" on a report.
import { expect, test, type Page } from '@playwright/test';
import { correctButton } from './support/new-look.ts';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { T } from './support/trends.ts';
import { startUpload, tempFile } from './support/upload.ts';
import { valuesPdf } from './support/values-pdf.ts';

const report = () => tempFile('synthetic.pdf', valuesPdf([{ rows: [['Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0'], ['TSH', '<0.5', 'mIU/L', '0.4 - 4.0']] }], { date: '12 Mar 2026' }));
const stored = async () => (await db().rows('select id, document_id, marker_code from public.lab_values order by marker_code')).map((r) => ({ id: r[0]!, documentId: r[1]!, marker: r[2]! }));

const watch = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { __log: string[] }; w.__log = []; const t0 = performance.now(); const at = () => Math.round((performance.now() - t0) * 10) / 10;
  const box = (id: string) => { const r = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect(); return r ? `${Math.round(r.top * 10) / 10}-${Math.round(r.bottom * 10) / 10}` : 'none'; };
  const now = () => {
    const d = document.querySelector('[data-testid="value-sheet"]') as HTMLDialogElement | null;
    const step = ['value-loading', 'value-title', 'correct-title', 'reason-title', 'value-gone', 'value-error'].filter((i) => document.querySelector(`[data-testid="${i}"]`)).join('+');
    const pic = document.querySelector('[data-testid="review-crop-loading"]') ? 'loading' : document.querySelector('[data-testid="review-crop-failed"]') ? 'failed' : document.querySelector('[data-testid="review-crop"] img') ? 'picture' : 'none';
    return d ? `sheet ${d.open ? 'open' : 'closed'} ${box('value-sheet')} scroll ${Math.round(d.scrollTop)} step ${step} picture ${pic} ${box('review-crop')} button ${box('value-correct')} history ${history.length} ${JSON.stringify(history.state)}` : `no sheet, history ${history.length} ${JSON.stringify(history.state)}`;
  };
  let last = ''; const look = (s: string) => { const n = now(); if (n !== last) { last = n; w.__log.push(`${at()} ${s} | ${n}`); } };
  const mark = (s: string) => { last = now(); w.__log.push(`${at()} ${s} | ${last}`); };
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(() => look('dom')).observe(document.body, { childList: true, subtree: true, attributes: true }));
  const frame = () => { look('frame'); requestAnimationFrame(frame); }; requestAnimationFrame(frame);
  const who = (t: EventTarget | null) => (t as Element | null)?.closest?.('[data-testid]')?.getAttribute('data-testid') ?? (t as Element | null)?.nodeName ?? '';
  for (const e of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'pointercancel', 'dragstart']) window.addEventListener(e, (x) => mark(`${e} on ${who(x.target)} at ${Math.round((x as MouseEvent).clientX)},${Math.round((x as MouseEvent).clientY)}`), true);
  for (const e of ['focusin', 'close', 'cancel']) document.addEventListener(e, (x) => mark(`${e} ${who(x.target)}`), true);
  window.addEventListener('popstate', () => mark('popstate'), true);
  for (const m of ['pushState', 'replaceState', 'back', 'go', 'forward'] as const) { const plain = (history[m] as (...a: unknown[]) => void).bind(history); (history as unknown as Record<string, unknown>)[m] = (...a: unknown[]) => { plain(...a); mark(`history.${m}`); }; }
});

test('ZZ Correct this value on a report at 1280', async ({ page }, info) => {
  requireEnv(); test.setTimeout(120_000);
  const fam = await seedFamily(db());
  await page.setViewportSize({ width: 1280, height: 800 });
  await watch(page);
  await signInAs(page, 'owner');
  expect(await startUpload(page, report(), fam.owner.profileId)).toBe('review');
  await T(page, 'upload-save').click();
  await expect(T(page, 'upload-saved')).toBeVisible({ timeout: 60_000 });
  const sure = (await stored()).find((v) => v.marker === 'HGB')!;
  for (let round = 0; round < 6; round++) {
    await page.goto(`/reports/${sure.documentId}`);
    await (await correctButton(page, sure.id)).click();
    await expect(T(page, 'value-sheet')).toBeVisible();
    await T(page, 'value-correct').click();
    const ok = await T(page, 'correct-title').waitFor({ timeout: 3_000 }).then(() => true, () => false);
    const label = `CORRECT#${info.project.name}.${info.repeatEachIndex}.${round}`;
    console.log(`${label} END ${ok ? 'ok' : 'WRONG'}`);
    if (!ok || (info.repeatEachIndex === 0 && round < 2)) for (const l of (await page.evaluate(() => (window as unknown as { __log: string[] }).__log)).slice(0, 140)) console.log(`${label} ${l}`);
  }
});
