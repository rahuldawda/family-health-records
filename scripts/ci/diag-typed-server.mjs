// DIAGNOSIS ONLY (branch ci/diag-typed-words, never merged). Counts what the flow reports, and on a lost text captures the device before anything is touched. Synthetic data only, so whole dumps go to the log.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const dir = process.env.DIAG_DIR;
const adb = (...a) => { try { return execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64e6, timeout: 60_000 }); } catch (e) { return `adb ${a.join(' ')} failed: ${e.message}`; } };
const state = () => (adb('shell', 'dumpsys', 'input_method').match(/mInputShown=\w+|mServedView=[^\n]*?\}|mInputStarted=\w+|mInputViewStarted=\w+/g) ?? []).join(' ');
const out = (s) => process.stdout.write(`${s}\n`);
let label = '?';
let losses = 0;

function capture(what) {
  losses += 1;
  const id = `${label} loss ${losses} ${what}`;
  const group = (name, text) => out(`::group::DIAG ${id}: ${name}\n${text}\n::endgroup::`);
  const png = (() => { try { return execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 }); } catch { return Buffer.alloc(0); } })();
  const im = adb('shell', 'dumpsys', 'input_method');
  // filtered on the device: reading all of logcat on the host came back empty on most losses of run 51623598360
  const log = adb('shell', 'logcat -d -v threadtime -s RemoteInputConnectionImpl InputMethodManager InputMethodManagerService ImeTracker ImeBackDispatcher GoogleInputMethodService InputConnectionWrapper ReactEditText InputDispatcher').split('\n').filter((l) => l.trim() !== '');
  out(`DIAG MISMATCH ${id}: ${log.filter((l) => /Session id mismatch/.test(l)).length} "Session id mismatch" lines; first: ${log.find((l) => /Session id mismatch/.test(l)) ?? 'none'}`);
  out(`DIAG STATE ${id}: ${state()}`);
  group('screencap (base64 png)', png.toString('base64').replace(/.{200}/g, '$&\n'));
  group('dumpsys input_method', im);
  group(`logcat, input method and view tags (${log.length} lines, last 600)`, log.slice(-600).join('\n'));
  group('dumpsys window focus and IME', adb('shell', 'dumpsys', 'window').split('\n').filter((l) => /mCurrentFocus|mFocusedApp|mImeInputTarget|mImeLayeringTarget|mInputMethodWindow|mImeControlTarget/.test(l)).join('\n'));
  group('view hierarchy lines of EditText (dumpsys activity top)', adb('shell', 'dumpsys', 'activity', 'top').split('\n').filter((l) => /EditText/.test(l)).join('\n'));
  adb('logcat', '-c'); // the next loss has its own lines
}

// Did the keyboard open by itself for the field that just came up? Read before the flow touches anything else. `text` = a text keyboard, `multiline` = the reason field's, `number` = the change-value field's.
function keyboard(kind) {
  const want = { multiline: (t) => (t & 0xf) === 1 && (t & 0x20000) !== 0, text: (t) => (t & 0xf) === 1, number: (t) => (t & 0xf) === 2 }[kind];
  let shown; let type;
  for (let i = 0; i < 8; i += 1) {
    const im = adb('shell', 'dumpsys', 'input_method');
    shown = /mInputShown=(\w+)/.exec(im)?.[1];
    type = /mServedConnecting=[\s\S]*?inputType=0x([0-9a-f]+)/.exec(im)?.[1];
    if (shown === 'true' && type && want(parseInt(type, 16))) return { ok: true, shown, type };
    execFileSync('sleep', ['0.5']);
  }
  return { ok: false, shown, type };
}

// The evidence of an opening: taken for every one without a keyboard, and for the first good one to compare
let compared = false;
let openings = 0;
function opening(name) {
  const group = (n, text) => out(`::group::DIAG ${label} ${name}: ${n}\n${text}\n::endgroup::`);
  group('logcat', adb('shell', 'logcat -d -v threadtime -b events,main,system -s input_focus InputMethodManager InputMethodManagerService ImeTracker InsetsController ImeBackDispatcher RemoteInputConnectionImpl InputConnectionWrapper GoogleInputMethodService ReactEditText ViewRootImpl'));
  group('window focus', adb('shell', "dumpsys window | grep -E 'mCurrentFocus|mFocusedApp|mImeInputTarget|mImeLayeringTarget|mImeControlTarget|type=ime|InputMethod' | head -60"));
  group('dumpsys input_method', adb('shell', 'dumpsys', 'input_method'));
}

function softKeys(letters) {
  let keys;
  try { keys = JSON.parse(readFileSync(`${dir}/keys.json`, 'utf8')); } catch { out('DIAG soft keys: no key bounds were found, not tapped'); return false; }
  for (const k of letters) { if (!keys[k]) { out(`DIAG soft keys: no bounds for ${k}`); return false; } adb('shell', 'input', 'tap', String(keys[k][0]), String(keys[k][1])); }
  return true;
}

createServer((req, res) => {
  const [, verb, arg = ''] = decodeURIComponent(req.url).split('/');
  if (verb === 'label') { label = arg; losses = 0; } else if (verb === 'lost') { appendFileSync(`${dir}/counts.txt`, `${label} lost\n`); out(`DIAG ${label}: LOST`); capture(arg); } else if (verb === 'ok') appendFileSync(`${dir}/counts.txt`, `${label} ok\n`);
  else if (verb === 'kbdbefore') adb('shell', 'logcat -b all -c'), out(`DIAG KEYBOARD ${label} before: ${state().match(/mInputShown=\w+/)?.[0] ?? 'mInputShown unknown'}`);
  else if (verb === 'kbd') { const k = keyboard(arg); appendFileSync(`${dir}/counts.txt`, `${label} kbd-${k.ok ? 'yes' : 'no'}\n`); out(`DIAG KEYBOARD ${label} opened by itself: ${k.ok ? 'yes' : 'NO'} (mInputShown=${k.shown} inputType=0x${k.type})`); openings += 1; if (!k.ok) opening(`opening ${openings} NO keyboard`); else if (!compared) { compared = true; opening(`opening ${openings} good, to compare`); } }
  else if (verb === 'softkeys') { softKeys(['x', 'y', 'z']); execFileSync('sleep', ['3']); out(`DIAG STATE ${label} after soft taps: ${state()}`); }
  else if (verb === 'adbtext') { adb('shell', 'input', 'text', label.includes('review') ? '99' : 'qqq'); execFileSync('sleep', ['3']); }
  else if (verb === 'hidekeyboard') { const s = state(); if (/mInputShown=true/.test(s)) adb('shell', 'input', 'keyevent', '4'); else out(`DIAG ${label}: keyboard not shown, Back not sent (${s})`); execFileSync('sleep', ['2']); }
  else if (verb === 'result') { appendFileSync(`${dir}/counts.txt`, `${label} ${arg}\n`); out(`DIAG RECOVERY ${label}: ${arg}`); }
  res.end('ok');
}).listen(8790, '127.0.0.1');
