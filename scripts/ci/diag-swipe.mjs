// DIAGNOSIS ONLY (branch ci/diag-swipe-press, never merged). Swipes that start on a text field and beside it: does the screen move? adb only. Synthetic data only.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

process.stdout._handle?.setBlocking(true);
const { DIAG_PART: part, DIAG_SCALE: scale } = process.env;
const label = `${part}-font${scale}`;
const N = 10;
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64e6, timeout: 90_000 });
const sh = (cmd) => adb('shell', cmd);
const sleep = (s) => execFileSync('sleep', [String(s)]);
const out = (s) => process.stdout.write(`${s}\n`);

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/ ([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const box = (b) => { const m = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(b ?? ''); return m ? { l: +m[1], t: +m[2], r: +m[3], b: +m[4] } : null; };
function dump() {
  for (let i = 0; i < 4; i += 1) {
    try {
      sh('rm -f /sdcard/s.xml; uiautomator dump /sdcard/s.xml');
      const nodes = (sh('cat /sdcard/s.xml').match(/<node [^>]*>/g) ?? []).map(attrs).map((a) => ({ id: a['resource-id'], text: a.text, focused: a.focused === 'true', box: box(a.bounds) })).filter((n) => n.id);
      if (nodes.length) return nodes;
    } catch { /* again */ }
    sleep(1);
  }
  throw new Error('uiautomator dump failed');
}
const find = (id, d = dump()) => d.find((n) => n.id === id);
const shown = () => sh('dumpsys input_method | grep -o "mInputShown=[a-z]*"').split('\n')[0] === 'mInputShown=true';
const swipe = (x, y1, y2, ms) => sh(`input swipe ${x} ${y1} ${x} ${y2} ${ms}`);
const tapAt = (x, y) => sh(`input tap ${x} ${y}`);
const at = (n) => (n ? `y${n.box.t}-${n.box.b}` : 'gone');

// brings the middle of the field near `target` with slow swipes in the page's margin (x=8), where there is no control
function place(id, target) {
  let last = null;
  for (let i = 0; i < 14; i += 1) {
    const n = find(id);
    const state = at(n);
    if (n) {
      const delta = Math.round((n.box.t + n.box.b) / 2 - target);
      if (Math.abs(delta) <= 15 || state === last) return n;
      const move = Math.max(-200, Math.min(200, delta + Math.sign(delta) * 8));
      const from = move > 0 ? 380 : 150;
      swipe(8, from, from - move, 900);
    } else if (i < 7) swipe(8, 380, 200, 600); else swipe(8, 150, 330, 600);
    last = state; sleep(0.8);
  }
  return find(id);
}

function setText(id, text, cursor) {
  let n = place(id, 300);
  if (!n) throw new Error(`${id} not found`);
  tapAt(Math.round((n.box.l + n.box.r) / 2), Math.round((n.box.t + n.box.b) / 2)); sleep(1);
  sh(`input keyevent 123; input keyevent ${Array(260).fill(67).join(' ')}`);
  if (text) sh(`input text '${text.replace(/ /g, '%s')}'`);
  sleep(1);
  if (cursor === 'start') sh('input keyevent 122');
  sleep(0.5);
  if (shown()) { sh('input keyevent 4'); sleep(1.5); }
  n = find(id);
  // a tap on plain page takes the focus away (the screen keeps taps it did not handle)
  if (n?.focused) { tapAt(8, Math.max(100, n.box.t - 10)); sleep(1); }
}

const results = [];
function swipes(name, id, target) {
  for (const where of ['on the field', 'beside it']) {
    for (const dir of ['down', 'up']) {
      let moved = 0; let done = 0; const seen = [];
      for (let i = 1; i <= N; i += 1) {
        const n = place(id, target);
        if (!n) break;
        const yc = Math.round((n.box.t + n.box.b) / 2);
        const x = where === 'on the field' ? Math.round((n.box.l + n.box.r) / 2) : 8;
        swipe(x, yc, dir === 'down' ? yc + 150 : yc - 150, 601); sleep(1.2);
        const after = find(id);
        const m = !after || Math.abs(after.box.t - n.box.t) >= 3 || Math.abs(after.box.b - n.box.b) >= 3;
        done += 1; if (m) moved += 1;
        seen.push(`${at(n)}>${at(after)}`);
        if (i === 1) out(`DIAG ${label} ${name}: ${where} ${dir}: field x${n.box.l}-${n.box.r} ${at(n)}, finger ${x},${yc}, focused ${n.focused}, keyboard ${shown() ? 'shown' : 'closed'}`);
      }
      results.push(`${name} | ${where} | swipe ${dir}: moved ${moved}/${done}, did not move ${done - moved}/${done}`);
      out(`DIAG RESULT ${label} ${results.at(-1)} [${seen.join(' ')}]`);
    }
  }
}

// the nightly's way back: from the end of the page, swipes down that start in the middle of the screen (160,320)
function wayBack(name, id) {
  for (let trial = 1; trial <= 5; trial += 1) {
    for (let i = 0; i < 6; i += 1) { swipe(8, 420, 150, 300); sleep(0.5); }
    sleep(1);
    const trail = []; let stuck = false; let before = '';
    for (let i = 0; i < 8; i += 1) {
      swipe(160, 320, 576, 601); sleep(1.2);
      const d = dump(); const n = find(id, d); const title = find('upload-review-title', d);
      const state = n ? at(n) : 'gone';
      trail.push(state);
      if (title && title.box.b - title.box.t > 20) break;
      if (state !== 'gone' && state === before) { stuck = true; break; }
      before = state;
    }
    out(`DIAG WAYBACK ${label} ${name} trial ${trial}: field after each swipe down at (160,320): ${trail.join(' ')}; ${stuck ? 'STUCK' : 'not stuck'}`);
    results.push(`${name} | way back ${trial}: ${stuck ? `STUCK with the field at ${before}` : 'reached the top'}`);
  }
}

const LONG_NAME = 'Doctor Alexandra Testperson Madeupname Of The Sample Diagnostic Clinic';
const LONG_TEXT = 'made up words '.repeat(16).trim();
out(`DIAG ${label}: screen ${sh('wm size').trim()}, density ${sh('wm density').trim()}, font_scale ${sh('settings get system font_scale').trim()}`);
try {
  if (part === 'doctor') {
    const untouched = place('upload-doctor', 300);
    out(`DIAG ${label}: the suggested Doctor text has ${untouched?.text?.length ?? 'no'} characters, field x${untouched?.box.l}-${untouched?.box.r} ${at(untouched)}`);
    swipes('as suggested, never touched', 'upload-doctor', 300);
    wayBack('as suggested', 'upload-doctor');
    for (const [name, text, cursor] of [['short text', 'Dr Test', 'end'], ['text wider than the box, cursor at end', LONG_NAME, 'end'], ['text wider than the box, cursor at start', LONG_NAME, 'start']]) {
      setText('upload-doctor', text, cursor);
      out(`DIAG ${label} ${name}: field holds ${find('upload-doctor')?.text?.length} characters`);
      swipes(name, 'upload-doctor', 300);
      wayBack(name, 'upload-doctor');
    }
  } else {
    // the value sheet is open: correct the value, then "Something else"
    const step = (id) => { const n = place(id, 300); if (!n) throw new Error(`${id} not found`); tapAt(Math.round((n.box.l + n.box.r) / 2), Math.round((n.box.t + n.box.b) / 2)); sleep(1.5); };
    step('value-correct'); step('correct-field');
    sh('input keyevent 123; input keyevent 67 67 67 67 67 67 67 67; input text 39'); sleep(1);
    if (shown()) { sh('input keyevent 4'); sleep(1.5); }
    step('correct-next'); step('reason-option-other');
    for (const [name, text, cursor] of [['text that fits', 'Short words', 'end'], ['text higher than 4 lines, cursor at end', LONG_TEXT, 'end'], ['text higher than 4 lines, cursor at start', LONG_TEXT, 'start']]) {
      setText('reason-text', text, cursor);
      const n = find('reason-text');
      out(`DIAG ${label} ${name}: field holds ${n?.text?.length} characters, ${at(n)}`);
      swipes(name, 'reason-text', 300);
    }
  }
} catch (e) {
  out(`DIAG ${label}: the driver stopped: ${e.message.split('\n')[0]}; screen ids: ${dump().map((n) => n.id).join(' ')}`);
  process.exitCode = 1;
}
for (const r of results) out(`DIAG SUMMARY ${label}: ${r}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${label}\n\n${results.join('\n\n')}\n`);
