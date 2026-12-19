// Pseudo-locale en-XA: accented letters, about 35% longer. Generated at runtime from English.
const MAP: Record<string, string> = {
  a: 'à', b: 'ƀ', c: 'ç', d: 'ð', e: 'é', f: 'ƒ', g: 'ĝ', h: 'ĥ', i: 'î', j: 'ĵ', k: 'ķ', l: 'ļ', m: 'ɱ',
  n: 'ñ', o: 'ö', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ţ', u: 'û', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
  A: 'À', B: 'Ɓ', C: 'Ç', D: 'Ð', E: 'É', F: 'Ƒ', G: 'Ĝ', H: 'Ĥ', I: 'Î', J: 'Ĵ', K: 'Ķ', L: 'Ļ', M: 'Ṁ',
  N: 'Ñ', O: 'Ö', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Û', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
};

export function pseudoLocalize(s: string): string {
  let out = '';
  let letters = 0;
  for (const part of s.split(/(\{\{[^{}]*\}\})/)) {
    if (part.startsWith('{{')) { out += part; continue; }
    for (const ch of part) {
      const m = MAP[ch];
      if (m) letters += 1;
      out += m ?? ch;
    }
  }
  // Pad with accented letters so the whole string is about 35% longer, placeholders and spaces
  // included (qa-lead review: counting letters only left '{{count}} pages' at 1.13x). Nothing to pad
  // when there are no letters.
  if (letters === 0) return out;
  const pad = Math.ceil(s.length * 0.35);
  return out + 'ö'.repeat(pad);
}
