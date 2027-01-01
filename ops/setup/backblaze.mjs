// For the owner, on their own computer: sets up Backblaze in one go (docs/OWNER_RELEASE_SETUP.md, group 2). Run in the repository folder: node ops/setup/backblaze.mjs
// It makes two private buckets in Europe with their deletion rules and the web app's upload rule, and four narrow keys. Then it puts the GitHub values in GitHub
// (with the owner's own `gh`) and the Supabase values on the clipboard. It can be run again: it keeps the buckets and replaces the keys.
// Keys are never printed and never written to a file. Nothing is sent anywhere but to Backblaze and, through gh, to GitHub.
// API: https://www.backblaze.com/apidocs (b2_authorize_account, b2_list_buckets, b2_create_bucket, b2_update_bucket, b2_create_key, b2_list_keys, b2_delete_key; read 1 Jan 2027).
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

const REPO = 'rahuldawda/family-health-records';
export const WEB_ORIGIN = 'https://fhr-web.pages.dev';
const AUTHORIZE = 'https://api.backblazeb2.com/b2api/v4/b2_authorize_account';
/** Bucket names are shared by everyone at Backblaze, so each gets six random characters at the end. */
export const BUCKETS = {
  docs: {
    prefix: 'fhr-documents-overflow-',
    // a hidden (deleted) report leaves after a day. Uploading to hiding stays null: a number there would delete live reports
    lifecycleRules: [{ fileNamePrefix: '', daysFromUploadingToHiding: null, daysFromHidingToDeleting: 1 }],
    corsRules: [{ corsRuleName: 'web', allowedOrigins: [WEB_ORIGIN], allowedOperations: ['s3_put', 's3_get'], allowedHeaders: ['content-type'], maxAgeSeconds: 3600 }],
  },
  backups: {
    prefix: 'fhr-db-backups-',
    // no rule with an empty prefix: it would delete the deletion markers too early
    lifecycleRules: [
      { fileNamePrefix: 'db-', daysFromUploadingToHiding: 5, daysFromHidingToDeleting: 1 },
      { fileNamePrefix: 'tombstones/', daysFromUploadingToHiding: 30, daysFromHidingToDeleting: 1 },
    ],
    corsRules: [],
  },
};
export const KEYS = {
  docs: { keyName: 'fhr-documents', buckets: ['docs'], capabilities: ['listFiles', 'readFiles', 'writeFiles', 'deleteFiles'] },
  backup: { keyName: 'fhr-backup', buckets: ['backups'], capabilities: ['listFiles', 'writeFiles'] },
  usage: { keyName: 'fhr-usage', buckets: ['docs', 'backups'], capabilities: ['listFiles'] },
  tombstones: { keyName: 'fhr-tombstones', buckets: ['backups'], capabilities: ['writeFiles'], namePrefix: 'tombstones/' },
};

/** A message for the owner: what went wrong and what to do. Never holds a key. */
export class Stop extends Error {}

const basic = (id, key) => `Basic ${Buffer.from(`${id}:${key}`).toString('base64')}`;

async function answer(res, what) {
  const body = await res.json().catch(() => ({}));
  if (res.ok) return body;
  throw new Stop(`Backblaze refused to ${what}: ${body.code ?? res.status}. ${typeof body.message === 'string' ? body.message : ''}`.trim());
}

/** @param io { fetch, gh(args, input) -> { ok, out }, copy(text) -> boolean, ask(question, { hidden }) -> text, say(text), wait(ms), random() } */
export async function setUp(io) {
  const accountId = io.gh(['variable', 'get', 'CLOUDFLARE_ACCOUNT_ID', '--repo', REPO]);
  if (!accountId.ok || !accountId.out.trim()) throw new Stop('I could not read CLOUDFLARE_ACCOUNT_ID from GitHub. Is round 1 done, and does "gh auth status" say that you are logged in?');

  io.say('Paste the two values from the Backblaze page "Application Keys". The second one stays invisible while you paste.');
  const id = (await io.ask('keyID: ', { hidden: false })).trim();
  const key = (await io.ask('applicationKey: ', { hidden: true })).trim();
  const account = await answer(await io.fetch(AUTHORIZE, { headers: { authorization: basic(id, key) } }), 'sign in');
  const { apiUrl, s3ApiUrl, allowed } = account.apiInfo.storageApi;
  const region = /^https:\/\/s3\.(eu-[a-z0-9-]+)\.backblazeb2\.com$/.exec(s3ApiUrl)?.[1];
  if (!region) throw new Stop(`This Backblaze account is not in Europe (${s3ApiUrl}). Nothing was changed. A new account with the region "EU Central" is needed; tell the team lead.`);
  for (const need of ['listBuckets', 'writeBuckets', 'listKeys', 'writeKeys', 'deleteKeys']) if (!allowed.capabilities.includes(need)) throw new Stop('This is not the master key. On the page "Application Keys", use the button "Generate New Master Application Key".');
  const call = async (name, body, what) => answer(await io.fetch(`${apiUrl}/b2api/v4/${name}`, { method: 'POST', headers: { authorization: account.authorizationToken, 'content-type': 'application/json' }, body: JSON.stringify({ accountId: account.accountId, ...body }) }), what);

  const existing = (await call('b2_list_buckets', {}, 'list the buckets')).buckets;
  const buckets = {};
  for (const [part, { prefix, lifecycleRules, corsRules }] of Object.entries(BUCKETS)) {
    const found = existing.filter((b) => b.bucketName.startsWith(prefix));
    if (found.length > 1) throw new Stop(`There are ${found.length} buckets that start with ${prefix}. Tell the team lead; nothing was changed for it.`);
    const rules = { bucketType: 'allPrivate', lifecycleRules, corsRules };
    buckets[part] = found[0]
      ? await call('b2_update_bucket', { bucketId: found[0].bucketId, ...rules }, 'change a bucket')
      : await call('b2_create_bucket', { bucketName: `${prefix}${io.random()}`, ...rules }, 'make a bucket');
    if (buckets[part].bucketType !== 'allPrivate') throw new Stop(`The bucket ${buckets[part].bucketName} is not private. Tell the team lead.`);
    io.say(`✔ bucket ${buckets[part].bucketName}: private, in ${region}`);
  }

  const old = [];
  for (let start; ;) {
    const page = await call('b2_list_keys', { maxKeyCount: 1000, ...(start ? { startApplicationKeyId: start } : {}) }, 'list the keys');
    old.push(...page.keys.filter((k) => Object.values(KEYS).some((w) => w.keyName === k.keyName)));
    start = page.nextApplicationKeyId;
    if (!start) break;
  }
  const keys = {};
  for (const [part, want] of Object.entries(KEYS)) {
    keys[part] = await call('b2_create_key', { keyName: want.keyName, capabilities: want.capabilities, bucketIds: want.buckets.map((b) => buckets[b].bucketId), ...(want.namePrefix ? { namePrefix: want.namePrefix } : {}) }, 'make a key');
    await answer(await io.fetch(AUTHORIZE, { headers: { authorization: basic(keys[part].applicationKeyId, keys[part].applicationKey) } }), `accept the new key ${want.keyName}`);
    io.say(`✔ key ${want.keyName}`);
  }

  const github = [
    ['variable', 'B2_S3_ENDPOINT', s3ApiUrl], ['variable', 'B2_REGION', region], ['variable', 'B2_BACKUP_BUCKET', buckets.backups.bucketName], ['variable', 'B2_DOCS_BUCKET', buckets.docs.bucketName],
    ['variable', 'VITE_STORAGE_ORIGINS', `https://${accountId.out.trim()}.r2.cloudflarestorage.com ${s3ApiUrl}`],
    ['secret', 'B2_BACKUP_KEY_ID', keys.backup.applicationKeyId], ['secret', 'B2_BACKUP_APPLICATION_KEY', keys.backup.applicationKey],
    ['secret', 'B2_USAGE_KEY_ID', keys.usage.applicationKeyId], ['secret', 'B2_USAGE_APPLICATION_KEY', keys.usage.applicationKey],
  ];
  // the value goes in on standard input, never on the command line, where other programs could read it
  for (const [kind, name, value] of github) if (!io.gh([kind, 'set', name, '--repo', REPO, ...(kind === 'secret' ? ['--env', 'ops'] : [])], value).ok) throw new Stop(`GitHub did not take ${name}. Check "gh auth status", then run this again: that is safe.`);
  io.say(`✔ GitHub: ${github.length} settings saved`);

  const supabase = [
    ['WEB_ORIGIN', WEB_ORIGIN], ['B2_S3_ENDPOINT', s3ApiUrl], ['B2_REGION', region], ['B2_DOCS_BUCKET', buckets.docs.bucketName],
    ['B2_DOCS_KEY_ID', keys.docs.applicationKeyId], ['B2_DOCS_APPLICATION_KEY', keys.docs.applicationKey], ['R2_ROUTING_THRESHOLD_BYTES', '9000000000'],
    ['B2_TOMBSTONE_BUCKET', buckets.backups.bucketName], ['B2_TOMBSTONE_KEY_ID', keys.tombstones.applicationKeyId], ['B2_TOMBSTONE_APPLICATION_KEY', keys.tombstones.applicationKey],
  ];
  // a new value would break an open invite that hands a profile over, so an existing one stays
  const has = (await io.ask('Look at the Supabase secrets page. Is RATE_LIMIT_HMAC_KEY in its list already? Type yes or no: ', { hidden: false })).trim().toLowerCase();
  if (has !== 'yes') supabase.push(['RATE_LIMIT_HMAC_KEY', randomBytes(32).toString('hex')]);
  if (!io.copy(supabase.map(([n, v]) => `${n}=${v}`).join('\n'))) throw new Stop('The values could not be put on the clipboard. Tell the team lead; running this again is safe.');
  io.say(`\n${supabase.length} values for Supabase are on your clipboard now. On the Supabase secrets page:\n  1. Click in the first empty "Key" box and press Ctrl+V. The boxes fill themselves.\n  2. Click Save.\n  3. Check that these names are in the list: ${supabase.map(([n]) => n).join(', ')}`);
  for (;;) {
    const saved = (await io.ask('Are they all in the list? Type yes when they are: ', { hidden: false })).trim().toLowerCase();
    if (saved === 'yes') break;
    io.copy(supabase.map(([n, v]) => `${n}=${v}`).join('\n'));
    io.say('I put them on the clipboard again. If it does not work, press Ctrl+C here and send the team lead a picture of the page without the values.');
  }
  io.copy(' ');

  for (const k of old) await call('b2_delete_key', { applicationKeyId: k.applicationKeyId }, 'remove an old key');
  if (old.length) io.say(`✔ ${old.length} older keys removed`);

  io.say(await webRule(io, `${s3ApiUrl}/${buckets.docs.bucketName}/check`) ? '✔ the web app may upload to Backblaze' : '✖ Backblaze does not answer the web app yet. Tell the team lead; everything else is done.');
  io.say('\nDone. Backblaze is ready. You can close this window.');
}

/** What a browser asks before it uploads: may this page do that? A new rule can take a moment. */
async function webRule(io, url) {
  for (let i = 0; i < 6; i += 1) {
    const res = await io.fetch(url, { method: 'OPTIONS', headers: { origin: WEB_ORIGIN, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'content-type' } }).catch(() => undefined);
    if (res?.ok && res.headers.get('access-control-allow-origin') === WEB_ORIGIN) return true;
    await io.wait(5000);
  }
  return false;
}

function ask(question, { hidden }) {
  return new Promise((resolve, reject) => {
    let quiet = false;
    const output = new Writable({ write(chunk, _, done) { if (!quiet) process.stdout.write(chunk); done(); } });
    const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
    rl.on('SIGINT', () => { rl.close(); reject(new Stop('Stopped. Running this again is safe.')); });
    rl.question(question, (text) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(text); });
    quiet = hidden;
  });
}

if (import.meta.main ?? process.argv[1]?.endsWith('backblaze.mjs')) {
  const copiers = { win32: ['clip'], darwin: ['pbcopy'] };
  const io = {
    fetch, ask, say: (t) => console.log(t), wait: (ms) => new Promise((r) => { setTimeout(r, ms); }), random: () => randomBytes(3).toString('hex'),
    gh: (args, input) => { const r = spawnSync('gh', args, { input, encoding: 'utf8' }); return { ok: r.status === 0, out: r.stdout ?? '' }; },
    copy: (text) => { const [cmd, ...args] = copiers[process.platform] ?? ['xclip', '-selection', 'clipboard']; return spawnSync(cmd, args, { input: text }).status === 0; },
  };
  try { await setUp(io); } catch (e) {
    console.error(`\n✖ ${e instanceof Stop ? e.message : `Something unexpected happened (${e?.name}). Send the team lead this line.`}`);
    process.exitCode = 1;
  }
}
