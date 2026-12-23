// Page / fixture model. Pages are draw lists (A4, points, y from top) rendered to PDF or raster.
export const PW = 595, PH = 842;

export const R = (code, name, vt, unit, ref, mark = null, panel = null) => ({ code, name, vt, unit, ref, mark, panel });

const num = '(-?\\d[\\d,]*(?:\\.\\d+)?)';
export function parseVal(vt) {
  const m = new RegExp(`^[<>]\\s*${num}$|^${num}$`).exec(vt.trim());
  return m ? Number(String(m[1] ?? m[2]).replaceAll(',', '')) : null;
}
export function parseRef(t) {
  let m;
  if ((m = new RegExp(`${num}\\s*-\\s*${num}`).exec(t))) return [Number(m[1].replaceAll(',', '')), Number(m[2].replaceAll(',', ''))];
  if ((m = new RegExp(`<\\s*=?\\s*${num}`).exec(t)) || (m = new RegExp(`upto\\s*${num}`, 'i').exec(t))) return [null, Number(m[1].replaceAll(',', ''))];
  if ((m = new RegExp(`>\\s*=?\\s*${num}`).exec(t))) return [Number(m[1].replaceAll(',', '')), null];
  return [null, null];
}
const dmy = (d) => `${d.slice(8)}-${d.slice(5, 7)}-${d.slice(0, 4)}`;
const estW = (s, size) => [...s].reduce((a, c) => a + (/[A-Z]/.test(c) ? 0.69 : /[ ilI.,:;|']/.test(c) ? 0.3 : 0.54), 0) * size;

export const LAYOUTS = {
  single: { size: 9, rh: 16, x0: 0, cols: { name: 40, vt: 300, mark: 312, unit: 350, ref: 455 }, head: 'Reference Range' },
  two: { size: 8, rh: 14, x0: 0, cols: { name: 0, vt: 158, mark: 164, unit: 180, ref: 218 }, head: 'Ref. Range' },
};

class Page {
  constructor(fx, n, kind, keep, removed) {
    Object.assign(this, { fx, n, kind, keep, removed, ops: [], panel: '', footer: true });
  }
  text(x, y, s, { size = 9, bold = false, align = 'l', gray = 0, hand = false } = {}) {
    s = this.fx.T(s);
    if (align === 'r') x -= estW(s, size);
    else if (align === 'c') x -= estW(s, size) / 2;
    this.ops.push({ t: 'text', x, y, s, size, bold, gray, hand });
  }
  line(x1, y1, x2, y2, w = 0.6, gray = 0) { this.ops.push({ t: 'line', x1, y1, x2, y2, w, gray }); }
  rect(x, y, w, h, { fill = null, stroke = null, sw = 0.8 } = {}) { this.ops.push({ t: 'rect', x, y, w, h, fill, stroke, sw }); }

  header(compact = false) {
    const d = this.fx.doc;
    this.text(40, 30, d.lab_name, { size: 15, bold: true });
    if (compact) {
      this.text(555, 34, `Patient: ${d.patient_name}   Report ID: ${this.fx.reportId}`, { size: 8, align: 'r' });
      this.line(40, 52, 555, 52, 0.8);
      return 70;
    }
    this.text(40, 50, '12 Sample Road, Example City - 000000 | Phone 000-000-0000', { size: 8 });
    this.line(40, 66, 555, 66, 0.8);
    const L = [['Patient Name', d.patient_name], ['Age / Sex', this.fx.age], ['Referred By', d.doctor]];
    const D3 = this.fx.doc.dates;
    if (D3) { // three different dates: collection, reporting, printing (S5-A8 AC-3)
      L.push(['Report ID', this.fx.reportId]);
      const R3 = [['Sample Collected', dmy(D3.collection)], ['Reported', dmy(D3.reporting)], ['Printed', dmy(D3.printed)]];
      L.forEach(([k, v], i) => { this.text(40, 76 + i * 14, `${k}:`, { size: 9, bold: true }); this.text(120, 76 + i * 14, v, { size: 9 }); });
      R3.forEach(([k, v], i) => { this.text(340, 76 + i * 14, `${k}:`, { size: 9, bold: true }); this.text(440, 76 + i * 14, v, { size: 9 }); });
      this.line(40, 132, 555, 132, 0.8);
      return 146;
    }
    const Rr = [['Sample Date', dmy(d.date)], ['Report Date', dmy(d.date)], ['Report ID', this.fx.reportId]];
    L.forEach(([k, v], i) => { this.text(40, 76 + i * 14, `${k}:`, { size: 9, bold: true }); this.text(120, 76 + i * 14, v, { size: 9 }); });
    Rr.forEach(([k, v], i) => { this.text(340, 76 + i * 14, `${k}:`, { size: 9, bold: true }); this.text(420, 76 + i * 14, v, { size: 9 }); });
    this.line(40, 122, 555, 122, 0.8);
    return 136;
  }
  title(y, s, size = 12) { this.text(297, y, s, { size, bold: true, align: 'c' }); return y + size + 10; }
  tableHead(y, L = 'single', x0 = 0) {
    const c = LAYOUTS[L], X = c.cols;
    this.text(x0 + X.name, y, 'Test', { size: c.size, bold: true });
    this.text(x0 + X.vt, y, 'Result', { size: c.size, bold: true, align: 'r' });
    this.text(x0 + X.unit, y, 'Unit', { size: c.size, bold: true });
    this.text(x0 + X.ref, y, c.head, { size: c.size, bold: true });
    this.line(x0 + X.name, y + c.size + 4, x0 + X.name + (L === 'single' ? 515 : 250), y + c.size + 4, 0.5);
    return y + c.rh + 2;
  }
  section(y, title, L = 'single', x0 = 0) {
    this.panel = title;
    const c = LAYOUTS[L];
    this.text(x0 + c.cols.name, y, title, { size: c.size + 1, bold: true });
    return this.tableHead(y + c.size + 6, L, x0);
  }
  rows(y, list, L = 'single', x0 = 0) {
    const c = LAYOUTS[L], X = c.cols;
    for (const r of list) {
      const [n1, n2] = r.name.split('\n');
      this.text(x0 + X.name, y, n1, { size: c.size });
      if (n2) this.text(x0 + X.name, y + c.size + 2, n2, { size: c.size });
      this.text(x0 + X.vt, y, r.vt, { size: c.size, bold: !!r.mark, align: 'r' });
      if (r.mark) this.text(x0 + X.mark, y, r.mark, { size: c.size, bold: true });
      if (r.unit) this.text(x0 + X.unit, y, r.unit, { size: c.size });
      if (r.ref) this.text(x0 + X.ref, y, r.ref, { size: c.size });
      this.record(r);
      this.line(x0 + X.name, y + c.rh - 2, x0 + X.name + (L === 'single' ? 515 : 250), y + c.rh - 2, 0.25, 0.85);
      y += c.rh + (n2 ? c.size + 2 : 0);
    }
    if (y > 790) throw new Error(`page overflow in ${this.fx.id}`);
    return y;
  }
  record(r, panel = this.panel) {
    if (!r.code) return;
    const T = this.fx.T, [lo, hi] = parseRef(r.ref || ''), value = parseVal(r.vt);
    let flag = null;
    if (r.mark === 'H' || r.mark === 'L') flag = r.mark;
    else if (r.mark === '*') {
      if (value === null) throw new Error(`'*' on ordinal value in ${this.fx.id}`);
      flag = hi !== null && value > hi ? 'H' : lo !== null && value < lo ? 'L' : null;
      if (!flag) throw new Error(`'*' mark without out-of-range value in ${this.fx.id}: ${r.code}`);
    }
    this.fx.values.push({
      marker_code: r.code, raw_name: T(r.name.replace('\n', ' ')), value_text: T(r.vt), value, unit: T(r.unit || ''),
      ref_range_text: T(r.ref || ''), ref_low: lo, ref_high: hi, flag, page: this.n, panel: T(r.panel ?? panel),
    });
  }
  // Dashboard-style boxes holding values.
  tiles(y, list, cols = 3) {
    const w = 165, h = 74, gap = 10;
    list.forEach((r, i) => {
      const x = 40 + (i % cols) * (w + gap), yy = y + Math.floor(i / cols) * (h + gap);
      this.rect(x, yy, w, h, { stroke: 0.3, sw: 1 });
      this.text(x + 8, yy + 6, r.name, { size: 8, bold: true });
      this.text(x + 8, yy + 22, r.vt, { size: 18, bold: true });
      if (r.mark) this.text(x + w - 10, yy + 8, r.mark, { size: 11, bold: true, align: 'r' });
      this.text(x + 8, yy + 46, r.unit, { size: 8 });
      this.text(x + 8, yy + 58, 'Ref:', { size: 7.5 });
      this.text(x + 32, yy + 58, r.ref, { size: 7.5 });
      this.record(r, 'Health Snapshot');
    });
    return y + Math.ceil(list.length / cols) * (h + gap);
  }
  bars(x, y, w, h, title, data, ticks) {
    this.text(x + w / 2, y, title, { size: 10, bold: true, align: 'c' });
    const top = y + 22, bh = h - 44, max = ticks[ticks.length - 1];
    this.line(x + 36, top, x + 36, top + bh, 0.8); this.line(x + 36, top + bh, x + w, top + bh, 0.8);
    ticks.forEach((t) => { const ty = top + bh - (t / max) * bh; this.line(x + 32, ty, x + w, ty, 0.2, 0.7); this.text(x + 28, ty - 4, String(t), { size: 7, align: 'r' }); });
    const bw = (w - 50) / data.length;
    data.forEach((d, i) => {
      const bhh = (d.v / max) * bh;
      this.rect(x + 44 + i * bw, top + bh - bhh, bw * 0.55, bhh, { fill: 0.45 });
      this.text(x + 44 + i * bw + bw * 0.27, top + bh + 6, d.label, { size: 7, align: 'c' });
    });
    return y + h;
  }
  lines(x, y, w, h, title, data, ticks) {
    this.text(x + w / 2, y, title, { size: 10, bold: true, align: 'c' });
    const top = y + 22, bh = h - 44, [mn, mx] = [ticks[0], ticks[ticks.length - 1]];
    this.line(x + 36, top, x + 36, top + bh, 0.8); this.line(x + 36, top + bh, x + w, top + bh, 0.8);
    ticks.forEach((t) => { const ty = top + bh - ((t - mn) / (mx - mn)) * bh; this.line(x + 32, ty, x + w, ty, 0.2, 0.7); this.text(x + 28, ty - 4, String(t), { size: 7, align: 'r' }); });
    const step = (w - 60) / (data.length - 1);
    const pts = data.map((d, i) => [x + 46 + i * step, top + bh - ((d.v - mn) / (mx - mn)) * bh]);
    pts.slice(1).forEach((p, i) => this.line(pts[i][0], pts[i][1], p[0], p[1], 1.4, 0.2));
    pts.forEach((p, i) => { this.rect(p[0] - 2, p[1] - 2, 4, 4, { fill: 0.1 }); this.text(p[0], top + bh + 6, data[i].label, { size: 7, align: 'c' }); });
    return y + h;
  }
  paragraph(x, y, lines, size = 9, lh = 13) { lines.forEach((l, i) => this.text(x, y + i * lh, l, { size })); return y + lines.length * lh; }
}

export class Fixture {
  constructor(def) {
    this.id = def.id; this.def = def; this.pages = []; this.values = [];
    this.upper = !!def.upper;
    this.T = def.upper ? (s) => s.replace(/µ/g, 'u').toUpperCase() : (s) => s;
    const d = def.doc;
    this.doc = {
      type: d.type || 'lab_report', date: d.date, lab_name: this.T(d.lab_name ?? 'Example Diagnostics Lab'),
      doctor: this.T(d.doctor ?? 'Dr. Example Referrer'), patient_name: this.T(d.patient_name ?? 'Test Patient A'),
      handwritten: !!d.handwritten,
    };
    if (d.dates) this.doc.dates = d.dates; // optional: { collection, reporting, printed }, document.date is the collection date
    this.age = this.T(def.age ?? '45 Y / Male');
    this.reportId = this.T(def.reportId ?? `EX-${def.id.slice(2, 4)}-0001`);
  }
  page(kind = 'values', { keep = true, removed = false } = {}) {
    const p = new Page(this, this.pages.length + 1, kind, keep, removed);
    this.pages.push(p);
    return p;
  }
  finish() {
    const N = this.pages.length;
    for (const p of this.pages) if (p.footer && p.ops.length) {
      p.line(40, 806, 555, 806, 0.5);
      p.text(40, 812, `${this.doc.lab_name} | Page ${p.n} of ${N}`, { size: 8 });
      p.text(555, 812, 'SYNTHETIC TEST DOCUMENT - NOT A REAL REPORT', { size: 8, align: 'r' });
    }
  }
  expected() {
    const e = {
      fixture_id: this.id, synthetic: true, description: this.def.desc, layout_tags: this.def.tags, source_type: this.def.source,
      document: this.doc,
      pages: this.pages.map((p) => ({ page: p.n, kind: p.kind, must_keep: p.keep })),
      expected_removed_pages: this.pages.filter((p) => p.removed).map((p) => p.n),
      values: this.values,
    };
    if (this.def.mustNotMerge) e.must_not_merge = this.def.mustNotMerge;
    return e;
  }
}
