// For the owner, on their own computer: makes the backup key and the app's signing key in one go (docs/OWNER_RELEASE_SETUP.md, group 5).
// Run in the repository folder: node ops/setup/keys.mjs   It needs `age` 1.4.0 or later, `keytool` (any JDK from 17) and the owner's own `gh`.
// Both keys are made in the folder fhr-keys in the owner's home folder, each locked with a password that the owner makes up. From there the owner puts the locked
// files in their own Google Drive and on their phone. The helper compares what comes back from Drive, and only then offers to delete the keys from this computer.
// The unlocked backup key exists only in memory, never in a file. Passwords are typed unseen and reach age and keytool through the environment, never a command line.
// GitHub gets the signing key with its password (environment `production`, read by release.yml) and, once a copy is proven, the public half of the backup key.
// It can be run again: it never replaces a key that exists, here or in GitHub.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { ask, REPO, Stop, yesOrNo } from './backblaze.mjs';

export const FILES = { backup: 'fhr-backup-key.txt.age', signing: 'fhr-release.jks', fingerprints: 'fhr-fingerprints.txt' };
export const ALIAS = 'fhr';
const SIGNING_SECRETS = ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];
const MIN = 16;
const REOPEN = 'Close PowerShell, open it again and run this again. If it says this a second time, send the team lead this line.';

/** @param io { home, run(program, args, { input, env }) -> { ok, out, missing }, ask(question, { hidden }) -> text, say(text), show(folder), downloads() -> folders, fromGoogle(file) -> boolean } */
export async function makeKeys(io) {
  for (const [program, args] of [['age', ['--version']], ['age-keygen', ['--version']], ['age-plugin-batchpass', ['--help']], ['keytool', ['-help']]]) {
    if (io.run(program, args, {}).missing) throw new Stop(`The program ${program} is not there yet. ${REOPEN}`);
  }
  const dir = join(io.home, 'fhr-keys');
  for (let d = dir; ; d = dirname(d)) {
    if (existsSync(join(d, '.git'))) throw new Stop(`The folder ${dir} is inside a git folder (${d}), and keys must never be. Tell the team lead.`);
    if (d === dirname(d)) break;
  }
  const at = (name) => join(dir, name);
  const inGitHub = { variables: names(io, ['variable', 'list']), secrets: names(io, ['secret', 'list', '--env', 'production']) };
  const backupSaved = inGitHub.variables.includes('BACKUP_AGE_RECIPIENTS'), signingSaved = SIGNING_SECRETS.every((n) => inGitHub.secrets.includes(n));
  const here = { backup: existsSync(at(FILES.backup)), signing: existsSync(at(FILES.signing)) };
  if (backupSaved && signingSaved && !here.backup && !here.signing) { io.say('Both keys are in use already, and no longer on this computer. There is nothing to do.'); return true; }
  // a second key would lock the family out of the older backups, or make every phone install the app again
  const again = (name) => new Stop(`GitHub already has this key, but ${name} is not in ${dir}. Do not make a new one. Put the file from your Google Drive there and run this again, or tell the team lead.`);
  if (backupSaved && !here.backup) throw again(FILES.backup);
  if (inGitHub.secrets.some((n) => SIGNING_SECRETS.includes(n)) && !here.signing) throw again(FILES.signing);
  io.say('If an employer manages this computer, its administrators may be able to see what you type here and to keep copies of files, also after they are deleted.\nYour employer must allow the two programs this needs, and your own Google Drive.');
  if (!await yesOrNo(io, 'Do you want to go on, on this computer? Type yes or no: ')) { io.say('Nothing was made. Run this on another computer, or ask the team lead.'); return false; }
  mkdirSync(dir, { recursive: true, mode: 0o700 });

  io.say(here.backup && here.signing ? `Your two keys are already in ${dir} and stay as they are. Please type their passwords. You see nothing while you type: that is normal.\n` : `This makes two keys. Each gets its own password, which you make up now: at least ${MIN} characters, for example five words with spaces. Use none that you use elsewhere.
Write both down first, on paper or in a password manager outside the Google account you will use, as "FHR backup password" and "FHR signing password".
Nobody can get them back for you, and the team lead must never see them. You see nothing while you type: that is normal.\n`);

  const recipient = await backupKey(io, at(FILES.backup));
  if (backupSaved && io.run('gh', ['variable', 'get', 'BACKUP_AGE_RECIPIENTS', '--repo', REPO], {}).out.trim() !== recipient.line) throw new Stop(`GitHub has another backup key than ${dir}. Nothing was changed. Tell the team lead.`);
  const { password, prints } = await signingKey(io, at(FILES.signing), recipient.password);
  const note = `The fingerprints of the app's signing key. They are public, not secret.\nSHA-1: ${prints.sha1}\nSHA-256: ${prints.sha256}\n`;
  writeFileSync(at(FILES.fingerprints), note);

  const save = (args, value, name) => { if (!io.run('gh', [...args, '--repo', REPO], { input: value }).ok) throw new Stop(`GitHub did not take ${name}. Check "gh auth status", then run this again: that is safe, your keys stay.`); };
  // all four there: they stay, because GitHub can't say whether they hold this key, and phones refuse an update signed with another one
  if (!signingSaved) {
    const values = { ANDROID_KEYSTORE_BASE64: readFileSync(at(FILES.signing)).toString('base64'), ANDROID_KEYSTORE_PASSWORD: password, ANDROID_KEY_ALIAS: ALIAS, ANDROID_KEY_PASSWORD: password };
    for (const name of SIGNING_SECRETS) save(['secret', 'set', name, '--env', 'production'], values[name], name);
  }
  io.say('✔ GitHub has the signing key');

  const copy = await copied(io, dir);
  if (!copy) {
    io.say(`\n✖ Not finished. ${backupSaved ? 'GitHub uses both keys already, but this run did not prove the copies.' : `The copies are missing: the keys are only in ${dir} now.`} Run this again when you can make the copies: it keeps the keys.`);
    return false;
  }
  if (!copy.proven) {
    io.say(`\n✖ Not finished. I can't see that the files in your Downloads folder came from Google Drive, so I delete nothing. The locked keys stay in ${dir}. Send the team lead this line.`);
    return false;
  }
  // from now on backups are locked with this key, so not before a copy of it is proven
  if (!backupSaved) save(['variable', 'set', 'BACKUP_AGE_RECIPIENTS'], recipient.line, 'BACKUP_AGE_RECIPIENTS');
  io.say('✔ GitHub has the public half of the backup key');

  io.say('\nLast check: type both passwords once more, and read them from where you wrote them down.');
  await oldPassword(io, 'backup', openBackup(io, at(FILES.backup)));
  await oldPassword(io, 'signing', openSigning(io, at(FILES.signing)));
  io.say('✔ both passwords are right');

  if (await yesOrNo(io, '\nDelete the keys from this computer now? On a computer from work: yes. Type yes or no: ')) {
    // downloads of an earlier run too, so without the time limit
    const downloaded = [FILES.backup, FILES.signing].flatMap((name) => same(readFileSync(at(name)), io.downloads(), 0));
    const left = [...downloaded, ...Object.values(FILES).map(at)].filter((file) => { try { rmSync(file, { force: true }); return false; } catch { return true; } });
    try { rmdirSync(dir); } catch { /* something else is in it: it stays */ }
    io.say(left.length ? `✖ These are open in another program. Close it and delete them yourself: ${left.join(', ')}` : '✔ deleted here. The keys are in your Google Drive and on your phone.');
  } else io.say(`The locked keys stay in ${dir}, and the files you downloaded stay too.`);

  io.say(`\n${note}\nSend the team lead a picture of these lines. They are not secret.\n\nDone.`);
  return true;
}

/** The names of the variables or secrets in GitHub; their values are never asked for. */
function names(io, args) {
  const r = io.run('gh', [...args, '--repo', REPO, '--json', 'name', '--jq', '.[].name'], {});
  if (!r.ok) throw new Stop('GitHub did not answer. Check "gh auth status", then run this again.');
  return r.out.split(/\r?\n/).filter(Boolean);
}

async function newPassword(io, what, other) {
  for (;;) {
    const first = await io.ask(`Make up the ${what} password: `, { hidden: true });
    if (!/^[\x20-\x7e]*$/.test(first) || first !== first.trim()) io.say('Please use only plain English letters, digits, signs and spaces, and no space at the start or end.');
    else if (first.length < MIN) io.say(`That is too short: at least ${MIN} characters.`);
    else if (new Set(first).size < 6) io.say('That is too easy to guess. Use several different words.');
    else if (first === other) io.say('Please use a different password than the one for the backup key.');
    else if (await io.ask(`Type the ${what} password once more: `, { hidden: true }) !== first) io.say('The two are not the same. Once again:');
    else return first;
  }
}

/** Opens an existing key with the password the owner types. */
async function oldPassword(io, what, opens) {
  for (let i = 0; i < 5; i += 1) {
    const text = await io.ask(`Your ${what} password: `, { hidden: true });
    const result = text && opens(text);
    if (result) return { password: text, result };
    io.say('That is not the right password.');
  }
  throw new Stop(`The ${what} key could not be opened. Nothing was changed. Tell the team lead.`);
}

const publicHalf = (io, secret) => { const r = io.run('age-keygen', ['-y'], { input: secret }); return r.ok && /^age1[a-z0-9]+$/.test(r.out.trim()) ? r.out.trim() : undefined; };
/** The public half, if the password opens the file. */
const openBackup = (io, path) => (password) => { const r = io.run('age', ['-d', '-j', 'batchpass', path], { env: { AGE_PASSPHRASE: password } }); return r.ok ? publicHalf(io, r.out) : undefined; };

async function backupKey(io, file) {
  if (existsSync(file)) {
    const { password, result } = await oldPassword(io, 'backup', openBackup(io, file));
    io.say('✔ the backup key you already have opens with this password');
    return { line: result, password };
  }
  const password = await newPassword(io, 'backup');
  const key = io.run('age-keygen', [], {});
  const line = key.ok ? publicHalf(io, key.out) : undefined;
  if (!line) throw new Stop('age did not make a key. Nothing was saved. Tell the team lead.');
  const fresh = `${file}.new`;
  rmSync(fresh, { force: true });
  const locked = io.run('age', ['-e', '-j', 'batchpass', '-o', fresh], { input: key.out, env: { AGE_PASSPHRASE: password } });
  if (!locked.ok || openBackup(io, fresh)(password) !== line) { rmSync(fresh, { force: true }); throw new Stop('The locked backup key could not be opened again, so it was removed. Running this again is safe; tell the team lead if it happens twice.'); }
  renameSync(fresh, file);
  io.say('✔ backup key made, locked, and opened again as a test');
  return { line, password };
}

/** The fingerprints, if the password opens the file. */
const openSigning = (io, path) => (password) => {
  const r = io.run('keytool', ['-J-Duser.language=en', '-list', '-v', '-keystore', path, '-alias', ALIAS, '-storepass:env', 'FHR_KEY_PASSWORD'], { env: { FHR_KEY_PASSWORD: password } });
  const print = (kind, pairs) => new RegExp(`\\b${kind}: ((?:[0-9A-F]{2}:){${pairs - 1}}[0-9A-F]{2})\\s`).exec(r.out)?.[1];
  const found = { sha1: print('SHA1', 20), sha256: print('SHA256', 32) };
  return r.ok && found.sha1 && found.sha256 ? found : undefined;
};

async function signingKey(io, file, backupPassword) {
  if (existsSync(file)) {
    const { password, result } = await oldPassword(io, 'signing', openSigning(io, file));
    io.say('✔ the signing key you already have opens with this password');
    return { password, prints: result };
  }
  const password = await newPassword(io, 'signing', backupPassword);
  io.say('Making the signing key. This can take a minute.');
  const fresh = `${file}.new`;
  rmSync(fresh, { force: true });
  // the name inside the key is public: anyone with the app can read it, so it holds no person's name
  const made = io.run('keytool', ['-genkeypair', '-keystore', fresh, '-storetype', 'PKCS12', '-alias', ALIAS, '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10000', '-dname', 'CN=Family Health Records', '-storepass:env', 'FHR_KEY_PASSWORD'], { env: { FHR_KEY_PASSWORD: password } });
  const prints = made.ok ? openSigning(io, fresh)(password) : undefined;
  if (!prints) { rmSync(fresh, { force: true }); throw new Stop('The signing key could not be made. Nothing was saved of it. Running this again is safe; tell the team lead if it happens twice.'); }
  renameSync(fresh, file);
  io.say('✔ signing key made, locked, and opened again as a test');
  return { password, prints };
}

/** The owner puts the locked files in their own Google Drive, takes them out again to prove it, and puts them on their phone. */
async function copied(io, dir) {
  const keys = [FILES.backup, FILES.signing];
  io.say(`\nNow two copies, outside this computer. The folder with your keys opens: ${dir}
  1. In your browser, open https://drive.google.com with your own Google account, not one from work.
  2. Make a folder "FHR keys" there and drag all three files into it. Wait until Drive says that they are uploaded.
  3. To prove the copy, download ${keys.join(' and ')} again from Drive, one at a time.`);
  io.show(dir);
  const since = Date.now() - 100; // the clock of the file system can be a few hundredths of a second behind
  let back;
  for (;;) {
    if ((await io.ask('Press Enter when both are downloaded, or type later: ', { hidden: false })).trim().toLowerCase() === 'later') return undefined;
    const folders = io.downloads();
    back = keys.map((name) => same(readFileSync(join(dir, name)), folders, since));
    const missing = keys.filter((_, i) => !back[i].length);
    if (!missing.length) break;
    io.say(`I can't find an exact copy of ${missing.join(' and ')} in your Downloads folder yet. Download it from Drive once more.`);
  }
  const proven = back.every((found) => found.some((file) => io.fromGoogle(file)));
  io.say(`${proven ? '✔ the copies came back from Google Drive, and they are exact' : 'The files are exact.'}

Now on your phone: open the Google Drive app and the folder "FHR keys", and download both keys to the phone.`);
  while (!await yesOrNo(io, 'Do you see both keys in Drive on your phone, and are both downloaded there? Type yes or no: ')) io.say('Take your time. In the app, the three dots beside a file have "Download".');
  return { proven };
}

/** Every new file in these folders with exactly this content, whatever its name: a browser can add a number to it. A file that was only copied there keeps its old time. */
function same(content, folders, since) {
  return folders.flatMap((folder) => {
    try {
      return readdirSync(folder).map((name) => join(folder, name)).filter((file) => { try { const s = statSync(file); return s.isFile() && s.mtimeMs >= since && s.size === content.length && readFileSync(file).equals(content); } catch { return false; } });
    } catch { return []; }
  });
}

/** The real programs. Nothing they print is shown, because it can hold a key. */
export function run(program, args, { input, env } = {}) {
  const r = spawnSync(program, args, { input: input ?? '', env: { ...process.env, ...env }, encoding: 'utf8', windowsHide: true });
  return { ok: r.status === 0, out: r.stdout ?? '', missing: r.error?.code === 'ENOENT' };
}
/** Where a browser puts a download. Windows knows the folder also when it was moved. */
export function downloads() {
  const r = process.platform === 'win32' ? run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "(New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path"]) : { out: '' };
  return [...new Set([r.out.trim(), join(homedir(), 'Downloads')].filter(Boolean))];
}
/** Windows notes beside a download which address it came from: https://learn.microsoft.com/openspecs/windows_protocols/ms-fscc/6e3f7352-d11c-4d76-8c39-2516a9df36e8 */
export function fromGoogle(file) {
  if (process.platform !== 'win32') return false;
  try { return /^(HostUrl|ReferrerUrl)=https:\/\/([a-z0-9-]+\.)*(google|googleusercontent)\.com(\/|\s|$)/im.test(readFileSync(`${file}:Zone.Identifier`, 'utf8')); } catch { return false; }
}
export function show(folder) { if (process.platform === 'win32') spawnSync('explorer.exe', [folder]); }

if (import.meta.main ?? process.argv[1]?.endsWith('keys.mjs')) {
  try {
    // without a real terminal the window itself may show what is typed
    if (!process.stdin.isTTY) throw new Stop('Please run this in PowerShell, typed by hand.');
    await makeKeys({ home: homedir(), run, show, downloads, fromGoogle, ask, say: (t) => console.log(t) });
  } catch (e) {
    console.error(`\n✖ ${e instanceof Stop ? e.message : `Something unexpected happened (${e?.name}). Send the team lead this line.`}`);
    process.exitCode = 1;
  }
}
