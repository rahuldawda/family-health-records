// Design tokens: docs/design/look/components.md (the look, STORY-132) and docs/design/tokens.md. Android sp/dp and web px are the same number. Add tokens here only when a document has them.

/**
 * The colours of the look (STORY-132; docs/design/look/components.md section 1). A colour is a mode (light, dark) and a theme (green, wine, blue, graphite).
 * `MODE` is the same in every theme. `THEME` may colour only the emergency card, the one filled button, a ticked box or dot and the logo: never text, icons, links, focus, charts, bars, status or errors,
 * so Blue cannot be read as Low and Wine cannot be read as an error.
 */
const MODE = {
  light: {
    ground: '#F4F6F6', hover: '#E9EDEC', pressed: '#DFE5E3', ink: '#121716', ink2: '#48514F',
    ink3: '#5F6866', disabled: '#98A19F', line: '#DCE1E0', edge: '#77827F', track: '#C6CECC',
    band: '#77827F', rangeFill: '#EDF1F0', chip: '#D9DFDD', engrave: '#E1E7E5', high: '#98471B',
    low: '#3A5889', onInk: '#FFFFFF',
  },
  dark: {
    ground: '#0E1211', hover: '#222827', pressed: '#2B3231', ink: '#EDF1EF', ink2: '#AEB7B4',
    ink3: '#929C99', disabled: '#5E6866', line: '#2A3130', edge: '#75807D', track: '#3A4341',
    band: '#75807D', rangeFill: '#212827', chip: '#333B39', engrave: '#222927', high: '#DE9F78',
    low: '#9DB4DB', onInk: '#0E1211',
  },
} as const;
/** The white surface, the error ink and the scrim: their names are older than the look. */
const SHEET = { light: { surface: '#FFFFFF', error: '#AE1F2B', scrim: 'rgba(18, 23, 22, 0.4)' }, dark: { surface: '#181D1C', error: '#F2918F', scrim: 'rgba(0, 0, 0, 0.65)' } } as const;
/** More than one line in a chart (STORY-026): the look has no colours for these, so lines 3 to 8 keep the ones they had. Line 2 was brown, nearly the colour of High. Line 1 is ink. */
const SERIES = {
  light: { chartSeries2: '#0B7A6B', chartSeries3: '#C15B97', chartSeries4: '#476BE3', chartSeries5: '#7E7527', chartSeries6: '#8C3EB7', chartSeries7: '#542507', chartSeries8: '#1B294D' },
  dark: { chartSeries2: '#7FD9E8', chartSeries3: '#E04D74', chartSeries4: '#4A80F4', chartSeries5: '#AD7D1A', chartSeries6: '#4CBA89', chartSeries7: '#D26BCA', chartSeries8: '#B1E871' },
} as const;
const THEME = {
  green: {
    light: { card: '#12362D', cardPrint: '#235346', cardLit: '#3A7161', cardDark: '#0C2821', cardEdge: '#4E7D6F', cardSide: '#0A211B', cardInk: '#F3F7F5', cardInk2: '#B5C8C1', accent: '#1B4A3E', accentHover: '#143A30', accentPressed: '#0F2E26', onAccent: '#FFFFFF' },
    dark: { card: '#15392F', cardPrint: '#275A4B', cardLit: '#417969', cardDark: '#0E2A22', cardEdge: '#5A8C7D', cardSide: '#0B231C', cardInk: '#F3F7F5', cardInk2: '#B5C8C1', accent: '#275A4B', accentHover: '#2F6A59', accentPressed: '#1F4A3D', onAccent: '#FFFFFF' },
  },
  wine: {
    light: { card: '#4B1E27', cardPrint: '#70323E', cardLit: '#944A58', cardDark: '#39151C', cardEdge: '#9E5C66', cardSide: '#2F1117', cardInk: '#FBF4F5', cardInk2: '#D9BABE', accent: '#652A36', accentHover: '#50202A', accentPressed: '#401921', onAccent: '#FFFFFF' },
    dark: { card: '#4F2029', cardPrint: '#793643', cardLit: '#9D525F', cardDark: '#3B171E', cardEdge: '#AF6974', cardSide: '#321218', cardInk: '#FBF4F5', cardInk2: '#D9BABE', accent: '#793643', accentHover: '#8E4150', accentPressed: '#652C37', onAccent: '#FFFFFF' },
  },
  blue: {
    light: { card: '#123149', cardPrint: '#234D6D', cardLit: '#396A90', cardDark: '#0C2437', cardEdge: '#4D7798', cardSide: '#0A1E2D', cardInk: '#F3F6FA', cardInk2: '#B4C5D4', accent: '#1B4462', accentHover: '#14354E', accentPressed: '#0F2A3E', onAccent: '#FFFFFF' },
    dark: { card: '#15344C', cardPrint: '#265376', cardLit: '#407298', cardDark: '#0E2639', cardEdge: '#5985A9', cardSide: '#0B2030', cardInk: '#F3F6FA', cardInk2: '#B4C5D4', accent: '#265376', accentHover: '#2E628A', accentPressed: '#1E4462', onAccent: '#FFFFFF' },
  },
  graphite: {
    light: { card: '#2B302F', cardPrint: '#444B4A', cardLit: '#5F6766', cardDark: '#1F2323', cardEdge: '#6C7473', cardSide: '#1A1D1D', cardInk: '#F5F6F6', cardInk2: '#C0C4C3', accent: '#3B4241', accentHover: '#2E3333', accentPressed: '#242928', onAccent: '#FFFFFF' },
    dark: { card: '#2D3332', cardPrint: '#495150', cardLit: '#666F6E', cardDark: '#212525', cardEdge: '#7A8281', cardSide: '#1B1F1E', cardInk: '#F5F6F6', cardInk2: '#C0C4C3', accent: '#495150', accentHover: '#57605F', accentPressed: '#3C4242', onAccent: '#FFFFFF' },
  },
} as const;

export type Palette = keyof typeof THEME;
export type ThemeRole = keyof (typeof THEME)['green']['light'];
/** The roles that change with the theme; every other role is the same in all four. */
export const themeRoles = Object.keys(THEME.green.light) as ThemeRole[];
export const paletteNames = Object.keys(THEME) as Palette[];

/**
 * All roles of one mode and theme. The first group are the names of the look. The second are the names the screens used before it, each given the value the look has for that use; new work takes the first group.
 * `surface` is the page (the look's "ground") and `surfaceContainer` the white surface on it (the look's "surface").
 */
function scheme(mode: 'light' | 'dark', theme: Palette) {
  const m = MODE[mode];
  const s = SHEET[mode];
  const word = { ink: m.ink2, fill: m.rangeFill, onFill: m.ink };
  return {
    ...m,
    ...THEME[theme][mode],
    surface: m.ground, surfaceContainer: s.surface, surfaceContainerHigh: m.hover, onSurface: m.ink, onSurfaceVariant: m.ink2,
    // links, focus, icons and the chosen one are ink; a filled button is `accent`
    primary: m.ink, onPrimary: m.onInk, primaryContainer: m.hover, onPrimaryContainer: m.ink,
    secondary: m.ink2, onSecondary: m.onInk, secondaryContainer: m.chip, onSecondaryContainer: m.ink,
    error: s.error, onError: m.onInk, errorContainer: s.surface, onErrorContainer: m.ink,
    outline: m.edge, outlineVariant: m.line,
    statusHigh: m.high, statusHighContainer: word.fill, statusHighOnContainer: word.onFill,
    statusLow: m.low, statusLowContainer: word.fill, statusLowOnContainer: word.onFill,
    // in range has no colour, and neither has anything that is not High or Low
    statusInRange: word.ink, statusInRangeContainer: word.fill, statusInRangeOnContainer: word.onFill,
    statusUnverified: word.ink, statusUnverifiedContainer: word.fill, statusUnverifiedOnContainer: word.onFill,
    statusSourceDeleted: word.ink, statusSourceDeletedContainer: word.fill, statusSourceDeletedOnContainer: word.onFill,
    statusNoRange: word.ink, statusNoRangeContainer: word.fill, statusNoRangeOnContainer: word.onFill,
    chartSeries1: m.ink, ...SERIES[mode], chartBandFill: m.rangeFill,
    scrim: s.scrim,
  };
}

export type ColorRole = keyof ReturnType<typeof scheme>;
export type ColorScheme = Record<ColorRole, string>;
const both = (theme: Palette): { light: ColorScheme; dark: ColorScheme } => ({ light: scheme('light', theme), dark: scheme('dark', theme) });
export const palettes: Record<Palette, { light: ColorScheme; dark: ColorScheme }> = { green: both('green'), wine: both('wine'), blue: both('blue'), graphite: both('graphite') };
/** The default theme. */
export const defaultPalette: Palette = 'green';
export const color: { light: ColorScheme; dark: ColorScheme } = palettes[defaultPalette];
export const colorLight = color.light;
export const colorDark = color.dark;

/** `family`: FHR Display or Instrument Sans (components.md section 7). Without it the device's own font is used, as everywhere in Calm. */
export interface TypeStyle { size: number; lineHeight: number; weight: 400 | 500 | 700; family?: 'text' | 'display' }

/** The type of the look (components.md section 2), by its own names. At most four sizes on a screen, five with the card. */
const QUIET = { size: 13, lineHeight: 16, weight: 400, family: 'text' } as const;
const TEXT = { size: 15, lineHeight: 20, weight: 400, family: 'text' } as const;
const STRONG = { ...TEXT, weight: 500 } as const;
const TITLE = { size: 24, lineHeight: 28, weight: 400, family: 'display' } as const;
export const typeLook = {
  /** Units, dates, labels, the disclaimer. */
  quiet: QUIET,
  quietStrong: { ...QUIET, weight: 500 },
  /** Everything read. */
  text: TEXT,
  /** Headings, the chosen one, words on a filled button. */
  strong: STRONG,
  value: TITLE,
  title: TITLE,
  /** The large title of a screen on the phone: on Home, the person's name. */
  titlePhone: { size: 36, lineHeight: 44, weight: 400, family: 'display' },
  hero: { size: 56, lineHeight: 56, weight: 400, family: 'display' },
  /** Always the text font: figures of a number to dial must not look old-fashioned. */
  phoneNumber: { size: 24, lineHeight: 28, weight: 400, family: 'text' },
  blood: { size: 112, lineHeight: 112, weight: 400, family: 'display' },
  bloodAb: { size: 88, lineHeight: 88, weight: 400, family: 'display' },
  bloodPhone: { size: 92, lineHeight: 92, weight: 400, family: 'display' },
  bloodPhoneAb: { size: 72, lineHeight: 72, weight: 400, family: 'display' },
  /** "B positive" under the letters. */
  bloodWords: { size: 20, lineHeight: 28, weight: 500, family: 'text' },
  bloodWordsPhone: { size: 17, lineHeight: 24, weight: 500, family: 'text' },
  /** The letters in the small rosette of a long card. */
  bloodTiny: { size: 30, lineHeight: 36, weight: 400, family: 'display' },
  bloodSmall: { size: 36, lineHeight: 40, weight: 400, family: 'display' },
  /** The large title on a phone narrower than 390. */
  titlePhoneNarrow: { size: 28, lineHeight: 36, weight: 400, family: 'display' },
  signIn: { size: 76, lineHeight: 80, weight: 400, family: 'display' },
  signInPhone: { size: 36, lineHeight: 44, weight: 400, family: 'display' },
} as const satisfies Record<string, TypeStyle>;

/** The same scale under the names every screen uses (Standard). */
export const type = {
  body: TEXT, bodySmall: QUIET, caption: QUIET, label: STRONG, title: STRONG, titleLarge: TITLE, headline: TITLE, value: TITLE, hero: typeLook.hero,
} as const satisfies Record<string, TypeStyle>;

/** The fonts. Latin letters only: other scripts, and signs the fonts lack, come from the device. */
export const fontFamily = {
  web: { display: "'FHR Display', Georgia, serif", text: "'Instrument Sans', system-ui, sans-serif" },
  /** One family per file: Android picks a file by its name, not by a weight. */
  android: { display: 'FHRDisplay-Regular', text: 'FHRText-Regular', textMedium: 'FHRText-Medium' },
} as const;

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

/** Between groups at least twice the space inside. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64, 9: 96 } as const;

/** Corners: 4 boxes and marks, 10 controls, 20 surfaces and the card. */
export const radius = { mark: 4, control: 10, surface: 20, xs: 4, sm: 10, md: 20, lg: 10, xl: 20, full: 999 } as const;
/** The corners a person in Calm keeps: the look changes Calm's colours and card, not its shapes. */
export const radiusInCalm = { mark: 4, control: 16, surface: 16, xs: 4, sm: 8, md: 16, lg: 16, xl: 24, full: 999 } as const satisfies Record<keyof typeof radius, number>;

/** The four colours of Google's own sign on "Continue with Google"; they belong to Google and do not change with a theme. */
export const googleSign = { red: '#EA4335', blue: '#4285F4', yellow: '#FBBC05', green: '#34A853' } as const;
/** Google's dark button, the same in every theme and mode: fill, a line of 1 inside it, and the words 14 on 20 (https://developers.google.com/identity/branding-guidelines, read by the team lead on 2 January 2027). The font is ours. */
export const googleButton = { fill: '#131314', line: '#8E918F', words: '#E3E3E3', size: 14, lineHeight: 20 } as const;

/** What a piece of a scanned page lies on, in light and in dark: paper is white. */
export const paper = '#FFFFFF';

export const stroke = { hairline: 1, icon: 1.5, iconSmall: 1.875, chart: 1.5 } as const;
/** Lucide (ISC). */
export const icon = { normal: 20, small: 16 } as const;

/** Heights on a laptop; on Android and at phone width every control is at least `size.target`. */
export const control = { button: 40, buttonQuiet: 40, field: 40, rowResult: 44, rowSmall: 28, rowList: 48, choice: 20 } as const;

/** The range bar's drawing (components.md section 4); its rule is in @fhr/core (STORY-130). */
export const bar = {
  big: { height: 18, band: 4, track: 1, markWidth: 10, markHeight: 9, width: 196, minWidth: 140 },
  small: { height: 16, band: 3, track: 1, markWidth: 3, markHeight: 13, width: 80 },
} as const;

/** The emergency card (components.md section 6). */
export const cardSize = {
  wide: { width: 800, height: 504, inside: 36 },
  tall: { width: 364, height: 577, inside: 24 },
  corner: { width: 88, height: 56, radius: 10 },
  sign: { width: 32, height: 20 },
  choice: { width: 72, height: 45 },
  /** The darker side below the card. */
  side: 3, sideCorner: 2,
} as const;

export const motion = { press: { ms: 120, curve: 'cubic-bezier(.2,0,0,1)' }, move: { ms: 200, curve: 'cubic-bezier(.2,0,0,1)' } } as const;
export const layout = { sidebarWide: 208, sidebarSmall: 84, pageRight: 48, pageLeft: 24, pageTop: 32, panel: 440, phoneSide: 24 } as const;

export const size = {
  /** Minimum touch target. */
  target: 48,
  targetCalm: 64,
  /** A row in a list on the Calm Family pages (design contract STORY-110 3c). */
  rowCalm: 80,
  /** Main button and input height in Standard mode on Android and at phone width, which includes every screen shown before a look is chosen. */
  targetMain: 48,
  /** A list row in Standard. */
  row: 48,
  /** A tab of the bottom bar: an icon over a word. */
  tab: 56,
  /** Minimum supported screen width. */
  minWidth: 360,
} as const;

/** Heights for a person in Calm where Calm has none of its own (see `typeInCalm`). */
export const sizeInCalm = { targetMain: 56, row: 72 } as const;

/** Vertical room that goes with the text size: above a screen's first line, and between its sections. */
export const gap = { top: 20, section: 32 } as const;
/** The app's pages start closer to the status bar: every page at the same height, so nothing jumps between the tabs. */
export const gapPhone = { ...gap, top: 8 } as const;
/** The same for a person in Calm: unchanged by STORY-129. */
export const gapInCalm = { top: 32, section: 24 } as const;

/** The focus mark is ink. Calm keeps its thicker one. */
export const focus = { width: 2, offset: 2 } as const;
export const focusInCalm = { width: 3, offset: 2 } as const;

/** Web body maximum line length, in rem (tokens.md 5.2). */
export const maxLineLengthRem = 38;
