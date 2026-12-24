// A version as drawn: a hyphen followed by a digit is no line break point, so "privacy-8bec595e" was one word, split inside the hex at large text. A zero-width space lets it
// wrap after the hyphen. For display only, on Android; the web uses `<wbr>`, which adds no character. What is stored, sent and compared stays as it is.
export const wrappableVersion = (version: string): string => version.replace(/-(?=\d)/g, '-\u200b');
