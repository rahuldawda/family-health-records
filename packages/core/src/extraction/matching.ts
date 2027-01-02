// S5-A1 (STORY-016, STORY-018): a printed test name becomes one marker code, or none. A name the dictionary prints is accepted; anything else is never accepted, only suggested
// (dictionary conventions.matching_order: "fuzzy match only as a suggestion, never auto-accepted"). Pure; the dictionary file is the only source of names, units and rules.
import { METHOD_ONLY } from './method-words.ts';
import specimenWords from './specimen-words.json' with { type: 'json' };
import { dictEntries, dictRules, entryOf, foldUnit, type AcceptedUnit, type DictEntry, type DictRule } from './units.ts';

export interface MatchContext { section?: string | null; specimen?: string | null; unit?: string | null; reportNames?: readonly string[] | null; /** Title, headings and sample-type line above the row. They only ever hold a row (`specimen-words.json`); they never choose a test. */ headings?: readonly string[] }
export interface MatchResult { marker_code: string | null; review: boolean; suggestion: string | null; reason: string; /** STORY-124: the names a label was put together of, as `nameKey` writes them. */ names?: string[] }

/** Spelling key: lower case, NFKC, micro sign to u, every run of non-alphanumerics one space. */
export const nameKey = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[\u00b5\u03bc]/g, 'u').replace(/[^a-z0-9]+/g, ' ').trim();
const hasWords = (hay: string, needle: string): boolean => needle !== '' && ` ${hay} `.includes(` ${needle} `);

const MAX_KEY = 120; // longer than any printed label: no match, no suggestion, no cost
const NEAR_MIN_LENGTH = 10; // a suggestion is made only for labels of this many characters or more, at edit distance 1
const unmatched = (reason: string, suggestion: string | null = null): MatchResult => ({ marker_code: null, review: true, suggestion, reason });

// ---- dictionary views, built once ----
const vocabulary = new Map<string, Set<string>>();
for (const e of dictEntries) for (const n of [e.name, ...e.synonyms, ...e.abbreviations, ...e.misspellings]) {
  const k = nameKey(n);
  if (k) (vocabulary.get(k) ?? vocabulary.set(k, new Set()).get(k)!).add(e.code);
}
const rulesByName = new Map<string, DictRule[]>();
for (const r of dictRules) for (const n of r.names) { const k = nameKey(n); if (k) (rulesByName.get(k) ?? rulesByName.set(k, []).get(k)!).push(r); }
/** Who may own a name: the markers that print it, and the targets of the context rules that decide it. */
const ownersOf = (k: string): Set<string> => new Set([...(vocabulary.get(k) ?? []), ...(rulesByName.get(k) ?? []).map((r) => r.target)]);
const vocabularyList = [...vocabulary.keys()];
const specimenPhrases = [...new Set(dictEntries.flatMap((e) => e.specimen.flatMap((s) => [nameKey(s), ...s.split('/').map(nameKey)])).filter((s) => s !== ''))];
const phrasesIn = (k: string): string[] => specimenPhrases.filter((p) => hasWords(k, p));
const specimensOf = (code: string): string[] => (entryOf(code)?.specimen ?? []).flatMap((s) => [nameKey(s), ...s.split('/').map(nameKey)]);

const vetoRegexes = new Map<string, RegExp[]>();
const patternsOf = (e: DictEntry): RegExp[] => {
  let r = vetoRegexes.get(e.code);
  if (!r) {
    r = [];
    for (const p of e.negative_patterns) { try { r.push(new RegExp(p.replace(/^\(\?i\)/, ''), 'i')); } catch { /* an unreadable pattern vetoes nothing */ } }
    vetoRegexes.set(e.code, r);
  }
  return r;
};
/** A label with a word the marker forbids, or one that matches its negative pattern, is never that marker. */
function vetoed(code: string, raw: string, k: string): boolean {
  const e = entryOf(code);
  if (!e) return true;
  const label = raw.normalize('NFKC');
  if (patternsOf(e).some((p) => p.test(label))) return true;
  return e.context_rules.some((r) => r.type === 'forbid_any_token' && (r.tokens ?? []).some((t) => hasWords(k, nameKey(t))));
}

/** Edit distance at most 1 (insert, delete, substitute, or swap two neighbours). */
export function withinOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const diff: number[] = [];
    for (let i = 0; i < a.length && diff.length < 3; i++) if (a[i] !== b[i]) diff.push(i);
    if (diff.length <= 1) return diff.length === 1;
    return diff.length === 2 && diff[1] === diff[0]! + 1 && a[diff[0]!] === b[diff[1]!] && a[diff[1]!] === b[diff[0]!];
  }
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < short.length && long[i] === short[i]) i++;
  return long.slice(i + 1) === short.slice(i);
}

function suggest(raw: string, k: string): MatchResult {
  if (k.length < NEAR_MIN_LENGTH) return unmatched('unknown_name');
  const near = new Set<string>();
  for (const name of vocabularyList) if (withinOne(k, name)) ownersOf(name).forEach((c) => near.add(c));
  if (near.size !== 1) return unmatched(near.size === 0 ? 'unknown_name' : 'near_several_markers');
  const code = [...near][0]!;
  return vetoed(code, raw, k) ? unmatched('unknown_name') : unmatched('near_miss', code);
}

// ---- context rules (STORY-018) ----
const specificity = (phrase: string): number => phrase.split(' ').length * 1000 + phrase.length;
function fired(rules: DictRule[], field: 'section_any' | 'specimen_any', text: string): { rule: DictRule; score: number }[] {
  const out: { rule: DictRule; score: number }[] = [];
  for (const rule of rules) {
    let best = -1;
    for (const p of rule[field] ?? []) { const pk = nameKey(p); if (hasWords(text, pk)) best = Math.max(best, specificity(pk)); }
    if (best >= 0) out.push({ rule, score: best });
  }
  return out;
}
/** The most specific rule; two rules of the same weight with different targets are a conflict (null). */
function topRule(hits: { rule: DictRule; score: number }[]): DictRule | null | undefined {
  if (hits.length === 0) return undefined;
  const top = Math.max(...hits.map((h) => h.score));
  const best = hits.filter((h) => h.score === top);
  return new Set(best.map((h) => h.rule.target)).size > 1 ? null : best[0]!.rule;
}
const overlap = (a: string[], b: string[]): boolean => a.some((x) => b.includes(x));

function byContext(rules: DictRule[], sectionKey: string, specimenKey: string): MatchResult {
  const sec = topRule(fired(rules, 'section_any', sectionKey));
  const spe = topRule(fired(rules, 'specimen_any', specimenKey));
  if (sec === null || spe === null) return unmatched('context_conflict');
  if (!sec && !spe) return unmatched('no_context');
  let chosen: DictRule;
  if (sec && spe && sec.target !== spe.target) {
    if (!overlap(specimensOf(sec.target), specimensOf(spe.target))) return unmatched('context_conflict');
    chosen = sec; // the section is the more specific cue when both could be the same sample
  } else chosen = (sec ?? spe)!;
  const seen = phrasesIn(specimenKey);
  if (seen.length > 0 && !overlap(seen, specimensOf(chosen.target))) return unmatched('context_conflict');
  return { marker_code: chosen.target, review: chosen.review === true, suggestion: null, reason: `context:${chosen.id}` };
}

/** The specimens a section stands for: those of the targets of every rule whose section phrase it contains. */
function sectionSpecimens(sectionKey: string): string[] {
  return dictRules.filter((r) => (r.section_any ?? []).some((p) => hasWords(sectionKey, nameKey(p)))).flatMap((r) => specimensOf(r.target));
}

// ---- units ----
const unitRow = (e: DictEntry, unit: string): AcceptedUnit | undefined => {
  const f = foldUnit(unit);
  return e.accepted_units.find((u) => foldUnit(u.unit) === f);
};
const sameConversion = (a: AcceptedUnit, b: AcceptedUnit): boolean => a.factor_to_canonical === b.factor_to_canonical && a.formula === b.formula;
/** True when the entry has a unit rule that the printed unit is not one of (an equivalent spelling of a rule unit is one of them). */
function outsideUnitRule(e: DictEntry, unit: string): boolean {
  for (const r of e.context_rules) {
    if (r.type !== 'disambiguate_by_unit' || !r.units) continue;
    const mine = unitRow(e, unit);
    const ok = mine !== undefined && r.units.some((u) => { const row = unitRow(e, u); return row !== undefined && sameConversion(row, mine); });
    if (!ok) return true;
  }
  return false;
}

// ---- words that name another specimen, and known panel headings (clinical data; S5-A12 security H-A and H-B). Both only make a value wait. ----
const ignored = specimenWords.ignore.map(nameKey).sort((a, b) => b.length - a.length);
const specimenWordList = specimenWords.specimens.map((s) => ({ specimen: s.specimen, words: s.words.map(nameKey) }));
const panelHeadingKeys = new Set(specimenWords.panelHeadings.map(nameKey));
/** The specimens a heading names, as `specimen-words.json` says to read it. */
export function otherSpecimens(text: string): string[] {
  let k = ` ${nameKey(text)} `;
  for (const p of ignored) k = k.split(` ${p} `).join(' ');
  return specimenWordList.filter((s) => s.words.some((w) => hasWords(k.trim(), w))).map((s) => s.specimen);
}
/** The whole line is a panel heading the clinical list knows. */
export const isPanelHeading = (text: string): boolean => panelHeadingKeys.has(nameKey(text));
let nameWords: Set<string> | undefined;
/** The words of every name of one test. */
export const namesOfTest = (code: string): string[] => { const e = entryOf(code); return e === undefined ? [] : [e.name, ...e.synonyms, ...e.abbreviations].flatMap((n) => nameKey(n).split(' ')); };
/** Every printed test name the dictionary and the context rules know, as `nameKey` writes it. */
export const testNameKeys = (): string[] => [...vocabularyList, ...rulesByName.keys()];
/** A line that shares a word with any test name may be the other half of one. */
export function mayBePartOfName(text: string): boolean {
  nameWords ??= new Set([...vocabularyList, ...rulesByName.keys()].flatMap((n) => n.split(' ')).filter((w) => w.length >= 2));
  return nameKey(text).split(' ').some((w) => nameWords!.has(w));
}

// ---- D1 (docs/clinical/DICTIONARY_NOTES.md, kept open): a vitamin D3 label is very often the total assay ----
const D1 = { label: 'VITD3_25OH', total: 'VITD_25OH', separate: 'VITD2_25OH' } as const;

// ---- STORY-124: a label made of several names of ONE test ("CREA CREATININE - (CREA)", "Serum Creatinine Level (Jaffe)") ----
// Every word must be accounted for: by names of that one test, by a word of blood, serum or plasma that the test can be measured in, by "level" or "test", by an assay in brackets, or by the
// laboratory's own short code in front. One word left over, or any name of another test, and the label is not known. Nothing here is a list of labels, so it holds for every entry the dictionary gets.
const NEUTRAL = new Set(['level', 'levels', 'test']);
const SAMPLE_WORDS: Readonly<Record<string, RegExp>> = { serum: /serum/, plasma: /plasma/, blood: /blood|serum|plasma/, 'whole blood': /whole blood/ };
/** Words that look like a short code in capitals and change what is measured. */
const NO_CODE = new Set(('fetal foetal free bound active total ratio index spot pre post acid bone heat small large mean rate titre titer anti ab ag igg igm iga pct abs max min urine urin stool fluid csf pus random ' +
  'fasting pp timed basal peak ionic new old prev last qc ctrl rpt dup male female').split(' '));
const MAX_WORDS = 20;
/** Short for a word of a name, where a name is printed half in full ("Total Chol / HDL Ratio"). An abbreviation, never a correction: a name with a wrong letter is only suggested (STORY-016). */
const SHORT_FOR: Readonly<Record<string, string>> = { chol: 'cholesterol' };
/** The label with such words written out; null when it has none. */
function writtenOut(raw: string): string | null {
  const text = raw.normalize('NFKC'), out = text.replace(/\p{L}+/gu, (w) => SHORT_FOR[w.toLowerCase()] ?? w);
  return out === text ? null : out;
}
const squash = (k: string): string => k.replace(/ /g, '');
const listedRight = new Set<string>(); // the names without the misspellings, and every name with its spaces taken out
const squashed = new Map<string, Set<string>>();
for (const e of dictEntries) for (const n of [e.name, ...e.synonyms, ...e.abbreviations]) { const k = nameKey(n); if (k) listedRight.add(k); }
for (const k of [...vocabulary.keys(), ...rulesByName.keys()]) { const q = squash(k); const to = squashed.get(q) ?? squashed.set(q, new Set()).get(q)!; ownersOf(k).forEach((c) => to.add(c)); }
let dictionaryWords: Set<string> | undefined;

interface Span { from: number; to: number; owners: Set<string>; key: string }
/** The code is the test's own name, or is put together of the beginnings of its words, in any order ("GLUF" of "glucose fasting"). */
function explains(code: string, words: readonly string[]): boolean {
  if (code === '') return true;
  return words.some((w, i) => {
    for (let n = Math.min(w.length, code.length); n > 0; n--) if (code.startsWith(w.slice(0, n)) && explains(code.slice(n), words.filter((_, j) => j !== i))) return true;
    return false;
  });
}
function composed(raw: string, k: string, sectionKey: string, specimenKey: string, unit: string, ctx: MatchContext): MatchResult | null {
  // "(CHOD-PAP)": an assay in brackets says nothing of which test it is
  const bare = raw.normalize('NFKC').replace(/\(([^()]*)\)/g, (all, inside: string) => { const w = nameKey(inside).split(' ').filter((x) => x !== 'method'); return w.length > 0 && (w.every((x) => METHOD_ONLY.test(x)) || w.join(' ') === 'non specific') ? ' ' : all; });
  const words = nameKey(bare).split(' ').filter(Boolean);
  if (words.length < 1 || words.length > MAX_WORDS) return null;
  const spans: Span[] = [];
  for (let i = 0; i < words.length; i++) for (let j = i + 1; j <= words.length; j++) { const key = words.slice(i, j).join(' '); const owners = ownersOf(key); if (owners.size > 0) spans.push({ from: i, to: j, owners, key }); }
  if (spans.length === 0) return null;
  const first = /^\s*([A-Z0-9][A-Z0-9_./-]{0,7})(?=\s)/.exec(bare)?.[1] ?? '';
  const lab = /[A-Z]/.test(first) && nameKey(first) === words[0] ? words[0]! : null;

  // how many words the brackets at the end hold
  const end = nameKey(/\(([^()]*)\)\s*$/.exec(bare)?.[1] ?? '').split(' ').filter(Boolean);
  const tail = words.length - (end.length > 0 && end.every((w, i) => words[words.length - end.length + i] === w) ? end.length : 0);

  const fits: { code: string; sure: boolean; names: string[] }[] = [];
  for (const code of new Set(spans.flatMap((s) => [...s.owners]))) {
    if (vetoed(code, raw, k)) continue;
    const samples = (entryOf(code)?.specimen ?? []).map(nameKey);
    // the fewest pieces that account for every word from `start` up to `end`
    const cover = (start: number, end: number): Span[] | null => {
      const best: (Span[] | null)[] = [...words.map(() => null), null];
      best[start] = [];
      for (let i = start; i < end; i++) {
        const so = best[i];
        if (!so) continue;
        const add = (s: Span): void => { const was = best[s.to]; if (s.to <= end && (!was || was.length > so.length + 1)) best[s.to] = [...so, s]; };
        for (const s of spans) if (s.from === i && s.owners.has(code) && listedRight.has(s.key)) add(s); // a misspelling is never a part
        for (const n of [1, 2]) { const w = words.slice(i, i + n).join(' '); if (i + n <= words.length && (NEUTRAL.has(w) || (SAMPLE_WORDS[w] !== undefined && samples.some((x) => SAMPLE_WORDS[w]!.test(x))))) add({ from: i, to: i + n, owners: new Set(), key: '' }); }
      }
      const found = best[end] ?? null;
      return found !== null && found.some((p) => p.owners.size > 0) ? found : null;
    };
    // all of it; else without the short name in brackets at the end, without the laboratory's code in front, or without both
    let pieces: Span[] | null = null; let sure = true; let coded = false;
    for (const [start, end] of [[0, words.length], [0, tail], [1, words.length], [1, tail]] as const) {
      if (pieces !== null || (start === 1 && lab === null) || end <= start) continue;
      const some = cover(start, end);
      if (some === null) continue;
      const named = some.filter((p) => p.owners.size > 0);
      const own = [...new Set(named.flatMap((p) => p.key.split(' ')))];
      if (end < words.length) {
        // the short name repeats a part of the name ("NON-HDL"), or is put together of its beginnings ("CREA"), and is no test's own name
        const short = words.slice(end).join(' ');
        if (squashed.has(squash(short)) || !(named.some((p) => hasWords(p.key, short)) || (!short.includes(' ') && short.length >= 2 && explains(short, own)))) continue;
        some.push({ from: end, to: words.length, owners: new Set([code]), key: '' });
      }
      if (start === 1) {
        // a code that is another test's name is no code of this one, unless the printed name explains it too ("GLU" of "glucose fasting"): then a person confirms
        const theirs = squashed.has(lab!) && !squashed.get(lab!)!.has(code), explained = lab!.length >= 2 && explains(lab!, own);
        if (theirs && !explained) continue;
        sure = !theirs && (squashed.get(lab!)?.has(code) === true || explained);
        if (!sure && !explained) {
          dictionaryWords ??= new Set([...vocabularyList, ...rulesByName.keys(), ...dictEntries.flatMap((e) => e.context_rules.flatMap((r) => (r.tokens ?? []).map(nameKey)))].flatMap((n) => n.split(' ')).filter((w) => w.length >= 3));
          // the layout of such a label: the code, the name, and a short name in brackets
          // "UCRE": a u in front of a blood test's code is urine
          if ((lab!.startsWith('u') && !samples.some((x) => /urine/.test(x))) || lab!.length > 6 || NO_CODE.has(lab!) || dictionaryWords.has(lab!) || otherSpecimens(lab!).length > 0 || tail === words.length) continue;
        }
        coded = true;
      }
      pieces = some;
    }
    if (!pieces) continue;
    const named = pieces.filter((p) => p.owners.size > 0);
    // a name of another test that is not inside a longer name of this one
    const own = [...spans.filter((s) => s.owners.has(code)), ...named];
    if (spans.some((s) => !s.owners.has(code) && !own.some((p) => p.from <= s.from && s.to <= p.to) && !(coded && s.to === 1))) continue;
    fits.push({ code, sure, names: named.map((p) => p.key).filter((x) => x !== '') });
  }
  if (fits.length === 0) return null;
  let chosen = fits;
  // a part that only a section or a sample decides ("ALBU ALBUMIN - (ALB)"): the same rules as for that name alone
  const rules = [...new Set(fits.flatMap((f) => f.names).flatMap((x) => rulesByName.get(x) ?? []))];
  if (rules.length > 0) {
    const said = byContext(rules, sectionKey, specimenKey);
    const fit = fits.find((f) => f.code === said.marker_code);
    return fit ? { ...said, review: said.review || !fit.sure } : unmatched(said.marker_code === null ? said.reason : 'context_conflict');
  }
  if (fits.length > 1) {
    if (unit === '') return unmatched('ambiguous_name');
    chosen = fits.filter((f) => { const e = entryOf(f.code); return e !== undefined && unitRow(e, unit) !== undefined; });
    if (chosen.length !== 1) return unmatched('ambiguous_name');
  }
  const { code, sure, names } = chosen[0]!;
  const found = settled(code, k, sectionKey, specimenKey, unit, ctx);
  if (found.marker_code === null || found.reason !== 'printed_name') return found;
  // a code nobody can explain: the test is filled in, and a person confirms it
  return sure ? { ...found, reason: 'composed_name', names } : { ...found, review: true, reason: 'composed_with_code', names };
}

export function matchMarker(rawName: string, ctx: MatchContext = {}): MatchResult {
  const found = matchName(rawName, ctx);
  if (found.marker_code === null) return found;
  const allowed = entryOf(found.marker_code)?.specimen ?? [];
  const other = (ctx.headings ?? []).some((h) => otherSpecimens(h).some((s) => !allowed.includes(s)));
  return other ? unmatched('context_conflict') : found;
}

function matchName(rawName: string, ctx: MatchContext): MatchResult {
  const raw = typeof rawName === 'string' ? rawName : '';
  const k = nameKey(raw);
  if (k === '') return unmatched('empty');
  if (k.length > MAX_KEY) return unmatched('too_long');
  const sectionKey = nameKey(ctx.section ?? '');
  const specimenKey = nameKey(ctx.specimen ?? '');
  const unit = (ctx.unit ?? '').trim();

  const ruleHits = rulesByName.get(k);
  if (ruleHits) return byContext(ruleHits, sectionKey, specimenKey); // a bare label some rule decides is never matched without a cue

  const printed = vocabulary.get(k);
  if (!printed) {
    const put = composed(raw, k, sectionKey, specimenKey, unit, ctx);
    if (put) return put;
    const again = writtenOut(raw);
    const found = again === null ? null : matchName(again, ctx);
    return found !== null && found.marker_code !== null ? found : suggest(raw, k);
  }
  const codes = [...printed].filter((c) => !vetoed(c, raw, k));
  if (codes.length === 0) return unmatched('forbidden_word');

  if (codes.length > 1) { // two markers print the name: the unit decides, else it goes to review
    if (unit === '') return unmatched('ambiguous_name');
    const byUnit = codes.filter((c) => { const e = entryOf(c); return e !== undefined && unitRow(e, unit) !== undefined; });
    return byUnit.length === 1 ? { marker_code: byUnit[0]!, review: false, suggestion: null, reason: 'unit' } : unmatched('ambiguous_name');
  }

  return settled(codes[0]!, k, sectionKey, specimenKey, unit, ctx);
}

/** One marker prints the name: what the sample, the unit and the other names of the report still say against it. */
function settled(code: string, k: string, sectionKey: string, specimenKey: string, unit: string, ctx: MatchContext): MatchResult {
  const e = entryOf(code)!;
  // a label that says its own specimen disagrees with the section or the specimen it sits under
  const own = phrasesIn(k);
  if (own.length > 0) {
    const cues = [...phrasesIn(specimenKey), ...(sectionKey === '' ? [] : sectionSpecimens(sectionKey))];
    if (cues.length > 0 && !overlap(own, cues)) return unmatched('context_conflict');
  }
  if (unit !== '' && outsideUnitRule(e, unit)) return unmatched('unit_conflict');

  if (code === D1.label) {
    const hasSeparate = (ctx.reportNames ?? []).some((n) => vocabulary.get(nameKey(n))?.has(D1.separate));
    if (!hasSeparate && entryOf(D1.total)) { code = D1.total; return { marker_code: code, review: true, suggestion: null, reason: 'vitamin_d3_read_as_total' }; }
  }
  return { marker_code: code, review: false, suggestion: null, reason: 'printed_name' };
}
