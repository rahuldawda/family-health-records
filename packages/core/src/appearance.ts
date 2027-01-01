// STORY-102: the colours-and-mode choice (docs/design/appearance.md section 1). Saved on the device only, under one key, holding these two
// words and nothing else: never sent, logged or exported. Each app reads and writes it itself; the rules for reading it are here.
export const APPEARANCE_KEY = 'fhr.appearance';

/** STORY-132. The two palettes before these, "cool" and "warm", are read as unknown words: someone who had one gets green. */
export const PALETTE_CHOICES = ['green', 'wine', 'blue', 'graphite'] as const;
export type PaletteChoice = (typeof PALETTE_CHOICES)[number];
export type ColourMode = 'system' | 'light' | 'dark';
export interface Appearance { palette: PaletteChoice; mode: ColourMode }

export const DEFAULT_APPEARANCE: Appearance = { palette: 'green', mode: 'system' };

/** A value that cannot be read resets only that setting; text that cannot be parsed resets both. Never throws. */
export function parseAppearance(raw: string | null | undefined): Appearance {
  let v: unknown = null;
  try { v = JSON.parse(raw ?? 'null'); } catch { /* not JSON: the defaults */ }
  const o = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};
  return {
    palette: PALETTE_CHOICES.find((p) => p === o['palette']) ?? DEFAULT_APPEARANCE.palette,
    mode: o['mode'] === 'light' || o['mode'] === 'dark' ? o['mode'] : 'system',
  };
}

export const storedAppearance = ({ palette, mode }: Appearance): string => JSON.stringify({ palette, mode });

/** "Same as device" follows the device; a chosen Light or Dark ignores it. */
export const resolveMode = (mode: ColourMode, deviceIsDark: boolean): 'light' | 'dark' => (mode === 'system' ? (deviceIsDark ? 'dark' : 'light') : mode);
