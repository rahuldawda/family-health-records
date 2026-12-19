// Linux smoke check (ADR-002 item 8): `expo prebuild --platform ios` must still generate from
// app.config.ts. Runs in a temporary copy so nothing is written into the repository.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const appDir = resolve(import.meta.dirname, '..');
const tmp = mkdtempSync(join(tmpdir(), 'fhr-ios-prebuild-'));
const copy = join(tmp, 'app');
// node_modules is symlinked, not copied; android/ ios/ are generated and skipped.
cpSync(appDir, copy, { recursive: true, filter: (s) => !/[\\/](node_modules|android|ios|\.expo)([\\/]|$)/.test(s.slice(appDir.length)) });
symlinkSync(join(appDir, 'node_modules'), join(copy, 'node_modules'), 'junction');
const run = spawnSync('npx', ['expo', 'prebuild', '--platform', 'ios', '--no-install', '--clean'], {
  cwd: copy,
  stdio: 'inherit',
  env: { ...process.env, CI: '1' },
});
const generated = existsSync(join(copy, 'ios'));
rmSync(tmp, { recursive: true, force: true });
if (run.status !== 0 || !generated) {
  console.log('iOS prebuild failed');
  process.exit(1);
}
console.log('ok');
