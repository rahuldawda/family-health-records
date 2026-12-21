// STORY-001 on the web (web-qa), the runtime proofs of SR-42 (S5-A3, ADR-010 D2): AC9 (a run over the hostile fixtures and the synthetic report fixtures raises no CSP violation in the page or in a
// worker, with the REAL response headers) and AC10 (a font and an action that try to run script never do: the canary global stays unset in the page and in every engine worker, and the file is processed
// or refused with a plain message), plus the refusals (a flate bomb, an encrypted file, 201 pages) ending in a plain message in time with nothing stored. The static proofs are in STORY-001-dist-scan.spec.ts.
// Served by e2e/support/headers-server.ts (applies dist/_headers, workers included). Test ids, the worker hook and the expected outcomes: docs/testing/s5/S5-A3-e2e.md. Synthetic files only.
import { readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from '../support/headers-server.ts';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';

interface Probe { violations: Array<{ directive: string; blocked: string }>; workerEvents: Array<{ __fhr_e2e: string; directive?: string; blocked?: string }>; scripts: string[] }
declare global { interface Window { __fhrE2e: { violations: Probe['violations']; workerEvents: Probe['workerEvents']; scripts: string[]; probe(): Promise<string[]> } } }

/** Everything that must stay empty, collected from before the first page script runs. Only directive names, URLs and counts are kept, never file text. */
async function watch(page: Page, origin: string) {
  await page.addInitScript(() => {
    const st = { violations: [] as Probe['violations'], workerEvents: [] as Probe['workerEvents'], scripts: [] as string[], live: new Set<Worker>() };
    document.addEventListener('securitypolicyviolation', (e) => { st.violations.push({ directive: e.violatedDirective, blocked: e.blockedURI }); });
    const Orig = window.Worker;
    window.Worker = class extends Orig {
      constructor(u: string | URL, o?: WorkerOptions) {
        super(u, o);
        st.scripts.push(String(u)); st.live.add(this);
        this.addEventListener('message', (e: MessageEvent) => { if (e.data && typeof e.data === 'object' && '__fhr_e2e' in e.data && e.data.__fhr_e2e === 'csp') st.workerEvents.push(e.data); });
      }
      override terminate() { st.live.delete(this); super.terminate(); }
    };
    // asks every live engine worker for `typeof globalThis.__fhr_canary`; a worker that does not answer is reported as "no answer" (the hook is missing), not skipped
    window.__fhrE2e = Object.assign(st, {
      probe: () => Promise.all([...st.live].map((w) => new Promise<string>((ok) => {
        const t = setTimeout(() => ok('no answer'), 5000);
        const on = (e: MessageEvent) => { if (e.data?.__fhr_e2e === 'probe-result') { clearTimeout(t); w.removeEventListener('message', on); ok(String(e.data.canary)); } };
        w.addEventListener('message', on);
        w.postMessage({ __fhr_e2e: 'probe' });
      }))),
    });
  });
  const consoleBad: string[] = []; const pageErrors: string[] = []; const foreign: string[] = []; const workerResponses: Array<{ url: string; csp: string | undefined }> = [];
  let createUploads = 0;
  const supabase = new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin;
  page.on('console', (m) => { if (m.type() === 'error' && /eval|content security policy|csp/i.test(m.text())) consoleBad.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => { pageErrors.push(e.name); });
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol === 'http:' || u.protocol === 'https:') { if (u.origin !== origin && u.origin !== supabase) foreign.push(u.origin); }
    if (u.pathname.includes('/functions/v1/create-upload')) createUploads++;
  });
  page.on('response', async (r) => { if (/worker/i.test(new URL(r.url()).pathname) && /\.m?js$/.test(new URL(r.url()).pathname)) workerResponses.push({ url: new URL(r.url()).pathname, csp: r.headers()['content-security-policy'] }); });
  return {
    consoleBad, pageErrors, foreign, workerResponses, createUploads: () => createUploads,
    state: () => page.evaluate(() => ({ violations: window.__fhrE2e.violations, workerEvents: window.__fhrE2e.workerEvents, scripts: window.__fhrE2e.scripts })),
    canaries: async () => ({ page: await page.evaluate(() => typeof (globalThis as Record<string, unknown>).__fhr_canary), workers: await page.evaluate(() => window.__fhrE2e.probe()) }),
  };
}
type Watch = Awaited<ReturnType<typeof watch>>;

async function expectNothingWrong(w: Watch, label: string) {
  const s = await w.state();
  expect(s.violations, `CSP violations in the page: ${label}`).toEqual([]);
  expect(s.workerEvents, `CSP violations in a worker: ${label}`).toEqual([]);
  expect(w.consoleBad, `console errors naming eval or the CSP: ${label}`).toEqual([]);
  expect(w.pageErrors, `uncaught errors in the page: ${label}`).toEqual([]);
  expect([...new Set(w.foreign)], `requests outside our origin: ${label}`).toEqual([]);
}

let ownProfileId = ''; // the owner's profile, from the seed: the person rows of UP-2 are upload-person-<profileId>
type Outcome = { kind: 'ready' } | { kind: 'refused'; reason: string; text: string };
/** Picks a file for the signed-in person through the real UI and waits for the real end state (no sleeping): UP-7 or the plain refusal. */
async function pick(page: Page, file: string): Promise<Outcome> {
  await expect(page.getByTestId('add-report')).toBeEnabled();
  await page.getByTestId('add-report').click();
  await page.getByTestId('upload-file-input').setInputFiles(file);
  await expect(page.getByTestId('upload-person-screen')).toBeVisible();
  await page.getByTestId(`upload-person-${ownProfileId}`).check();
  await page.getByTestId('upload-continue').click();
  const ready = page.getByTestId('upload-save'); // UP-7, the check screen, is there when Save report is
  const refused = page.getByTestId('upload-refused');
  await expect(ready.or(refused), 'the file ends in the check screen or a plain refusal').toBeVisible({ timeout: 30_000 });
  if (await ready.isVisible()) return { kind: 'ready' };
  return { kind: 'refused', reason: (await refused.getAttribute('data-reason')) ?? '', text: (await refused.innerText()).trim() };
}
async function close(page: Page) {
  await page.getByTestId('upload-cancel').click();
  await expect(page.getByTestId('add-report')).toBeEnabled();
}
const PLAIN_BAD = /\b(error|exception|undefined|null|nan|stack|trace|pdf\.js|worker|csp|eval)\b|[{}]|\bat \w+\.\w+/i;

test.beforeEach(async () => { requireEnv(); test.setTimeout(240_000); ownProfileId = (await seedFamily(db(), [])).owner.profileId; });

type Make = (n?: number) => Uint8Array;
// the fixture builder is plain JavaScript with no typings; the specifier is a variable so TypeScript does not look for a declaration file
const FIXTURES = '../../fixtures/hostile/hostile-pdfs.mjs';
async function writeHostile(dir: string): Promise<Record<string, string>> {
  const hostile = (await import(FIXTURES)) as Record<'hostileE1' | 'fontMatrixCanary' | 'namesInStream' | 'namesInFlateStream' | 'flateBomb' | 'encrypted' | 'manyPages' | 'notPdf' | 'truncated' | 'clean', Make>;
  await mkdir(dir, { recursive: true });
  const set: Record<string, Uint8Array> = {
    hostileE1: hostile.hostileE1(), fontMatrixCanary: hostile.fontMatrixCanary(), namesInStream: hostile.namesInStream(), namesInFlateStream: hostile.namesInFlateStream(),
    flateBomb: hostile.flateBomb(), encrypted: hostile.encrypted(), manyPages201: hostile.manyPages!(201), notPdf: hostile.notPdf(), truncated: hostile.truncated(), clean: hostile.clean(),
  };
  const out: Record<string, string> = {};
  for (const [name, bytes] of Object.entries(set)) { out[name] = join(dir, `${name}.pdf`); await writeFile(out[name], bytes); }
  return out;
}

test.describe('STORY-001 AC9 AC10 hostile files in the browser with the real headers', () => {
  test('STORY-001 AC9 over every hostile fixture there is no CSP violation in the page or a worker, no eval error, no off-origin request, and each ends in a check screen or a plain refusal', async ({ page, baseURL }, testInfo) => {
    const files = await writeHostile(testInfo.outputPath('hostile'));
    const w = await watch(page, new URL(baseURL!).origin);
    await signInAs(page, 'owner');
    const expected: Record<string, (o: Outcome) => void> = {
      clean: (o) => expect(o.kind).toBe('ready'),
      encrypted: (o) => expect(o).toMatchObject({ kind: 'refused', reason: 'encrypted' }),
      manyPages201: (o) => expect(o).toMatchObject({ kind: 'refused', reason: 'too_many_pages' }),
      flateBomb: (o) => { expect(o.kind).toBe('refused'); expect(['too_large', 'too_many_objects', 'timeout']).toContain((o as { reason: string }).reason); },
      notPdf: (o) => expect(o).toMatchObject({ kind: 'refused', reason: 'unreadable' }),
      truncated: (o) => expect(o).toMatchObject({ kind: 'refused', reason: 'unreadable' }),
    };
    for (const [name, file] of Object.entries(files)) {
      const o = await pick(page, file);
      expected[name]?.(o);
      if (o.kind === 'refused') { expect(o.text, `plain refusal for ${name}`).not.toBe(''); expect(o.text).not.toMatch(PLAIN_BAD); }
      await expectNothingWrong(w, name);
      await close(page);
    }
    const s = await w.state();
    expect(new Set(s.scripts).size, 'at least two engine workers (inspector and editor) were started').toBeGreaterThanOrEqual(2);
    for (const u of s.scripts) { expect(u, 'a worker script on our origin').not.toMatch(/^(blob|data):/); expect(new URL(u, baseURL!).origin).toBe(new URL(baseURL!).origin); }
    expect(w.workerResponses.length, 'a worker script was loaded through the headers server').toBeGreaterThan(0);
    for (const r of w.workerResponses) {
      expect(r.csp, `the worker script ${r.url} carries a Content-Security-Policy header`).toBeTruthy();
      expect(r.csp).not.toMatch(/unsafe-eval|wasm-unsafe-eval/);
      expect(r.csp).toMatch(/script-src 'self'/);
    }
  });

  test('STORY-001 AC9 over every synthetic report fixture no CSP violation, and none is refused', async ({ page, baseURL }) => {
    const root = resolve(import.meta.dirname, '../../fixtures/reports');
    const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name.startsWith('fx')).map((d) => d.name);
    // every fixture folder holds exactly one report.* file; the image-only ones (png, jpeg) are not PDFs and are picked by the photo tests, not here
    const kind = (name: string) => { const r = readdirSync(join(root, name)).filter((f) => /^report\.[a-z]+$/.test(f)); expect(r.length, `${name} holds exactly one report.* file`).toBe(1); return r[0]!; };
    const kinds = folders.map((n) => ({ n, f: kind(n) }));
    const imageOnly = kinds.filter((k) => k.f !== 'report.pdf');
    const reports = kinds.filter((k) => k.f === 'report.pdf').map((k) => join(root, k.n, 'report.pdf'));
    expect(reports.length, 'every non-image fixture is picked: the set cannot shrink silently').toBe(folders.length - imageOnly.length);
    expect(reports.length, 'the synthetic report fixtures').toBeGreaterThanOrEqual(30);
    const w = await watch(page, new URL(baseURL!).origin);
    await signInAs(page, 'owner');
    for (const f of reports) {
      const o = await pick(page, f);
      expect(o.kind, `${f.split('/').slice(-2)[0]} is not refused`).toBe('ready');
      await expectNothingWrong(w, f.split('/').slice(-2)[0]!);
      await close(page);
    }
  });

  test('STORY-001 AC10 the font and action that try to run script never run: the canary stays unset in the page and in every worker, the file is processed or refused plainly, and nothing is stored', async ({ page, baseURL }, testInfo) => {
    const files = await writeHostile(testInfo.outputPath('hostile'));
    const w = await watch(page, new URL(baseURL!).origin);
    await signInAs(page, 'owner');
    const o = await pick(page, files.fontMatrixCanary!);
    // either end is fine; a crash is not
    if (o.kind === 'refused') { expect(o.text).not.toBe(''); expect(o.text).not.toMatch(PLAIN_BAD); }
    const c = await w.canaries();
    expect(c.page, 'the canary global in the page').toBe('undefined');
    expect(c.workers.length, 'at least one engine worker answered the test hook').toBeGreaterThan(0);
    expect(c.workers, 'the canary global in every engine worker (a worker that did not answer is a missing hook)').toEqual(c.workers.map(() => 'undefined'));
    await expectNothingWrong(w, 'fontMatrixCanary');
    expect(w.createUploads(), 'picking a file stores nothing').toBe(0);
    expect(await db().rows('select count(*) from public.documents')).toEqual([['0']]);
    await close(page);
    await expect(page.getByTestId('add-report'), 'the app stays usable').toBeEnabled();
  });

  test('STORY-001 AC9 a flate bomb and an encrypted file each end in a plain refusal within 30 seconds, nothing is stored, and the app stays usable', async ({ page, baseURL }, testInfo) => {
    const files = await writeHostile(testInfo.outputPath('hostile'));
    const w = await watch(page, new URL(baseURL!).origin);
    await signInAs(page, 'owner');
    for (const name of ['flateBomb', 'encrypted'] as const) {
      const started = Date.now();
      const o = await pick(page, files[name]!);
      expect(Date.now() - started, `${name} refused in time`).toBeLessThan(30_000);
      expect(o.kind, name).toBe('refused');
      if (o.kind === 'refused') { expect(o.text).not.toBe(''); expect(o.text).not.toMatch(PLAIN_BAD); }
      await expectNothingWrong(w, name);
      await close(page);
    }
    expect(w.createUploads()).toBe(0);
    expect(await db().rows('select count(*) from public.documents')).toEqual([['0']]);
  });
});
