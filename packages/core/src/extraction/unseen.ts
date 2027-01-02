// STORY-125: characters in a test's name that show nothing: control and direction characters, line separators, soft hyphens, fillers, variation marks. The same list as `app.without_unseen` in the database,
// which refuses a typed name that holds one. The joiners U+200C and U+200D stay: Indian scripts need them. Pure.
// eslint-disable-next-line no-control-regex, no-misleading-character-class -- single characters, on purpose
const UNSEEN = /[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB\u{1D173}-\u{1D17A}\u{E0000}-\u{E0FFF}]/gu;
const BREAKS = /[\t\n\v\f\r\u2028\u2029]+/g;
/** The name as a person sees it. A line break is a space. */
export const withoutUnseen = (s: string): string => s.replace(BREAKS, ' ').replace(UNSEEN, '');
