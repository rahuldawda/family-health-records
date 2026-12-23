// STORY-009 AC-2 and SEC-A9-09 to SEC-A9-12 (S5-A9, web): source scans of what must never be in the duplicate path. A scan cannot prove a runtime leak (e2e/web/STORY-009-duplicate-file.spec.ts records the requests, storage, history and console),
// but it fails the day a call site is written the wrong way. Comments are removed first: they may name what the code must not do. Synthetic: it reads this repository's own source.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../../..');
const code = (rel: string) => readFileSync(join(ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
const walk = (rel: string): string[] => readdirSync(join(ROOT, rel)).flatMap((n) => { const p = `${rel}/${n}`; return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : []; });
const upload = walk('apps/web/src/upload');
const core = ['packages/core/src/extraction/duplicates.ts', 'packages/core/src/extraction/upload-job.ts'];

describe('STORY-009 SEC-A9-09 nothing about a duplicate is logged, stored or put in the page\'s address', () => {
  it('STORY-009 SEC-A9-09 the upload folder and the two core files never call console.*, and every log( call there is (event, { errorCode })', () => {
    for (const f of [...upload, ...core]) {
      const src = code(f); expect(/\bconsole\s*\./.test(src), `${f} uses console`).toBe(false);
      for (const m of src.matchAll(/\blog\(\s*(?=')([^)]*)\)/g)) expect(m[1]!, `${f}: log(${m[1]})`).toMatch(/^\s*'[a-z0-9_.]+'\s*(,\s*\{\s*errorCode:\s*('[a-z0-9_]+'|[a-zA-Z]+)\s*\})?\s*$/);
    }
  });
  it('STORY-009 SEC-A9-09 no log call, error or message in the duplicate path names a hash, sha, document id or match', () => {
    for (const f of [...upload, ...core, 'packages/core/src/family-api.ts']) {
      const src = code(f);
      for (const m of src.matchAll(/(?:\blog\(|new Error\(|throw\s)([^;\n]*)/g)) expect(m[1]!, `${f}: ${m[0]}`).not.toMatch(/hash|sha|documentId|document_id|matches|duplicate/i);
    }
  });
  it('STORY-009 SEC-A9-09 no storage API, history call, title or address write in the upload folder or the duplicate files', () => {
    for (const f of [...upload, ...core]) {
      const src = code(f);
      for (const bad of [/localStorage|sessionStorage|indexedDB|\bcaches\b|AsyncStorage|SecureStore/, /history\.(pushState|replaceState)/, /document\.title\s*=/, /location\.(href|hash|search)\s*=/, /innerHTML|dangerouslySetInnerHTML|outerHTML|insertAdjacentHTML/, /navigator\.sendBeacon/]) expect(bad.test(src), `${f} matches ${bad}`).toBe(false);
    }
  });
  it('STORY-009 SEC-A9-09 the warning is built from a name and a date only: RepeatWarning passes neither an id, a hash nor a file name to the words, and has no data attribute besides the test id', () => {
    const src = code('apps/web/src/upload/RepeatWarning.tsx');
    expect(src).not.toMatch(/documentId|profileId|sha256|hash|fileName|\.id\b(?!\})/); expect(src).not.toMatch(/\sdata-(?!testid)/); expect(src).not.toMatch(/\bkey=\{/);
  });
  it('STORY-009 SEC-A9-09 the check result stays in the screen\'s own state: UploadHost does not hand it to a context, a store, a route or a query cache', () => {
    const src = code('apps/web/src/upload/UploadHost.tsx'); expect(src).not.toMatch(/createContext|useContext|zustand|redux|useQuery|queryClient|navigate\(|useSearchParams|useNavigate/);
  });
});

describe('STORY-009 SEC-A9-08 the call site: POST only, the hashes in the body', () => {
  it('STORY-009 SEC-A9-08 the RPC name appears in the code in one place, family-api.ts, as post(\'rest/v1/rpc/find_duplicate_documents\', ...) with the hashes as p_hashes in the body', () => {
    const where: string[] = [];
    for (const f of [...walk('apps/web/src'), ...walk('apps/mobile/src'), ...walk('packages/core/src')]) if (code(f).includes('find_duplicate_documents')) where.push(f);
    expect(where).toEqual(['packages/core/src/family-api.ts']);
    expect(code('packages/core/src/family-api.ts')).toMatch(/post\(\s*'rest\/v1\/rpc\/find_duplicate_documents'\s*,\s*[a-zA-Z]+\s*,\s*\{\s*p_hashes:\s*[a-zA-Z]+\s*\}\s*\)/);
  });
  it('STORY-009 SEC-A9-08 no GET, HEAD, supabase-js rpc() with get or head, or p_hashes in a URL or query string anywhere in the app code', () => {
    for (const f of [...walk('apps/web/src'), ...walk('apps/mobile/src'), ...walk('packages/core/src')]) {
      const src = code(f);
      expect(/p_hashes\s*=/.test(src), `${f}: p_hashes in a query string`).toBe(false); expect(/\{\s*(get|head)\s*:\s*true/.test(src), `${f}: rpc with get or head`).toBe(false);
      expect(/\bget\(\s*[`'"][^`'"]*(sha256|source_sha256|find_duplicate)/.test(src), `${f}: a GET that filters by a hash`).toBe(false);
      expect(/[?&](sha256|source_sha256)=/.test(src), `${f}: a hash filter in a URL`).toBe(false); expect(/\.or\(['"`][^)]*sha256/.test(src), `${f}: a PostgREST or() filter on a hash`).toBe(false);
    }
  });
  it('STORY-009 SEC-A9-08 only the RPC and create-upload take a hash in a body: no other function of family-api.ts mentions sha256', () => {
    const src = code('packages/core/src/family-api.ts'); expect(src.match(/sha256/g) ?? []).toHaveLength(0);
  });
});
