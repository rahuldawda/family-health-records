// Design tokens from docs/design/tokens.md (sections 2 to 6). Names match the doc's dot form in
// camelCase. Android sp and web px are the same number. Add tokens here only when the doc has them.
// Four colour sets with the same role names (OD-034, OD-035): palettes Cool (default) and Warm, each light and dark.

/** Cool light. */
export const colorLight = {
  surface: '#F3F4F6',
  surfaceContainer: '#FFFFFF',
  surfaceContainerHigh: '#E9EBEE',
  onSurface: '#101418',
  onSurfaceVariant: '#4B535C',
  primary: '#005E66',
  onPrimary: '#FFFFFF',
  primaryContainer: '#DCEFF0',
  onPrimaryContainer: '#002F33',
  secondary: '#44606A',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#DAE6EA',
  onSecondaryContainer: '#0D2026',
  error: '#B3261E',
  onError: '#FFFFFF',
  errorContainer: '#F9DEDC',
  onErrorContainer: '#410E0B',
  outline: '#737B84',
  outlineVariant: '#DEE1E5',
  statusHigh: '#A04A00',
  statusHighContainer: '#FCEAD6',
  statusHighOnContainer: '#3F1E00',
  statusLow: '#383DA5',
  statusLowContainer: '#E5E8FA',
  statusLowOnContainer: '#121B52',
  statusInRange: '#1B7340',
  statusInRangeContainer: '#E0F1E8',
  statusInRangeOnContainer: '#082A18',
  statusUnverified: '#50535A',
  statusUnverifiedContainer: '#EBEDF0',
  statusUnverifiedOnContainer: '#20252B',
  statusSourceDeleted: '#611542',
  statusSourceDeletedContainer: '#F8E3EF',
  statusSourceDeletedOnContainer: '#41102B',
  statusNoRange: '#433700',
  statusNoRangeContainer: '#F1EACB',
  statusNoRangeOnContainer: '#2C2300',
  chartSeries1: '#005E66',
  chartSeries2: '#963A00',
  chartSeries3: '#C15B97',
  chartSeries4: '#476BE3',
  chartSeries5: '#7E7527',
  chartSeries6: '#8C3EB7',
  chartSeries7: '#542507',
  chartSeries8: '#1B294D',
  chartBandFill: '#E3E9EC',
  scrim: 'rgba(0, 0, 0, 0.4)',
} as const;

/** Cool dark. */
export const colorDark = {
  surface: '#000000',
  surfaceContainer: '#17191C',
  surfaceContainerHigh: '#24272B',
  onSurface: '#F2F4F6',
  onSurfaceVariant: '#B7BEC6',
  primary: '#6FD3DA',
  onPrimary: '#00363B',
  primaryContainer: '#0B454B',
  onPrimaryContainer: '#CDF3F5',
  secondary: '#AFC8D0',
  onSecondary: '#17323A',
  secondaryContainer: '#2E474F',
  onSecondaryContainer: '#D6E8EE',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  outline: '#7F8790',
  outlineVariant: '#2E3237',
  statusHigh: '#F37F2A',
  statusHighContainer: '#4F2A06',
  statusHighOnContainer: '#FFE5CC',
  statusLow: '#6AA0FD',
  statusLowContainer: '#262F6B',
  statusLowOnContainer: '#E2E6FF',
  statusInRange: '#69C585',
  statusInRangeContainer: '#11452C',
  statusInRangeOnContainer: '#D6F5E3',
  statusUnverified: '#BCC5D2',
  statusUnverifiedContainer: '#363B41',
  statusUnverifiedOnContainer: '#F2F4F6',
  statusSourceDeleted: '#D284C1',
  statusSourceDeletedContainer: '#57203F',
  statusSourceDeletedOnContainer: '#FBE0EE',
  statusNoRange: '#F2DF87',
  statusNoRangeContainer: '#463B0C',
  statusNoRangeOnContainer: '#F5ECC4',
  chartSeries1: '#6FD3DA',
  chartSeries2: '#FEA902',
  chartSeries3: '#E04D74',
  chartSeries4: '#4A80F4',
  chartSeries5: '#AD7D1A',
  chartSeries6: '#4CBA89',
  chartSeries7: '#D26BCA',
  chartSeries8: '#B1E871',
  chartBandFill: '#262B30',
  scrim: 'rgba(0, 0, 0, 0.6)',
} as const;

/** Warm light. */
export const warmLight = {
  surface: '#F4EFE9',
  surfaceContainer: '#FFFCF8',
  surfaceContainerHigh: '#EAE3DA',
  onSurface: '#241E1A',
  onSurfaceVariant: '#564C44',
  primary: '#55306B',
  onPrimary: '#FFFFFF',
  primaryContainer: '#EEE3F4',
  onPrimaryContainer: '#2D1140',
  secondary: '#6B5566',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#EFE0E9',
  onSecondaryContainer: '#27151F',
  error: '#B3261E',
  onError: '#FFFFFF',
  errorContainer: '#F9DEDC',
  onErrorContainer: '#410E0B',
  outline: '#83776C',
  outlineVariant: '#DDD4C9',
  statusHigh: '#A04A00',
  statusHighContainer: '#FCEAD6',
  statusHighOnContainer: '#3F1E00',
  statusLow: '#383DA5',
  statusLowContainer: '#E5E8FA',
  statusLowOnContainer: '#121B52',
  statusInRange: '#1B7340',
  statusInRangeContainer: '#E0F1E8',
  statusInRangeOnContainer: '#082A18',
  statusUnverified: '#50535A',
  statusUnverifiedContainer: '#EBEDF0',
  statusUnverifiedOnContainer: '#20252B',
  statusSourceDeleted: '#611542',
  statusSourceDeletedContainer: '#F8E3EF',
  statusSourceDeletedOnContainer: '#41102B',
  statusNoRange: '#433700',
  statusNoRangeContainer: '#F1EACB',
  statusNoRangeOnContainer: '#2C2300',
  chartSeries1: '#55306B',
  chartSeries2: '#963A00',
  chartSeries3: '#C15B97',
  chartSeries4: '#476BE3',
  chartSeries5: '#7E7527',
  chartSeries6: '#8C3EB7',
  chartSeries7: '#542507',
  chartSeries8: '#1B294D',
  chartBandFill: '#ECE7DC',
  scrim: 'rgba(0, 0, 0, 0.4)',
} as const;

/** Warm dark. */
export const warmDark = {
  surface: '#161210',
  surfaceContainer: '#211C19',
  surfaceContainerHigh: '#2E2823',
  onSurface: '#F1EAE3',
  onSurfaceVariant: '#C9BDB2',
  primary: '#D9B6EE',
  onPrimary: '#35124A',
  primaryContainer: '#48285C',
  onPrimaryContainer: '#F2E0FB',
  secondary: '#D3BFCB',
  onSecondary: '#382C33',
  secondaryContainer: '#50424A',
  onSecondaryContainer: '#F2DDE7',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  outline: '#948779',
  outlineVariant: '#3A332D',
  statusHigh: '#F37F2A',
  statusHighContainer: '#4F2A06',
  statusHighOnContainer: '#FFE5CC',
  statusLow: '#6AA0FD',
  statusLowContainer: '#262F6B',
  statusLowOnContainer: '#E2E6FF',
  statusInRange: '#69C585',
  statusInRangeContainer: '#11452C',
  statusInRangeOnContainer: '#D6F5E3',
  statusUnverified: '#BCC5D2',
  statusUnverifiedContainer: '#363B41',
  statusUnverifiedOnContainer: '#F2F4F6',
  statusSourceDeleted: '#D284C1',
  statusSourceDeletedContainer: '#57203F',
  statusSourceDeletedOnContainer: '#FBE0EE',
  statusNoRange: '#F2DF87',
  statusNoRangeContainer: '#463B0C',
  statusNoRangeOnContainer: '#F5ECC4',
  chartSeries1: '#D9B6EE',
  chartSeries2: '#FEA902',
  chartSeries3: '#E04D74',
  chartSeries4: '#4A80F4',
  chartSeries5: '#AD7D1A',
  chartSeries6: '#4CBA89',
  chartSeries7: '#D26BCA',
  chartSeries8: '#B1E871',
  chartBandFill: '#2D2925',
  scrim: 'rgba(0, 0, 0, 0.6)',
} as const;

export type ColorRole = keyof typeof colorLight;
export type ColorScheme = Record<ColorRole, string>;
export type Palette = 'cool' | 'warm';
export const palettes: Record<Palette, { light: ColorScheme; dark: ColorScheme }> = {
  cool: { light: colorLight, dark: colorDark },
  warm: { light: warmLight, dark: warmDark },
};
/** The default palette, under the name the code and tests used before there was a choice. */
export const color: { light: ColorScheme; dark: ColorScheme } = palettes.cool;

export interface TypeStyle { size: number; lineHeight: number; weight: 400 | 500 | 700 }

/** Standard scale (tokens.md 5.2, STORY-129): the sizes of a regular app. `bodySmall` is for a whole sentence in small text, `caption` for a word, a date or a status. Nothing is smaller than `caption`. */
export const type = {
  body: { size: 15, lineHeight: 22, weight: 400 },
  bodySmall: { size: 13, lineHeight: 18, weight: 400 },
  caption: { size: 12, lineHeight: 16, weight: 400 },
  label: { size: 13, lineHeight: 18, weight: 500 },
  title: { size: 16, lineHeight: 22, weight: 700 },
  titleLarge: { size: 18, lineHeight: 24, weight: 500 },
  headline: { size: 22, lineHeight: 28, weight: 700 },
  value: { size: 22, lineHeight: 28, weight: 700 },
  hero: { size: 34, lineHeight: 40, weight: 700 },
} as const satisfies Record<string, TypeStyle>;

/** Calm Mode scale: one step larger throughout (REQ-027). */
export const typeCalm = {
  body: { size: 22, lineHeight: 32, weight: 400 },
  bodySmall: { size: 20, lineHeight: 28, weight: 400 },
  /** Calm has one small size. */
  caption: { size: 20, lineHeight: 28, weight: 400 },
  label: { size: 20, lineHeight: 28, weight: 500 },
  title: { size: 26, lineHeight: 34, weight: 700 },
  titleLarge: { size: 30, lineHeight: 38, weight: 500 },
  headline: { size: 36, lineHeight: 44, weight: 700 },
  value: { size: 44, lineHeight: 52, weight: 700 },
  hero: { size: 64, lineHeight: 68, weight: 700 },
} as const satisfies Record<string, TypeStyle>;

/**
 * For a person in Calm, the places that have no Calm size of their own. They drew the Standard scale as it was before STORY-129 and keep those numbers, because the owner wants Calm unchanged.
 * Do not use it for anything new: new Calm work takes `typeCalm`. tokens.md 5.2, "Calm where it has no size of its own".
 */
export const typeInCalm = {
  body: { size: 18, lineHeight: 28, weight: 400 },
  bodySmall: { size: 16, lineHeight: 24, weight: 400 },
  caption: { size: 16, lineHeight: 24, weight: 400 },
  label: { size: 17, lineHeight: 24, weight: 500 },
  title: { size: 20, lineHeight: 28, weight: 700 },
  titleLarge: { size: 26, lineHeight: 34, weight: 500 },
  headline: { size: 32, lineHeight: 40, weight: 700 },
  value: { size: 36, lineHeight: 44, weight: 700 },
  hero: { size: 56, lineHeight: 60, weight: 700 },
} as const satisfies Record<keyof typeof type, TypeStyle>;

/** The closer lines of the person pages and Trends in Calm, and (`typeInCalmClose`) of the parts of them without a Calm size. Kept as they were; Standard uses its ordinary sizes there. */
export const typeCalmClose = { body: { size: 22, lineHeight: 30, weight: 400 } } as const satisfies Record<string, TypeStyle>;
export const typeInCalmClose = {
  body: { size: 18, lineHeight: 26, weight: 400 },
  small: { size: 16, lineHeight: 22, weight: 400 },
  title: { size: 22, lineHeight: 30, weight: 700 },
} as const satisfies Record<string, TypeStyle>;

/** Doctor Mode scale (REQ-016, REQ-017). */
export const typeDoctor = {
  body: { size: 28, lineHeight: 40, weight: 400 },
  label: { size: 24, lineHeight: 32, weight: 500 },
  title: { size: 32, lineHeight: 44, weight: 700 },
  headline: { size: 40, lineHeight: 52, weight: 700 },
  value: { size: 56, lineHeight: 64, weight: 700 },
} as const satisfies Record<string, TypeStyle>;

/** Base unit 4 (tokens.md 6). */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64 } as const;

export const radius = { xs: 4, sm: 8, md: 16, lg: 16, xl: 24, full: 999 } as const;

export const size = {
  /** Minimum touch target. */
  target: 48,
  targetCalm: 64,
  /** A row in a list on the Calm Family pages (design contract STORY-110 3c). */
  rowCalm: 80,
  /** Main button and input height in Standard mode, which includes every screen shown before a look is chosen (OD-023, tokens.md 6; 56 before STORY-129). */
  targetMain: 48,
  /** A list row in Standard (72 with two lines before STORY-129). */
  row: 56,
  /** A tab of the bottom bar: an icon over a word. */
  tab: 56,
  /** Minimum supported screen width. */
  minWidth: 360,
} as const;

/** Heights for a person in Calm where Calm has none of its own (see `typeInCalm`). */
export const sizeInCalm = { targetMain: 56, row: 72 } as const;

/** Vertical room that goes with the text size: above a screen's first line, and between its sections. */
export const gap = { top: 20, section: 20 } as const;
/** The same for a person in Calm: unchanged by STORY-129. */
export const gapInCalm = { top: 32, section: 24 } as const;

export const focus = { width: 3, offset: 2 } as const;

/** Web body maximum line length, in rem (tokens.md 5.2). */
export const maxLineLengthRem = 38;
