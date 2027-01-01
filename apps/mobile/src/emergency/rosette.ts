// STORY-132 AC7: the engraving of the emergency card, as on a banknote: closed curves, each shifted a little against the one before (docs/design/look/components.md section 6). Pure.
const r1 = (n: number): string => String(Math.round(n * 10) / 10);

function ring(out: string[], steps: number, cx: number, cy: number, R: number, r0: number, a: number, waves: number, curves: number, a2: number, waves2: number): void {
  for (let j = 0; j < curves; j++) {
    const shift = (2 * Math.PI * j) / curves;
    let d = '';
    for (let k = 0; k < steps; k++) {
      const th = (2 * Math.PI * k) / steps;
      const r = R * (r0 + a * Math.cos(waves * th + shift) * (1 + a2 * Math.cos(waves2 * th)));
      d += `${k ? 'L' : 'M'}${r1(cx + r * Math.cos(th))} ${r1(cy + r * Math.sin(th))}`;
    }
    out.push(`${d}Z`);
  }
}

/** One path for the whole rosette. `fine` is the one of the large card; the small cards have fewer curves, or their lines would run together. */
export function rosettePath(cx: number, cy: number, R: number, fine: boolean): string {
  const out: string[] = [];
  const steps = fine ? 180 : 120;
  ring(out, steps, cx, cy, R, 0.8, 0.2, 8, fine ? 20 : 12, 0.25, 16);
  ring(out, steps, cx, cy, R, 0.62, 0.085, 16, fine ? 14 : 8, 0, 0);
  return out.join('');
}
