// DIAGNOSIS ONLY (never merged). Records the bounds of every named, worded or focusable element of the screen that is up, page by page; `compare` sets main against the fix.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

process.stdout._handle?.setBlocking(true);
const file = `${process.env.DIAG_DIR}/positions.jsonl`;
const sh = (cmd) => execFileSync('adb', ['shell', cmd], { encoding: 'utf8', maxBuffer: 64e6, timeout: 90_000 });
const sleep = (s) => execFileSync('sleep', [String(s)]);
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/ ([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const nodes = () => { sh('rm -f /sdcard/p.xml; uiautomator dump /sdcard/p.xml'); return (sh('cat /sdcard/p.xml').match(/<node [^>]*>/g) ?? []).map(attrs); };

const [side, screen] = process.argv.slice(2);
if (side !== 'compare') {
  sleep(3);
  const up = () => sh('dumpsys input_method | grep -o "mInputShown=[a-z]*"').startsWith('mInputShown=true');
  if (up()) {
    const all = nodes();
    const at = all.findIndex((n) => n.class === 'android.widget.EditText' && n.focused === 'true');
    const title = all.slice(0, Math.max(0, at)).reverse().find((n) => n.class === 'android.widget.TextView' && n.text);
    if (title) { const [l, t, r, b] = /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(title.bounds).slice(1).map(Number); sh(`input tap ${Math.round((l + r) / 2)} ${Math.round((t + b) / 2)}`); sleep(2); }
  }
  console.log(`DIAG position ${side} ${screen}: keyboard ${up() ? 'STILL SHOWN' : 'closed'}`);
  let last = '';
  let fields = 0;
  for (let page = 0; page < 14; page += 1) {
    const all = nodes();
    const list = all.filter((n) => n['resource-id'] || n.text || n.focusable === 'true').map((n) => ({
      key: n['resource-id'] || n.class, type: n.class.split('.').at(-1), len: (n.text ?? '').length, field: n.class === 'android.widget.EditText', focusable: n.focusable === 'true', b: /\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(n.bounds).slice(1).map(Number),
    }));
    const now = JSON.stringify(list.map((n) => n.b));
    if (now === last) break;
    last = now;
    fields += list.filter((n) => n.field).length;
    console.log(`DIAG page ${side} ${screen} ${page}: ${list.map((n) => `${n.key.replace('android.widget.', '')} ${n.b.join(',')}`).join(' | ')}`);
    appendFileSync(file, `${JSON.stringify({ side, screen, page, list })}\n`);
    for (const n of list.filter((x) => x.field)) console.log(`DIAG field ${side} ${screen} page ${page} ${n.key} ${JSON.stringify(n.b)}`);
    sh('input swipe 8 400 8 220 900'); sleep(1.5);
  }
  console.log(`DIAG position ${side} ${screen}: field sightings ${fields}`);
} else {
  const rows = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const screens = [...new Set(rows.map((r) => r.screen))];
  let bad = 0;
  for (const s of screens) {
    const pages = (side_) => rows.filter((r) => r.screen === s && r.side === side_);
    const m = pages('main'); const f = pages('fix');
    const problems = []; const shifts = []; let compared = 0; let fields = 0; let focusM = 0; let focusF = 0;
    if (m.length !== f.length) problems.push(`pages main ${m.length}, fix ${f.length}`);
    for (let p = 0; p < Math.min(m.length, f.length); p += 1) {
      const a = m[p].list; const b = f[p].list;
      focusM += a.filter((n) => n.focusable).length; focusF += b.filter((n) => n.focusable).length;
      // pair the elements by name, in order; what has no partner is listed with its bounds
      const pairs = []; const only = { main: [], fix: [] };
      for (let i = 0, j = 0; i < a.length || j < b.length;) {
        if (a[i] && b[j] && a[i].key === b[j].key) { pairs.push([a[i], b[j]]); i += 1; j += 1; continue; }
        const inB = a[i] ? b.findIndex((n, k) => k >= j && n.key === a[i].key) : -1;
        if (a[i] && inB < 0) { only.main.push(a[i]); i += 1; } else if (b[j]) { only.fix.push(b[j]); j += 1; } else { only.main.push(a[i]); i += 1; }
      }
      for (const side_ of ['main', 'fix']) for (const n of only[side_]) {
        // is the same element (type and length of words, same left, right and height or cut by an edge) on any page of the other side?
        const others = (side_ === 'main' ? f : m).flatMap((q) => q.list.map((o) => ({ page: q.page, o })));
        const same = others.filter(({ o }) => o.key === n.key && o.len === n.len && Math.abs(o.b[0] - n.b[0]) <= 1 && Math.abs(o.b[2] - n.b[2]) <= 1);
        problems.push(`page ${p}: only on ${side_}: ${n.type} ${n.key} ${JSON.stringify(n.b)} textLen ${n.len} focusable ${n.focusable}; on the other side at ${same.length ? same.map(({ page, o }) => `page ${page} ${JSON.stringify(o.b)}`).join(', ') : 'no page'}`);
      }
      // after a scroll, or a keyboard that was closed, the whole page may sit a few px off: take that one shift out, and report it
      const d = pairs.map(([n, o]) => o.b[1] - n.b[1]).sort((x, y) => x - y);
      const shift = p === 0 && s !== 'no-change-it' ? 0 : d[Math.floor(d.length / 2)] ?? 0;
      if (shift) shifts.push(`page ${p}: ${shift}`);
      for (const [n, other] of pairs) {
        compared += 1; if (n.field) fields += 1;
        const o = other.b;
        const off = [o[0] - n.b[0], o[1] - n.b[1] - shift, o[2] - n.b[2], o[3] - n.b[3] - shift];
        // an element cut by the edge of the scroll area keeps that edge: compare its other edge only
        const cut = shift && (off[1] === -shift || off[3] === -shift);
        if (!cut && off.some((v) => Math.abs(v) > 1)) problems.push(`page ${p} ${n.key}: main ${JSON.stringify(n.b)} fix ${JSON.stringify(o)} (page shift ${shift})`);
      }
    }
    if (focusM !== focusF) problems.push(`focusable elements main ${focusM}, fix ${focusF}`);
    const calm = process.env.DIAG_LOOK === 'calm';
    if (!fields && !(calm && s === 'upload-review')) problems.push('no text field was compared');
    if (problems.length) bad += 1;
    console.log(`DIAG RESULT positions ${s} ${process.env.DIAG_LOOK} font ${process.env.DIAG_SCALE}: ${problems.length ? 'DIFFERS' : 'within 1 px'}; pages ${m.length}/${f.length}, elements compared ${compared} (text fields ${fields}), focusable ${focusM}/${focusF}, page shifts [${shifts.join(', ')}]${problems.length ? `; ${problems.slice(0, 20).join(' || ')}` : ''}`);
  }
  console.log(`::notice title=DIAG RESULT positions ${process.env.DIAG_LOOK} ${process.env.DIAG_SCALE}::${screens.length} screens, ${bad} with a difference`);
  if (bad || screens.length < (process.env.DIAG_LOOK === 'calm' ? 5 : 7)) process.exitCode = 1;
}
