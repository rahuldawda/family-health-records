// For the owner, on their own computer: sets up Backblaze in one go (docs/OWNER_RELEASE_SETUP.md, group 2). Run in the repository folder: node ops/setup/backblaze.mjs
// It makes two private buckets in Europe with their deletion rules and the web app's upload rule, and four narrow keys. Then it puts the GitHub values in GitHub
// (with the owner's own `gh`) and the Supabase values on the clipboard. It can be run again: it keeps the buckets and replaces the keys.
// Keys are never printed and never written to a file; the clipboard is emptied at the end, also after a failure. Nothing is sent anywhere but to Backblaze and, through gh, to GitHub.
// API: https://www.backblaze.com/apidocs (b2_authorize_account, b2_list_buckets, b2_create_bucket, b2_update_bucket, b2_create_key, b2_list_keys, b2_delete_key; read 1 Jan 2027).
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

export const REPO = 'rahuldawda/family-health-records';
export const WEB_ORIGIN = 'https://fhr-web.pages.dev';
const AUTHORIZE = 'https://api.backblazeb2.com/b2api/v4/b2_authorize_account';
/** Bucket names are shared by everyone at Backblaze, so each gets six random characters at the end. */
export const BUCKETS = {
  docs: {
    prefix: 'fhr-documents-overflow-',
    // a hidden (deleted) report leaves after a day. Uploading to hiding stays null: a number there would delete live reports
    lifecycleRules: [{ fileNamePrefix: '', daysFromUploadingToHiding: null, daysFromHidingToDeleting: 1 }],
    corsRules: [{ corsRuleName: 'fhr-web-upload', allowedOrigins: [WEB_ORIGIN], allowedOperations: ['s3_put', 's3_get'], allowedHeaders: ['content-type'], maxAgeSeconds: 3600 }],
  },
  backups: {
    prefix: 'fhr-db-backups-',
    // no rule with an empty prefix: it would delete the deletion markers too early
    lifecycleRules: [
      { fileNamePrefix: 'db-', daysFromUploadingToHiding: 5, daysFromHidingToDeleting: 1, daysFromStartingToCancelingUnfinishedLargeFiles: 1 },
      { fileNamePrefix: 'tombstones/', daysFromUploadingToHiding: 30, daysFromHidingToDeleting: 1 },
    ],
  },
};
export const KEYS = {
  docs: { keyName: 'fhr-documents', buckets: ['docs'], capabilities: ['listFiles', 'readFiles', 'writeFiles', 'deleteFiles'] },
  backup: { keyName: 'fhr-backup', buckets: ['backups'], capabilities: ['listFiles', 'writeFiles'], namePrefix: 'db-' },
  usage: { keyName: 'fhr-usage', buckets: ['docs', 'backups'], capabilities: ['listFiles'] },
  tombstones: { keyName: 'fhr-tombstones', buckets: ['backups'], capabilities: ['writeFiles'], namePrefix: 'tombstones/' },
};

/** The one place that holds this number is packages/core (STORY-099 AC4). It is read as text, not imported, so that this runs with a Node that can't load TypeScript. */
function routingThreshold() {
  const found = /^const DEFAULT_THRESHOLD_BYTES = ([0-9_]+);$/m.exec(readFileSync(new URL('../../packages/core/src/storage-config.ts', import.meta.url), 'utf8'));
  if (!found) throw new Stop('The storage limit is missing from packages/core/src/storage-config.ts. Tell the team lead.');
  return found[1].replaceAll('_', '');
}

/** A message for the owner: what went wrong and what to do. Never holds a key. */
export class Stop extends Error {}

const basic = (id, key) => `Basic ${Buffer.from(`${id}:${key}`).toString('base64')}`;

async function answer(res, what) {
  const body = await res.json().catch(() => ({}));
  if (res.ok) return body;
  throw new Stop(`Backblaze refused to ${what} (${typeof body.code === 'string' && /^[a-z0-9_]{1,60}$/.test(body.code) ? body.code : res.status}). Send the team lead this line. Running this again is safe.`);
}

/** @param io { fetch, gh(args, input) -> { ok, out }, copy(text) -> boolean, clear() -> boolean, ask(question, { hidden }) -> text, say(text), wait(ms), random() } */
export async function setUp(io) {
  let started = false;
  try { await work(io, () => { started = true; }); } finally { if (started) leave(io); }
}

/** The end of every run that may have seen a key, also a stopped one. */
export function leave(io) {
  const cleared = io.clear();
  io.say(`\n${cleared ? 'The clipboard is empty again.' : 'The clipboard could not be emptied: copy any other word now.'} Two last things, so that no key stays around:
  1. Press the Windows key + V. If a list opens, click "Clear all".
  2. On the Backblaze page "Application Keys", click "Generate New Master Application Key" once more, and do not copy the new one. That ends the key you pasted here. The app's own keys keep working.`);
}

export const yesOrNo = async (io, question) => {
  for (;;) {
    const text = (await io.ask(question, { hidden: false })).trim().toLowerCase();
    if (text === 'yes' || text === 'no') return text === 'yes';
    io.say('Please type yes or no.');
  }
};

async function work(io, start) {
  const threshold = routingThreshold(); // first, so that a missing one stops before anything is made
  const accountId = io.gh(['variable', 'get', 'CLOUDFLARE_ACCOUNT_ID', '--repo', REPO]);
  if (!accountId.ok || !accountId.out.trim()) throw new Stop('I could not read CLOUDFLARE_ACCOUNT_ID from GitHub. Is round 1 done, and does "gh auth status" say that you are logged in?');

  io.say('Paste the two values from the Backblaze page "Application Keys". They stay invisible while you paste: press Enter after each.');
  start();
  const id = (await io.ask('keyID: ', { hidden: true })).trim();
  const key = (await io.ask('applicationKey: ', { hidden: true })).trim();
  const account = await answer(await io.fetch(AUTHORIZE, { headers: { authorization: basic(id, key) } }), 'sign in');
  const { apiUrl, s3ApiUrl, allowed } = account.apiInfo.storageApi;
  const region = /^https:\/\/s3\.(eu-[a-z0-9-]+)\.backblazeb2\.com$/.exec(s3ApiUrl)?.[1];
  if (!region) throw new Stop(`This Backblaze account is not in Europe (${s3ApiUrl}). Nothing was changed. A new account with the region "EU Central" is needed; tell the team lead.`);
  for (const need of ['listBuckets', 'writeBuckets', 'listKeys', 'writeKeys', 'deleteKeys']) if (!allowed.capabilities.includes(need)) throw new Stop('This is not the master key. On the page "Application Keys", use the button "Generate New Master Application Key".');
  const call = async (name, body, what) => answer(await io.fetch(`${apiUrl}/b2api/v4/${name}`, { method: 'POST', headers: { authorization: account.authorizationToken, 'content-type': 'application/json' }, body: JSON.stringify({ accountId: account.accountId, ...body }) }), what);

  const existing = (await call('b2_list_buckets', {}, 'list the buckets')).buckets;
  const buckets = {};
  for (const [part, { prefix, lifecycleRules }] of Object.entries(BUCKETS)) {
    const found = existing.filter((b) => b.bucketName.startsWith(prefix));
    if (found.length > 1) throw new Stop(`There are ${found.length} buckets that start with ${prefix}. Tell the team lead; nothing was changed for it.`);
    const rules = { bucketType: 'allPrivate', lifecycleRules };
    buckets[part] = found[0]
      ? await call('b2_update_bucket', { bucketId: found[0].bucketId, ...rules }, 'change a bucket')
      : await call('b2_create_bucket', { bucketName: `${prefix}${io.random()}`, ...rules }, 'make a bucket');
    if (buckets[part].bucketType !== 'allPrivate') throw new Stop(`The bucket ${buckets[part].bucketName} is not private. Tell the team lead.`);
    io.say(`✔ bucket ${buckets[part].bucketName}: private, in ${region}`);
  }

  // on its own, so that a refusal does not stop the rest
  const ruled = await call('b2_update_bucket', { bucketId: buckets.docs.bucketId, corsRules: BUCKETS.docs.corsRules }, 'take the web upload rule').then(() => true, (e) => { io.say(`✖ ${e.message}`); return false; });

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
    ['B2_DOCS_KEY_ID', keys.docs.applicationKeyId], ['B2_DOCS_APPLICATION_KEY', keys.docs.applicationKey], ['R2_ROUTING_THRESHOLD_BYTES', threshold],
    ['B2_TOMBSTONE_BUCKET', buckets.backups.bucketName], ['B2_TOMBSTONE_KEY_ID', keys.tombstones.applicationKeyId], ['B2_TOMBSTONE_APPLICATION_KEY', keys.tombstones.applicationKey],
  ];
  // a new value would break an open invite that hands a profile over, so an existing one stays
  if (!await yesOrNo(io, 'Look at the Supabase secrets page. Is RATE_LIMIT_HMAC_KEY in its list already? Type yes or no: ')) supabase.push(['RATE_LIMIT_HMAC_KEY', randomBytes(32).toString('hex')]);
  if (!io.copy(supabase.map(([n, v]) => `${n}=${v}`).join('\n'))) throw new Stop('The values could not be put on the clipboard. Tell the team lead; running this again is safe.');
  io.say(`\n${supabase.length} values for Supabase are on your clipboard now. On the Supabase secrets page:\n  1. Click in the first empty "Key" box and press Ctrl+V. The boxes fill themselves.\n  2. Click Save.\n  3. Check that these names are in the list: ${supabase.map(([n]) => n).join(', ')}`);
  while (!await yesOrNo(io, 'Are they all in the list now? Type yes or no: ')) {
    io.copy(supabase.map(([n, v]) => `${n}=${v}`).join('\n'));
    io.say('I put them on the clipboard again. If it does not work, press Ctrl+C here and send the team lead a picture of the page without the values.');
  }
  io.clear();

  for (const k of old) await call('b2_delete_key', { applicationKeyId: k.applicationKeyId }, 'remove an old key');
  if (old.length) io.say(`✔ ${old.length} older keys removed`);

  io.say(ruled && await webRule(io, `${s3ApiUrl}/${buckets.docs.bucketName}/check`) ? '✔ the web app may upload to Backblaze' : '✖ Backblaze does not answer the web app yet. Tell the team lead; everything else is done.');
  io.say('\nDone. Backblaze is ready.');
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

export function ask(question, { hidden }) {
  return new Promise((resolve, reject) => {
    let quiet = false, answered = false;
    const output = new Writable({ write(chunk, _, done) { if (!quiet) process.stdout.write(chunk); done(); } });
    const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
    // Ctrl+C, and Ctrl+D or a closed input
    rl.on('SIGINT', () => rl.close());
    rl.on('close', () => { if (!answered) reject(new Stop('Stopped. Running this again is safe.')); });
    rl.question(question, (text) => { answered = true; rl.close(); if (hidden) process.stdout.write('\n'); resolve(text); });
    quiet = hidden;
  });
}

const powershell = (script, input) => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', `$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Windows.Forms; ${script}`], { input, encoding: 'utf8' });

/** Windows keeps a clipboard history and can send it to other devices. These three formats keep a text out of both:
 *  https://learn.microsoft.com/windows/win32/dataxchg/clipboard-formats#cloud-clipboard-and-clipboard-history-formats (read 1 Jan 2027). */
export function copy(text) {
  if (process.platform !== 'win32') return spawnSync(process.platform === 'darwin' ? 'pbcopy' : 'xclip', process.platform === 'darwin' ? [] : ['-selection', 'clipboard'], { input: text }).status === 0;
  return powershell(`$d = New-Object System.Windows.Forms.DataObject; $d.SetText([Console]::In.ReadToEnd());
    foreach ($f in 'ExcludeClipboardContentFromMonitorProcessing', 'CanIncludeInClipboardHistory', 'CanUploadToCloudClipboard') { $d.SetData($f, (New-Object System.IO.MemoryStream (, [byte[]](0, 0, 0, 0)))) };
    [System.Windows.Forms.Clipboard]::SetDataObject($d, $true)`, text).status === 0;
}
/** Empties the clipboard and looks whether it is empty. */
export function clear() {
  if (process.platform !== 'win32') return copy('');
  return powershell('[System.Windows.Forms.Clipboard]::Clear(); if ([System.Windows.Forms.Clipboard]::ContainsText()) { exit 1 }').status === 0;
}

if (import.meta.main ?? process.argv[1]?.endsWith('backblaze.mjs')) {
  const io = {
    fetch, ask, say: (t) => console.log(t), wait: (ms) => new Promise((r) => { setTimeout(r, ms); }), random: () => randomBytes(3).toString('hex'),
    gh: (args, input) => { const r = spawnSync('gh', args, { input, encoding: 'utf8' }); return { ok: r.status === 0, out: r.stdout ?? '' }; },
    copy, clear,
  };
  try {
    // without a real terminal the window itself may show what is typed
    if (!process.stdin.isTTY) throw new Stop('Please run this in PowerShell, typed by hand.');
    // Ctrl+C while Backblaze or GitHub is answering, when no question is open
    process.once('SIGINT', () => { leave(io); console.error('\n✖ Stopped. Running this again is safe.'); process.exit(1); });
    await setUp(io);
  } catch (e) {
    console.error(`\n✖ ${e instanceof Stop ? e.message : `Something unexpected happened (${e?.name}). Send the team lead this line.`}`);
    process.exitCode = 1;
  }
}
