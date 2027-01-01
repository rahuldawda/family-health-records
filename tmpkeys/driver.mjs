// real age, keytool and terminal; only GitHub is made up
import { pathToFileURL } from 'node:url'; import { writeFileSync, mkdirSync, copyFileSync } from 'node:fs'; import { join } from 'node:path';
const [repo, home, out] = process.argv.slice(2);
const { makeKeys, run, downloads, FILES } = await import(pathToFileURL(join(repo, 'ops/setup/keys.mjs')));
const { ask } = await import(pathToFileURL(join(repo, 'ops/setup/backblaze.mjs')));
const t = Date.now();
const gh = (args, x) => { if (args[1] === 'set') writeFileSync(join(out, args[2]), x.input); return { ok: true, out: '', missing: false }; };
try { await makeKeys({ home, show: () => {}, downloads: () => { const real = downloads(); console.log('DOWNLOADS', real.join(' | ')); const d = join(home, 'Downloads'); mkdirSync(d, { recursive: true }); for (const f of [FILES.backup, FILES.signing]) copyFileSync(join(home, 'fhr-keys', f), join(d, f)); mkdirSync(join(out, 'drive'), { recursive: true }); copyFileSync(join(home, 'fhr-keys', FILES.backup), join(out, 'drive', FILES.backup)); return [d]; }, ask, say: (s) => console.log(s), run: (p, a, x) => p === 'gh' ? gh(a, x) : run(p, a, x) }); console.log('DRIVER OK', Date.now() - t); } catch (e) { console.log('DRIVER STOP', e.message, e.stack); process.exitCode = 1; }
