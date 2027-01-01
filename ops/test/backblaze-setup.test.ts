// The owner's Backblaze helper (ops/setup/backblaze.mjs) against a made-up Backblaze: what it makes, where each value goes, and that no key is ever shown.
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript, so that it runs on the owner's computer with any Node
import { BUCKETS, KEYS, Stop, WEB_ORIGIN, setUp } from '../setup/backblaze.mjs';

type Bucket = { bucketId: string; bucketName: string; bucketType: string; lifecycleRules: unknown; corsRules: unknown };
type Key = { applicationKeyId: string; applicationKey: string; keyName: string; capabilities: string[]; bucketIds: string[]; namePrefix?: string };
const ALL = ['listBuckets', 'writeBuckets', 'listKeys', 'writeKeys', 'deleteKeys'];
const S3 = 'https://s3.eu-central-003.backblazeb2.com';

function world(o: { s3?: string; capabilities?: string[]; rule?: boolean; refuseRule?: boolean; ghFails?: string; answers?: string[]; buckets?: Bucket[]; keys?: Key[] } = {}) {
  const buckets: Bucket[] = o.buckets ?? [];
  const keys: Key[] = o.keys ?? [];
  const said: string[] = [], copied: string[] = [], questions: { q: string; hidden: boolean }[] = [];
  const gh: { args: string[]; input?: string }[] = [];
  const answers = [...(o.answers ?? ['master-id', 'master-SECRET', 'no', 'yes'])];
  let n = keys.length * 10;
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const fetch = async (url: string, init: { method?: string; headers: Record<string, string>; body?: string }) => {
    if (init.method === 'OPTIONS') return new Response(null, { status: o.rule === false ? 403 : 200, headers: o.rule === false ? {} : { 'access-control-allow-origin': init.headers.origin! } });
    if (url.endsWith('/b2_authorize_account')) {
      const [id, secret] = Buffer.from(init.headers.authorization!.slice(6), 'base64').toString().split(':');
      const known = (id === 'master-id' && secret === 'master-SECRET') || keys.some((k) => k.applicationKeyId === id && k.applicationKey === secret);
      if (!known) return json({ code: 'unauthorized', message: 'bad key' }, 401);
      return json({ accountId: 'acc', authorizationToken: 'token-SECRET', apiInfo: { storageApi: { apiUrl: 'https://api.test', s3ApiUrl: o.s3 ?? S3, allowed: { capabilities: o.capabilities ?? ALL } } } });
    }
    expect(init.headers.authorization).toBe('token-SECRET');
    const body = JSON.parse(init.body!);
    const name = url.split('/').at(-1);
    if (name === 'b2_list_buckets') return json({ buckets });
    // https://www.backblaze.com/docs/cloud-storage-cross-origin-resource-sharing-rules: 6 to 63 letters, digits and hyphens
    for (const r of body.corsRules ?? []) if (o.refuseRule || !/^(?!b2-)[A-Za-z0-9-]{6,63}$/.test(r.corsRuleName)) return json({ code: 'bad_request', message: 'text-SECRET' }, 400);
    if (name === 'b2_create_bucket') { const b = { bucketId: `b${++n}`, ...body }; buckets.push(b); return json(b); }
    if (name === 'b2_update_bucket') { const b = buckets.find((x) => x.bucketId === body.bucketId)!; Object.assign(b, body); return json(b); }
    if (name === 'b2_create_key') { const k = { applicationKeyId: `id${++n}`, applicationKey: `key${n}-SECRET`, ...body }; keys.push(k); return json(k); }
    if (name === 'b2_list_keys') return json({ keys: keys.map(({ applicationKey: _, ...k }) => k), nextApplicationKeyId: null });
    if (name === 'b2_delete_key') { keys.splice(keys.findIndex((k) => k.applicationKeyId === body.applicationKeyId), 1); return json({}); }
    throw new Error(`unexpected ${name}`);
  };
  const io = {
    fetch, say: (t: string) => said.push(t), wait: async () => undefined, random: () => 'abc123',
    ask: async (q: string, { hidden }: { hidden: boolean }) => { questions.push({ q, hidden }); return answers.shift()!; },
    gh: (args: string[], input?: string) => { gh.push({ args, input }); return args[1] === 'get' ? { ok: true, out: 'cfaccount\n' } : { ok: args[2] !== o.ghFails, out: '' }; },
    copy: (t: string) => { copied.push(t); return true; }, clear: () => { copied.push(''); return true; },
  };
  const pasted = () => Object.fromEntries(copied[0]!.split('\n').map((l) => l.split('=') as [string, string]));
  return { io, buckets, keys, said, copied, gh, questions, pasted };
}

describe('the Backblaze helper', () => {
  it('makes two private buckets with the deletion rules, and the upload rule for the web address only', async () => {
    const w = world();
    await setUp(w.io);
    expect(w.buckets.map((b) => [b.bucketName, b.bucketType])).toEqual([['fhr-documents-overflow-abc123', 'allPrivate'], ['fhr-db-backups-abc123', 'allPrivate']]);
    expect(w.buckets[0]!.lifecycleRules).toEqual([{ fileNamePrefix: '', daysFromUploadingToHiding: null, daysFromHidingToDeleting: 1 }]);
    expect(w.buckets[1]!.lifecycleRules).toEqual([{ fileNamePrefix: 'db-', daysFromUploadingToHiding: 5, daysFromHidingToDeleting: 1, daysFromStartingToCancelingUnfinishedLargeFiles: 1 }, { fileNamePrefix: 'tombstones/', daysFromUploadingToHiding: 30, daysFromHidingToDeleting: 1 }]);
    expect(w.buckets.map((b) => ((b.corsRules ?? []) as { allowedOrigins: string[] }[]).flatMap((r) => r.allowedOrigins))).toEqual([['https://fhr-web.pages.dev'], []]);
    expect(Object.keys(BUCKETS)).toEqual(['docs', 'backups']);
  });

  it('makes four narrow keys: no backup key can read or delete, and only the document key sees the reports', async () => {
    const w = world();
    await setUp(w.io);
    expect(w.keys.map((k) => [k.keyName, k.capabilities, k.bucketIds, k.namePrefix])).toEqual([
      ['fhr-documents', ['listFiles', 'readFiles', 'writeFiles', 'deleteFiles'], ['b1'], undefined], ['fhr-backup', ['listFiles', 'writeFiles'], ['b2'], 'db-'],
      ['fhr-usage', ['listFiles'], ['b1', 'b2'], undefined], ['fhr-tombstones', ['writeFiles'], ['b2'], 'tombstones/'],
    ]);
  });

  it('puts each value in its place: variables in the repository, secrets in ops, the rest on the clipboard, which it clears', async () => {
    const w = world();
    await setUp(w.io);
    const set = Object.fromEntries(w.gh.filter((g) => g.args[1] === 'set').map((g) => [g.args[2], { kind: g.args[0], env: g.args.includes('--env') ? g.args[g.args.indexOf('--env') + 1] : 'repository', value: g.input }]));
    expect(set).toEqual({
      B2_S3_ENDPOINT: { kind: 'variable', env: 'repository', value: S3 }, B2_REGION: { kind: 'variable', env: 'repository', value: 'eu-central-003' },
      B2_BACKUP_BUCKET: { kind: 'variable', env: 'repository', value: 'fhr-db-backups-abc123' }, B2_DOCS_BUCKET: { kind: 'variable', env: 'repository', value: 'fhr-documents-overflow-abc123' },
      VITE_STORAGE_ORIGINS: { kind: 'variable', env: 'repository', value: `https://cfaccount.r2.cloudflarestorage.com ${S3}` },
      B2_BACKUP_KEY_ID: { kind: 'secret', env: 'ops', value: 'id4' }, B2_BACKUP_APPLICATION_KEY: { kind: 'secret', env: 'ops', value: 'key4-SECRET' },
      B2_USAGE_KEY_ID: { kind: 'secret', env: 'ops', value: 'id5' }, B2_USAGE_APPLICATION_KEY: { kind: 'secret', env: 'ops', value: 'key5-SECRET' },
    });
    expect(w.pasted()).toEqual({
      WEB_ORIGIN, B2_S3_ENDPOINT: S3, B2_REGION: 'eu-central-003', B2_DOCS_BUCKET: 'fhr-documents-overflow-abc123', B2_DOCS_KEY_ID: 'id3', B2_DOCS_APPLICATION_KEY: 'key3-SECRET', R2_ROUTING_THRESHOLD_BYTES: '9000000000',
      B2_TOMBSTONE_BUCKET: 'fhr-db-backups-abc123', B2_TOMBSTONE_KEY_ID: 'id6', B2_TOMBSTONE_APPLICATION_KEY: 'key6-SECRET', RATE_LIMIT_HMAC_KEY: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(w.copied.at(-1)).toBe('');
    expect(w.said.at(-1)).toMatch(/Clear all[\s\S]*Generate New Master Application Key/);
  });

  it('never shows a key: not on the screen, not on a command line, and the master key is typed unseen', async () => {
    const w = world();
    await setUp(w.io);
    expect(w.said.join('\n')).not.toContain('SECRET');
    expect(w.said.join('\n')).not.toContain(w.pasted().RATE_LIMIT_HMAC_KEY!);
    expect(w.gh.flatMap((g) => g.args).join(' ')).not.toContain('SECRET');
    expect(w.questions.map((q) => q.hidden)).toEqual([true, true, false, false]);
  });

  it('run again: the same buckets, new keys, the old ones gone after the new ones are saved, and the rate key stays', async () => {
    const w = world();
    await setUp(w.io);
    const before = w.keys.map((k) => k.applicationKeyId);
    w.keys.push({ applicationKeyId: 'other', applicationKey: 'x', keyName: 'someone-else', capabilities: [], bucketIds: [] });
    const again = world({ buckets: w.buckets, keys: w.keys, answers: ['master-id', 'master-SECRET', 'yes', 'no', 'yes'] });
    again.io.random = () => 'zzz999';
    await setUp(again.io);
    expect(again.buckets.map((b) => b.bucketName)).toEqual(['fhr-documents-overflow-abc123', 'fhr-db-backups-abc123']);
    expect(again.keys).toHaveLength(Object.keys(KEYS).length + 1);
    expect(again.keys.filter((k) => before.includes(k.applicationKeyId))).toEqual([]);
    expect(again.keys.some((k) => k.applicationKeyId === 'other')).toBe(true);
    expect(again.pasted()).not.toHaveProperty('RATE_LIMIT_HMAC_KEY');
    // "no" to the last question: the values are on the clipboard once more
    expect(again.copied.slice(0, 2).every((t) => t.includes('B2_DOCS_KEY_ID='))).toBe(true);
  });

  it('an account outside Europe, a narrow key or a wrong key: it stops before it changes anything', async () => {
    for (const o of [{ s3: 'https://s3.us-west-004.backblazeb2.com' }, { capabilities: ['listFiles'] }, { answers: ['master-id', 'wrong'] }]) {
      const w = world(o);
      await expect(setUp(w.io)).rejects.toBeInstanceOf(Stop);
      expect([w.buckets, w.keys, w.copied, w.gh.filter((g) => g.args[1] === 'set')]).toEqual([[], [], [''], []]);
    }
  });

  it('when GitHub refuses a value it says which, and the old keys still work', async () => {
    const old: Key = { applicationKeyId: 'old', applicationKey: 'y', keyName: 'fhr-backup', capabilities: [], bucketIds: [] };
    const w = world({ ghFails: 'B2_USAGE_KEY_ID', keys: [old] });
    await expect(setUp(w.io)).rejects.toThrow(/did not take B2_USAGE_KEY_ID/);
    expect(w.keys).toContain(old);
  });

  it('stopped at the last question, with the keys on the clipboard: the clipboard is emptied and the master key is to be ended', async () => {
    const w = world();
    const ask = w.io.ask;
    w.io.ask = async (q, o) => { if (q.startsWith('Are they all')) throw new Stop('Stopped.'); return ask(q, o); };
    await expect(setUp(w.io)).rejects.toThrow('Stopped.');
    expect(w.copied.at(-2)).toContain('SECRET');
    expect(w.copied.at(-1)).toBe('');
    expect(w.said.at(-1)).toMatch(/Generate New Master Application Key/);
  });

  it('a typing mistake is no answer: it asks again, and makes no new rate key', async () => {
    const w = world({ answers: ['master-id', 'master-SECRET', 'yess', '', 'yes', 'yes'] });
    await setUp(w.io);
    expect(w.pasted()).not.toHaveProperty('RATE_LIMIT_HMAC_KEY');
  });

  it('a refused upload rule does not stop the rest, and Backblaze\'s own text is not repeated', async () => {
    const w = world({ refuseRule: true });
    await setUp(w.io);
    expect(w.keys).toHaveLength(4);
    expect(w.said.join('\n')).toMatch(/refused to take the web upload rule \(bad_request\)[\s\S]*does not answer the web app yet/);
    expect(w.said.join('\n')).not.toContain('SECRET');
  });

  it('an answer without a code gives the HTTP status', async () => {
    const w = world();
    w.io.fetch = async () => new Response('busy', { status: 503 });
    await expect(setUp(w.io)).rejects.toThrow(/refused to sign in \(503\)/);
  });

  it('says so when Backblaze does not answer the web app', async () => {
    const w = world({ rule: false });
    await setUp(w.io);
    expect(w.said.join('\n')).toMatch(/does not answer the web app yet/);
  });
});
