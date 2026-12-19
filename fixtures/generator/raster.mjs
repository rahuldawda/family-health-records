import { glyph } from './font.mjs';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashSeed(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const PW = 595, PH = 842;

// Render a draw list (points, y from top) to an 8-bit grey canvas at scale S pixels per point.
export function renderOps(ops, S, rand) {
  const W = Math.round(PW * S), H = Math.round(PH * S);
  const px = new Uint8Array(W * H).fill(255);
  const fill = (x0, y0, x1, y1, g) => {
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
    x1 = Math.min(W, Math.max(x0 + 1, Math.round(x1))); y1 = Math.min(H, Math.max(y0 + 1, Math.round(y1)));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (g < px[y * W + x]) px[y * W + x] = g;
  };
  const line = (x1, y1, x2, y2, w, g) => {
    const len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.ceil(len / 0.5));
    const t = Math.max(1, w * S);
    for (let i = 0; i <= n; i++) {
      const x = x1 + ((x2 - x1) * i) / n, y = y1 + ((y2 - y1) * i) / n;
      fill(x * S - t / 2, y * S - t / 2, x * S + t / 2, y * S + t / 2, g);
    }
  };
  for (const o of ops) {
    if (o.t === 'line') line(o.x1, o.y1, o.x2, o.y2, o.w, o.gray);
    else if (o.t === 'rect') {
      if (o.fill != null) fill(o.x * S, o.y * S, (o.x + o.w) * S, (o.y + o.h) * S, o.fill);
      if (o.stroke != null) {
        line(o.x, o.y, o.x + o.w, o.y, o.sw, o.stroke); line(o.x, o.y + o.h, o.x + o.w, o.y + o.h, o.sw, o.stroke);
        line(o.x, o.y, o.x, o.y + o.h, o.sw, o.stroke); line(o.x + o.w, o.y, o.x + o.w, o.y + o.h, o.sw, o.stroke);
      }
    } else if (o.t === 'text') {
      const k = o.size * S * 0.095;
      let cx = o.x * S;
      const baseY = (o.y + o.size * 0.12) * S;
      [...o.s].forEach((ch, i) => {
        const g = glyph(ch);
        let dx = 0, dy = 0, kk = k;
        if (o.hand) { dx = (rand() - 0.5) * k * 1.2; dy = (rand() - 0.5) * k * 1.8 + i * 0.05 * k; kk = k * (1 + (rand() - 0.5) * 0.35); }
        const gray = o.hand ? 20 : o.gray;
        g.forEach((row, ry) => row.forEach((on, rx) => {
          if (!on) return;
          const x0 = cx + dx + rx * kk, y0 = baseY + dy + ry * kk;
          fill(x0, y0, x0 + kk * (o.bold || o.hand ? 1.55 : 1), y0 + kk * (o.hand ? 1.3 : 1), gray);
        }));
        cx += 6 * k * (o.hand ? 1.15 : 1);
      });
    }
  }
  return { px, W, H };
}

function boxBlur(src, W, H) {
  const tmp = new Float32Array(W * H), out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = src[y * W + Math.max(0, x - 1)], b = src[y * W + x], c = src[y * W + Math.min(W - 1, x + 1)];
    tmp[y * W + x] = (a + b + c) / 3;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = tmp[Math.max(0, y - 1) * W + x], b = tmp[y * W + x], c = tmp[Math.min(H - 1, y + 1) * W + x];
    out[y * W + x] = Math.round((a + b + c) / 3);
  }
  return out;
}

// Simulates scanning / photographing: rotate, shrink, blur, light gradient, noise, speckles.
export function postProcess({ px, W, H }, o, rand) {
  const src = o.blur ? boxBlur(px, W, H) : px;
  const out = new Uint8Array(W * H * 4);
  const a = (o.angle * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), sc = o.scale || 1, cx = W / 2, cy = H / 2;
  const ink = o.ink, paper = o.paper, bg = o.bg, lo = o.light ? o.light[0] : 1, hi = o.light ? o.light[1] : 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - cx, dy = y - cy;
    const sx = (cs * dx + sn * dy) / sc + cx, sy = (-sn * dx + cs * dy) / sc + cy;
    const inside = sx >= 0 && sx < W - 1 && sy >= 0 && sy < H - 1;
    const l = lo + (hi - lo) * (x / W) * 0.7 + (hi - lo) * (y / H) * 0.3;
    const n = (rand() + rand() - 1) * o.noise;
    const i = (y * W + x) * 4;
    if (inside) {
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      const g = src[y0 * W + x0] * (1 - fx) * (1 - fy) + src[y0 * W + x0 + 1] * fx * (1 - fy) +
        src[(y0 + 1) * W + x0] * (1 - fx) * fy + src[(y0 + 1) * W + x0 + 1] * fx * fy;
      const t = Math.min(1, Math.max(0, (g / 255) * l + n / 255));
      for (let c = 0; c < 3; c++) out[i + c] = Math.round(ink[c] + (paper[c] - ink[c]) * t);
    } else {
      for (let c = 0; c < 3; c++) out[i + c] = Math.round(Math.min(255, Math.max(0, bg[c] * l + n)));
    }
    out[i + 3] = 255;
  }
  for (let s = 0; s < (o.speckles || 0); s++) {
    const x = Math.floor(rand() * (W - 3)), y = Math.floor(rand() * (H - 3)), d = 40 + rand() * 60;
    for (let yy = 0; yy < 2; yy++) for (let xx = 0; xx < 2; xx++) {
      const i = ((y + yy) * W + x + xx) * 4;
      for (let c = 0; c < 3; c++) out[i + c] = Math.min(out[i + c], d);
    }
  }
  return { data: out, W, H };
}
