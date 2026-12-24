// S5-A6 web e2e helpers (qa-lead): the flow "Add a report" through the real UI, what the page sent (in order), the blob URLs it made and revoked, and everything it kept in the browser. Test ids: docs/testing/s5/S5-A6.md.
// Synthetic files only. Only fixture names, counts and codes are ever put in a message.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';

export interface Sent { method: string; url: string; kind: 'create-upload' | 'pages' | 'values' | 'put' | 'complete-upload' | 'other'; body: Buffer | null }
/** Writes bytes to a temp file with the given name and returns its path (a picked file needs a path). */
export function tempFile(name: string, bytes: Uint8Array | Buffer): string { const p = join(mkdtempSync(join(tmpdir(), 'fhr-up-')), name); writeFileSync(p, bytes); return p; }

/** Records every request of the flow in order, and counts the blob URLs the page makes and revokes. Call before the first navigation. */
export async function watchUpload(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __blobs: { made: string[]; revoked: string[] } }; w.__blobs = { made: [], revoked: [] };
    const make = URL.createObjectURL.bind(URL); const kill = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (o: Blob | MediaSource) => { const u = make(o); w.__blobs.made.push(u); return u; };
    URL.revokeObjectURL = (u: string) => { w.__blobs.revoked.push(u); kill(u); };
  });
  const sent: Sent[] = [];
  page.on('request', (r) => {
    const u = r.url(); const m = r.method();
    const kind: Sent['kind'] = u.includes('/functions/v1/create-upload') ? 'create-upload' : u.includes('/functions/v1/complete-upload') ? 'complete-upload' : u.includes('/rest/v1/document_pages') ? 'pages' : u.includes('/rest/v1/lab_values') && m === 'POST' ? 'values' : m === 'PUT' ? 'put' : 'other';
    if (kind !== 'other') sent.push({ method: m, url: u, kind, body: r.postDataBuffer() });
  });
  return {
    sent, kinds: () => sent.map((s) => s.kind),
    blobs: () => page.evaluate(() => (window as unknown as { __blobs: { made: string[]; revoked: string[] } }).__blobs),
  };
}

/** Everything the page keeps in the browser, as one text: localStorage, sessionStorage, every IndexedDB store, every Cache Storage entry. */
export async function browserStorage(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const out: unknown[] = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    const dbs = (await indexedDB.databases?.()) ?? []; out.push(JSON.stringify(dbs));
    for (const d of dbs) {
      if (!d.name) continue;
      await new Promise<void>((res) => {
        const r = indexedDB.open(d.name!); r.onerror = () => res();
        r.onsuccess = () => { const c = r.result; const names = [...c.objectStoreNames]; if (names.length === 0) { c.close(); res(); return; } const tx = c.transaction(names, 'readonly'); let left = names.length; const one = () => { left -= 1; if (left === 0) { c.close(); res(); } }; for (const n of names) { const g = tx.objectStore(n).getAll(); g.onsuccess = () => { out.push(JSON.stringify(g.result)); one(); }; g.onerror = one; } };
      });
    }
    for (const name of await caches.keys()) { const c = await caches.open(name); for (const req of await c.keys()) { const resp = await c.match(req); out.push(req.url, resp ? await resp.clone().text() : ''); } }
    return out.join('\n');
  });
}

/** From Home: open "Add a report", choose the file, choose the person, continue; ends on UP-7 (Save report visible) or on a refusal. */
export async function startUpload(page: Page, file: string, personProfileId: string, kind: 'file' | 'photos' = 'file'): Promise<'review' | 'refused'> {
  await expect(page.getByTestId('add-report')).toBeEnabled(); await page.getByTestId('add-report').click();
  await expect(page.getByTestId('upload-dialog')).toBeVisible(); await page.getByTestId(kind === 'file' ? 'upload-choose-file' : 'upload-choose-photos').click();
  await page.getByTestId('upload-file-input').setInputFiles(file);
  await expect(page.getByTestId('upload-person-screen')).toBeVisible(); await page.getByTestId(`upload-person-${personProfileId}`).check(); await page.getByTestId('upload-continue').click();
  const save = page.getByTestId('upload-save'); const refused = page.getByTestId('upload-refused');
  await expect(save.or(refused), 'the file ends on the check screen or a plain refusal').toBeVisible({ timeout: 40_000 });
  return (await save.isVisible()) ? 'review' : 'refused';
}
