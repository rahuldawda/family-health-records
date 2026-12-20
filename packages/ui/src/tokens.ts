// Design tokens from docs/design/tokens.md (sections 2.1, 5, 6). Names match the doc's dot form in
// camelCase. Android sp and web px are the same number. Add tokens here only when the doc has them.

export const colorLight = {
  surface: '#FBFAF7',
  onSurface: '#1C1B1F',
  onSurfaceVariant: '#48454E',
  surfaceContainer: '#F1EFEA',
  surfaceContainerHigh: '#E9E6E0',
  primary: '#1F5F7A',
  onPrimary: '#FFFFFF',
  primaryContainer: '#CFE8F3',
  onPrimaryContainer: '#0B3141',
  secondary: '#47606D',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#D5E4EC',
  onSecondaryContainer: '#0E1F27',
  error: '#B3261E',
  onError: '#FFFFFF',
  errorContainer: '#F9DEDC',
  onErrorContainer: '#410E0B',
  outline: '#767079',
  outlineVariant: '#CAC4D0',
} as const;

export const colorDark = {
  surface: '#121316',
  onSurface: '#E5E2E6',
  onSurfaceVariant: '#C9C5CE',
  surfaceContainer: '#1E1F23',
  surfaceContainerHigh: '#292A2F',
  primary: '#8CCDE8',
  onPrimary: '#003548',
  primaryContainer: '#134B62',
  onPrimaryContainer: '#CFE8F3',
  secondary: '#B2CBD8',
  onSecondary: '#1B333F',
  secondaryContainer: '#304A56',
  onSecondaryContainer: '#D5E4EC',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  outline: '#948F99',
  outlineVariant: '#49454F',
} as const;

export type ColorRole = keyof typeof colorLight;
export type ColorScheme = Record<ColorRole, string>;
export const color: { light: ColorScheme; dark: ColorScheme } = { light: colorLight, dark: colorDark };

export interface TypeStyle { size: number; lineHeight: number; weight: 400 | 500 | 700 }

/** Standard scale (tokens.md 5.2). */
export const type = {
  body: { size: 18, lineHeight: 28, weight: 400 },
  bodySmall: { size: 16, lineHeight: 24, weight: 400 },
  label: { size: 16, lineHeight: 24, weight: 500 },
  title: { size: 22, lineHeight: 30, weight: 500 },
  titleLarge: { size: 26, lineHeight: 34, weight: 500 },
  headline: { size: 32, lineHeight: 40, weight: 700 },
  value: { size: 36, lineHeight: 44, weight: 700 },
} as const satisfies Record<string, TypeStyle>;

/** Calm Mode scale: one step larger throughout (REQ-027). */
export const typeCalm = {
  body: { size: 22, lineHeight: 32, weight: 400 },
  bodySmall: { size: 20, lineHeight: 28, weight: 400 },
  label: { size: 20, lineHeight: 28, weight: 500 },
  title: { size: 26, lineHeight: 34, weight: 500 },
  titleLarge: { size: 30, lineHeight: 38, weight: 500 },
  headline: { size: 36, lineHeight: 44, weight: 700 },
  value: { size: 44, lineHeight: 52, weight: 700 },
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

export const radius = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, full: 999 } as const;

export const size = {
  /** Minimum touch target. */
  target: 48,
  targetCalm: 64,
  /** Main button and input height in Standard mode, which includes every screen shown before a look is chosen (OD-023, tokens.md 6). */
  targetMain: 56,
  /** Minimum supported screen width. */
  minWidth: 360,
} as const;

export const focus = { width: 3, offset: 2 } as const;

/** Web body maximum line length, in rem (tokens.md 5.2). */
export const maxLineLengthRem = 38;
