// DIAGNOSIS ONLY (branch ci/diag-typed-words, never merged). Why does the keyboard of the "Something else" reason field sometimes not open by itself? Driven with adb alone while Maestro is not running.
// Starts on a value's sheet. Each try: correct the value, "Something else", measure the keyboard from logcat and dumpsys, type, Back once (it must stay closed), cancel. Even tries tap Save on the empty field first.
// On every opening without a keyboard the input method, the window focus and logcat are printed, and on the first good one too, to compare. Synthetic data only.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';

const dir = process.env.DIAG_DIR;
const tries = Number(process.env.DIAG_TRIES);
const scale = process.env.DIAG_SCALE;
const label = `${process.env.APK_LABEL}-font${scale}-reason`;
const WORDS = 'Made up test words';

const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64e6, timeout: 90_000 });
const sh = (cmd) => adb('shell', cmd);
const sleep = (s) => execFileSync('sleep', [String(s)]);
process.stdout._handle?.setBlocking(true);
const out = (s) => process.stdout.write(`${s}\n`);

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/ ([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const box = (b) => { const m = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(b ?? ''); return m ? { l: +m[1], t: +m[2], r: +m[3], b: +m[4], h: +m[4] - +m[2] } : null; };

// every window of the screen: the app's nodes, the keyboard's nodes, and where the keyboard's window starts
function dump() {
  let xml = '';
  for (let i = 0; i < 4 && !xml.includes('<window'); i += 1) {
    try { sh('rm -f /sdcard/k.xml; uiautomator dump --windows /sdcard/k.xml'); xml = sh('cat /sdcard/k.xml'); } catch { sleep(1); }
  }
  if (!xml.includes('<window')) throw new Error('uiautomator dump failed');
  const app = []; const ime = []; let kbdTop = null; let type = '';
  for (const tag of xml.match(/<window [^>]*>|<node [^>]*>/g) ?? []) {
    const a = attrs(tag);
    if (tag.startsWith('<window')) { type = a.type; if (type === 'TYPE_INPUT_METHOD') kbdTop = box(a.bounds)?.t ?? null; continue; }
    const n = { id: a['resource-id'], text: a.text, desc: a['content-desc'], box: box(a.bounds) };
    if (type === 'TYPE_INPUT_METHOD') ime.push(n); else if (a.package === 'dev.fhr.app') app.push(n);
  }
  return { app, ime, kbdTop };
}
const byId = (d, id) => d.app.find((n) => n.id === id);
const valueLabel = (d) => d.app.find((n) => n.text === 'Value');
const shown = () => sh('dumpsys input_method | grep -o "mInputShown=[a-z]*"').split('\n')[0] === 'mInputShown=true';
const tap = (n) => sh(`input tap ${Math.round((n.box.l + n.box.r) / 2)} ${Math.round((n.box.t + n.box.b) / 2)}`);
const swipe = (from, to) => { sh(`input swipe 160 ${from} 160 ${to} 400`); sleep(1); };


// an element whole on the screen and above the keyboard: swipes inside the sheet, one way first, then back
function find(id) {
  for (let i = 0; i < 16; i += 1) {
    const d = dump(); const n = byId(d, id); const limit = d.kbdTop ?? 640;
    if (n && n.box.h >= 30 && n.box.b <= limit) return n;
    const low = Math.min(limit, 600) - 20; const high = Math.max(60, low - 160);
    if (i < 8) swipe(low, high); else swipe(high, low);
  }
  throw new Error(`${id} not found`);
}

const TAGS = 'input_focus InputMethodManager InputMethodManagerService ImeTracker InsetsController WindowManager InputMethodService GoogleInputMethodService ImeBackDispatcher ReactEditText RemoteInputConnectionImpl';
function evidence(name, raw, log) {
  const group = (n, text) => out(`::group::DIAG ${label} ${name}: ${n}\n${text}\n::endgroup::`);
  group('logcat of the opening', log);
  group('device samples of mInputShown', raw);
  group('window focus', sh("dumpsys window | grep -E 'mCurrentFocus|mFocusedApp|mImeInputTarget|mImeLayeringTarget|mImeControlTarget|type=ime|InputMethod' || true"));
  group('dumpsys input_method', sh('dumpsys input_method'));
}

// one opening: the tap on "Something else", mInputShown sampled on the device, the sheet's and the keyboard's lines from logcat
function open(option) {
  sh('logcat -b all -c');
  const x = Math.round((option.box.l + option.box.r) / 2); const y = Math.round((option.box.t + option.box.b) / 2);
  const raw = sh(`date +%s.%N; input tap ${x} ${y}; i=0; while [ $i -lt 40 ]; do echo "S $(date +%s.%N) $(dumpsys input_method | grep -o 'mInputShown=[a-z]*' | tr '\\n' ' ')"; i=$((i+1)); done`);
  const lines = raw.split('\n');
  const tapAt = Number(lines[0]);
  const samples = lines.filter((l) => l.startsWith('S ')).map((l) => { const [, t, s] = l.split(' '); return { t: Number(t), on: s === 'mInputShown=true' }; });
  sleep(1);
  const log = sh(`logcat -d -v epoch -b events,main,system -s ${TAGS}`);
  const first = samples.find((s) => s.on);
  const step = samples.length > 1 ? Math.round(((samples.at(-1).t - samples[0].t) / (samples.length - 1)) * 1000) : null;
  const window2s = log.split('\n').filter((l) => { const t = Number(/^\s*(\d+\.\d+)/.exec(l)?.[1]); return t >= tapAt - 0.1 && t <= tapAt + 2; });
  return { tapToShownMs: first ? Math.round((first.t - tapAt) * 1000) : null, step, raw, log: `tap at ${tapAt}, ${window2s.length} lines to 2 s later\n${window2s.join('\n')}` };
}

const results = [];
let compared = false;
out(`DIAG REASON ${label}: screen ${sh('wm size').trim()}, font_scale ${sh('settings get system font_scale').trim()}`);
const started = Date.now();
for (let n = 1; n <= tries && Date.now() - started < 45 * 60_000; n += 1) {
  const r = { n, saveFirst: process.env.DIAG_SAVEFIRST !== 'no' && n % 2 === 0, fails: [] };
  results.push(r);
  try {
    tap(find('value-correct')); sleep(1);
    tap(find('correct-field')); sleep(1);
    sh('input keyevent 123; for i in 1 2 3 4 5 6 7 8; do input keyevent 67; done; input text 39'); sleep(1);
    tap(find('correct-next')); sleep(2);
    const option = find('reason-option-other');
    r.shownBefore = shown();
    const o = open(option);
    r.tapToShownMs = o.tapToShownMs; r.step = o.step;
    r.open = shown();
    if (r.open && !(r.tapToShownMs <= 1000)) r.fails.push(`keyboard later than 1 s after the tap: ${r.tapToShownMs} ms`);
    if (!r.open) { r.fails.push('keyboard did not open by itself'); out(`DIAG REASON ${label} try ${n}: KEYBOARD NO`); evidence(`try ${n} NO keyboard`, o.raw, o.log); } else if (!compared) { compared = true; evidence(`try ${n} good, to compare`, o.raw, o.log); }
    out(`DIAG LINES ${label} try ${n}: ${o.log.split('\n').filter((l) => /not served|Ignoring|onRequestShow|onRequestHide|onShown|onHidden|onCancelled|onFailed/.test(l) && /dev\.fhr\.app|showSoftInput|not served/.test(l)).map((l) => l.replace(/^\s*\d+\.(\d+)\s+\d+\s+\d+\s+/, '.$1 ').trim()).join(' | ').slice(0, 700)}`);
    if (r.saveFirst) { tap(find('reason-save')); sleep(1.5); tap(find('reason-text')); sleep(1); }
    sh(`input text '${WORDS.replace(/ /g, '%s')}'`); sleep(2);
    r.words = byId(dump(), 'reason-text')?.text === WORDS;
    if (!r.words) r.words = find('reason-text').text === WORDS;
    if (!r.words) r.fails.push(`words: "${byId(dump(), 'reason-text')?.text}"`);
    if (shown()) { sh('input keyevent 4'); sleep(3); r.staysClosed = !shown(); if (!r.staysClosed) r.fails.push('keyboard came back after Back'); }
    tap(find('reason-cancel')); sleep(1.5);
    tap(find('correct-cancel')); sleep(1.5);
    if (!byId(dump(), 'value-title') && !find('value-title')) r.fails.push('not back on the value view');
  } catch (e) {
    r.fails.push(`driver: ${e.message.split('\n')[0]}`);
    out(`DIAG REASON ${label} try ${n}: driver stopped: ${e.message.split('\n')[0]}; screen ids: ${dump().app.map((x) => x.id).filter(Boolean).join(' ')}`);
    break;
  }
  out(`DIAG REASON ${label} try ${n}: ${JSON.stringify({ ...r, n: undefined })}`);
}
const count = (f) => results.filter(f).length;
const times = results.map((r) => r.tapToShownMs).filter((x) => x !== null && x !== undefined).sort((a, b) => a - b);
const summary = `openings ${count((r) => r.open !== undefined)} of ${tries}, keyboard opened by itself ${count((r) => r.open)}, NOT ${count((r) => r.open === false)}, words arrived ${count((r) => r.words)}, stayed closed after Back ${count((r) => r.staysClosed)}/${count((r) => r.staysClosed !== undefined)}, tap to mInputShown min/median/max ${times.length ? `${times[0]}/${times[Math.floor(times.length / 2)]}/${times.at(-1)}` : 'none'} ms, missed tries ${results.filter((r) => r.open === false).map((r) => r.n).join(' ') || 'none'}`;
out(`DIAG SUMMARY ${label}: ${summary}`);
out(`::notice title=DIAG SUMMARY ${label}::${summary}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${label}: ${summary}\n\n`);
process.exitCode = results.some((r) => r.fails.length) ? 1 : 0;
