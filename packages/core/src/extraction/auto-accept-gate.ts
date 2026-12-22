// Clinical rule (O1 round 2, accepted by the team lead 22 Dec 2026): a value is NEVER auto-accepted, whatever its confidence, when the dictionary itself says it needs a person. Read from the
// dictionary's own flags, no marker list written here:
//   a. the entry has `tier: lookalike`, or is the target of a top-level context rule with `review` set, or has an `ambiguous_label` rule (HDL/LDL, T3/T4, D2/D3, VLDL labels);
//   b. the unit is missing or not in the entry's `accepted_units` (the `unit_recognised` input of route.ts, kept as a hard gate);
//   c. the printed value has an inequality sign (< or >, also <= and >=);
//   d. the entry lists `unverified` facts about itself. The entries list a missing printed-precision source for the display ("display_decimals: ...") in the same array; that one concerns how a
//      number is drawn, not what it says, and would hold back every entry (the dictionary notes: "every other entry lists the gap in unverified"), so it alone does not count.
// A held value is pending with a review reason; its confidence is unchanged.
import { markerDictionary, getMarker } from '../markers/index.ts';

export type HoldReason = 'lookalike' | 'review_context' | 'ambiguous_label' | 'unit' | 'inequality' | 'unverified_facts';

interface Rule { type?: string; id?: string }
interface Ctx { target?: string; review?: boolean }
const reviewTargets = new Set(((markerDictionary.context_rules as Ctx[] | undefined) ?? []).filter((r) => r.review === true && typeof r.target === 'string').map((r) => r.target!));

/** Facts an entry says no source backs, leaving out the display-precision gap that every entry carries. */
export const unverifiedFacts = (code: string): string[] => {
  const u = getMarker(code)?.unverified;
  return Array.isArray(u) ? u.filter((x): x is string => typeof x === 'string' && !x.startsWith('display_decimals')) : [];
};

export interface GateInput { marker_code: string | null; unit_recognised: boolean; value_text: string }

/** Why a value may never be auto-accepted, or null. An unknown marker is held too (no entry, no evidence). */
export function holdReason(i: GateInput): HoldReason | null {
  const e = i.marker_code === null ? undefined : getMarker(i.marker_code);
  if (!e) return 'lookalike';
  if (e.tier === 'lookalike') return 'lookalike';
  if (reviewTargets.has(e.code)) return 'review_context';
  if (Array.isArray(e.context_rules) && (e.context_rules as Rule[]).some((r) => r.type === 'ambiguous_label')) return 'ambiguous_label';
  if (i.unit_recognised !== true) return 'unit';
  if (/^\s*[<>\u2264\u2265]/.test(i.value_text)) return 'inequality';
  if (unverifiedFacts(e.code).length > 0) return 'unverified_facts';
  return null;
}
