// STORY-133: the engraved rosette of the emergency card (docs/design/look/components.md section 6), like the value on a banknote: an outer wave and an inner ring. Lines only, made once from the same formula as
// the drawings, so no picture is loaded and it is sharp at every size. Around 0, 0 with a radius of 200.
const R = 200;
function ring(r0: number, a: number, n: number, count: number, steps: number, a2 = 0, n2 = 0): string {
  let out = '';
  for (let j = 0; j < count; j++) {
    const phase = (2 * Math.PI * j) / count;
    for (let k = 0; k < steps; k++) {
      const th = (k * 2 * Math.PI) / steps;
      const r = R * (r0 + a * Math.cos(n * th + phase) * (1 + a2 * Math.cos(n2 * th)));
      out += `${k ? 'L' : 'M'}${(r * Math.cos(th)).toFixed(1)} ${(r * Math.sin(th)).toFixed(1)}`;
    }
    out += 'z';
  }
  return out;
}

export type Engraving = 'full' | 'seal' | 'corner' | 'swatch';
const MAKE: Record<Engraving, () => string> = {
  full: () => ring(0.83, 0.136, 8, 20, 300, 0.25, 16) + ring(0.68, 0.07, 16, 14, 300),
  seal: () => ring(0.83, 0.136, 8, 16, 200, 0.25, 16) + ring(0.68, 0.07, 16, 10, 200),
  corner: () => ring(0.72, 0.26, 8, 12, 160),
  swatch: () => ring(0.72, 0.26, 8, 10, 120),
};
const made = new Map<Engraving, string>();
/** The lines as one SVG path. */
export function engraving(kind: Engraving): string {
  let d = made.get(kind);
  if (d === undefined) made.set(kind, (d = MAKE[kind]()));
  return d;
}
