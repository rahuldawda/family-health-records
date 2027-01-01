// For the owner, on their own computer: makes the backup key and the app's signing key in one go (docs/OWNER_RELEASE_SETUP.md, group 5).
// Run in the repository folder: node ops/setup/keys.mjs   It needs `age` 1.4.0 or later, `keytool` (any JDK from 17) and the owner's own `gh`.
// Both keys go into the folder fhr-keys in the owner's home folder, each locked with a password that the owner makes up, and from there onto two USB sticks.
// The unlocked backup key exists only in memory, never in a file. Passwords are typed unseen and reach age and keytool through the environment, never a command line.
// GitHub gets the public half of the backup key, and the signing key with its password (environment `production`, read by release.yml).
// It can be run again: it never replaces or changes a key that exists, here, on a stick or in GitHub.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { ask, REPO, Stop } from './backblaze.mjs';

export const FILES = { backup: 'fhr-backup-key.txt.age', signing: 'fhr-release.jks', fingerprints: 'fhr-fingerprints.txt' };
export const ALIAS = 'fhr';
const SIGNING_SECRETS = ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];
const MIN = 16;
const REOPEN = 'Close PowerShell, open it again and run this again. If it says this a second time, send the team lead this line.';

/** @param io { home, run(program, args, { input, env }) -> { ok, out, missing }, ask(question, { hidden }) -> text, say(text), root(text) -> folder of a stick or undefined } */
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
  // a second key would lock the family out of the older backups, or make every phone install the app again
  if (!existsSync(at(FILES.backup)) && inGitHub.variables.includes('BACKUP_AGE_RECIPIENTS')) throw new Stop(`GitHub already has a backup key, but ${FILES.backup} is not in ${dir}. Do not make a new one. Copy the folder fhr-keys from your USB stick to ${dir} and run this again, or tell the team lead.`);
  if (!existsSync(at(FILES.signing)) && inGitHub.secrets.some((n) => SIGNING_SECRETS.includes(n))) throw new Stop(`GitHub already has a signing key, but ${FILES.signing} is not in ${dir}. Do not make a new one. Copy the folder fhr-keys from your USB stick to ${dir} and run this again, or tell the team lead.`);
  mkdirSync(dir, { recursive: true, mode: 0o700 });

  const both = existsSync(at(FILES.backup)) && existsSync(at(FILES.signing));
  io.say(both ? `Your two keys are already in ${dir} and stay as they are. Please type their passwords. You see nothing while you type: that is normal.\n` : `This makes two keys. Each gets its own password, which you make up now: at least ${MIN} characters, for example five words with spaces.
Write both down first, on paper or in your password manager, as "FHR backup password" and "FHR signing password".
Nobody can get them back for you, and the team lead must never see them. You see nothing while you type: that is normal.\n`);

  const recipient = await backupKey(io, at(FILES.backup));
  if (inGitHub.variables.includes('BACKUP_AGE_RECIPIENTS') && io.run('gh', ['variable', 'get', 'BACKUP_AGE_RECIPIENTS', '--repo', REPO], {}).out.trim() !== recipient.line) throw new Stop(`GitHub has another backup key than ${dir}. Nothing was changed. Tell the team lead.`);
  const { password, prints } = await signingKey(io, at(FILES.signing), recipient.password);
  const note = `The fingerprints of the app's signing key. They are public, not secret.\nSHA-1: ${prints.sha1}\nSHA-256: ${prints.sha256}\n`;
  if (!existsSync(at(FILES.fingerprints))) writeFileSync(at(FILES.fingerprints), note);

  const sticks = await copies(io, dir);

  const save = (args, value, name) => { if (!io.run('gh', [...args, '--repo', REPO], { input: value }).ok) throw new Stop(`GitHub did not take ${name}. Check "gh auth status", then run this again: that is safe, your keys stay.`); };
  const values = { ANDROID_KEYSTORE_BASE64: readFileSync(at(FILES.signing)).toString('base64'), ANDROID_KEYSTORE_PASSWORD: password, ANDROID_KEY_ALIAS: ALIAS, ANDROID_KEY_PASSWORD: password };
  for (const name of SIGNING_SECRETS) save(['secret', 'set', name, '--env', 'production'], values[name], name);
  save(['variable', 'set', 'BACKUP_AGE_RECIPIENTS'], recipient.line, 'BACKUP_AGE_RECIPIENTS');
  io.say('✔ GitHub: 5 settings saved');

  io.say(`\n${note}\nSend the team lead a picture of these lines. They are not secret.`);
  io.say(sticks === 2 ? `\nDone. Keep the two USB sticks in two different places. The keys are also in ${dir}, locked with your passwords.`
    : `\n✖ Not finished: ${sticks} of 2 copies on a USB stick. If this computer breaks now, the keys are gone. Run this again when you have the sticks: it keeps the keys and asks for the same passwords.`);
  return sticks;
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

async function backupKey(io, file) {
  const publicHalf = (secret) => { const r = io.run('age-keygen', ['-y'], { input: secret }); return r.ok && /^age1[a-z0-9]+$/.test(r.out.trim()) ? r.out.trim() : undefined; };
  const open = (path) => (password) => { const r = io.run('age', ['-d', '-j', 'batchpass', path], { env: { AGE_PASSPHRASE: password } }); return r.ok ? publicHalf(r.out) : undefined; };
  if (existsSync(file)) {
    const { password, result } = await oldPassword(io, 'backup', open(file));
    io.say('✔ the backup key you already have opens with this password');
    return { line: result, password };
  }
  const password = await newPassword(io, 'backup');
  const key = io.run('age-keygen', [], {});
  const line = key.ok ? publicHalf(key.out) : undefined;
  if (!line) throw new Stop('age did not make a key. Nothing was saved. Tell the team lead.');
  const fresh = `${file}.new`;
  rmSync(fresh, { force: true });
  const locked = io.run('age', ['-e', '-j', 'batchpass', '-o', fresh], { input: key.out, env: { AGE_PASSPHRASE: password } });
  if (!locked.ok || open(fresh)(password) !== line) { rmSync(fresh, { force: true }); throw new Stop('The locked backup key could not be opened again, so it was removed. Running this again is safe; tell the team lead if it happens twice.'); }
  renameSync(fresh, file);
  io.say('✔ backup key made, locked, and opened again as a test');
  return { line, password };
}

async function signingKey(io, file, backupPassword) {
  const look = (path) => (password) => {
    const r = io.run('keytool', ['-J-Duser.language=en', '-list', '-v', '-keystore', path, '-alias', ALIAS, '-storepass:env', 'FHR_KEY_PASSWORD'], { env: { FHR_KEY_PASSWORD: password } });
    const print = (kind, pairs) => new RegExp(`\\b${kind}: ((?:[0-9A-F]{2}:){${pairs - 1}}[0-9A-F]{2})\\s`).exec(r.out)?.[1];
    const found = { sha1: print('SHA1', 20), sha256: print('SHA256', 32) };
    return r.ok && found.sha1 && found.sha256 ? found : undefined;
  };
  if (existsSync(file)) {
    const { password, result } = await oldPassword(io, 'signing', look(file));
    io.say('✔ the signing key you already have opens with this password');
    return { password, prints: result };
  }
  const password = await newPassword(io, 'signing', backupPassword);
  io.say('Making the signing key. This can take a minute.');
  const fresh = `${file}.new`;
  rmSync(fresh, { force: true });
  // the name inside the key is public: anyone with the app can read it, so it holds no person's name
  const made = io.run('keytool', ['-genkeypair', '-keystore', fresh, '-storetype', 'PKCS12', '-alias', ALIAS, '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10000', '-dname', 'CN=Family Health Records', '-storepass:env', 'FHR_KEY_PASSWORD'], { env: { FHR_KEY_PASSWORD: password } });
  const prints = made.ok ? look(fresh)(password) : undefined;
  if (!prints) { rmSync(fresh, { force: true }); throw new Stop('The signing key could not be made. Nothing was saved of it. Running this again is safe; tell the team lead if it happens twice.'); }
  renameSync(fresh, file);
  io.say('✔ signing key made, locked, and opened again as a test');
  return { password, prints };
}

/** Two USB sticks. A file that is already there is compared, never replaced. Gives the number of sticks that hold all the files. */
async function copies(io, dir) {
  const used = [statSync(dir).dev];
  for (const which of ['first', 'second']) {
    for (;;) {
      const text = (await io.ask(`\nPut the ${which} USB stick in. Type its letter as File Explorer shows it, for example E. No stick here? Type later: `, { hidden: false })).trim();
      if (text.toLowerCase() === 'later') return used.length - 1;
      const root = io.root(text);
      if (!root || !existsSync(root)) { io.say('I can\'t find that stick. Look in File Explorer under "This PC".'); continue; }
      const disk = statSync(root).dev;
      if (used.includes(disk)) { io.say(disk === used[0] ? 'That is this computer\'s own disk, not a USB stick.' : 'That is the first stick again. Take it out and put the other one in.'); continue; }
      const problem = copyTo(dir, join(root, 'fhr-keys'));
      if (problem) { io.say(problem); continue; }
      used.push(disk);
      io.say(`✔ ${which} stick: copied and compared`);
      break;
    }
  }
  return used.length - 1;
}

function copyTo(dir, target) {
  try {
    mkdirSync(target, { recursive: true });
    for (const name of Object.values(FILES)) {
      const from = readFileSync(join(dir, name)), to = join(target, name);
      if (!existsSync(to)) copyFileSync(join(dir, name), to);
      if (!readFileSync(to).equals(from)) return `This stick already has a different ${name}. I did not touch it. Use another stick, or tell the team lead.`;
    }
    return undefined;
  } catch { return 'The stick did not take the files. Is it full or locked? Try again, or use another one.'; }
}

/** The real programs. Nothing they print is shown, because it can hold a key. */
export function run(program, args, { input, env } = {}) {
  const r = spawnSync(program, args, { input: input ?? '', env: { ...process.env, ...env }, encoding: 'utf8', windowsHide: true });
  return { ok: r.status === 0, out: r.stdout ?? '', missing: r.error?.code === 'ENOENT' };
}
/** On Windows a letter; elsewhere a folder. */
export function root(text) {
  if (process.platform !== 'win32') return text ? resolve(text) : undefined;
  return /^[A-Za-z]:?\\?$/.test(text) ? `${text[0].toUpperCase()}:\\` : undefined;
}

if (import.meta.main ?? process.argv[1]?.endsWith('keys.mjs')) {
  try {
    // without a real terminal the window itself may show what is typed
    if (!process.stdin.isTTY) throw new Stop('Please run this in PowerShell, typed by hand.');
    await makeKeys({ home: homedir(), run, root, ask, say: (t) => console.log(t) });
  } catch (e) {
    console.error(`\n✖ ${e instanceof Stop ? e.message : `Something unexpected happened (${e?.name}). Send the team lead this line.`}`);
    process.exitCode = 1;
  }
}
