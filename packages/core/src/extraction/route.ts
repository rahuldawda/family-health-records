// S5-A2 (STORY-013): where a value goes after extraction. Only a confident value from a digital PDF, with a marker, a recognised unit and a plausible number, is auto-accepted; everything else
// waits as `pending` (OD-006). The thresholds come from thresholds.json only and ship unset (OD-006 and O1: proposed after the first golden run); this file holds no threshold number.
import raw from './thresholds.json' with { type: 'json' };
import { entryOf } from './units.ts';

export type Source = 'digital' | 'embedded-ocr' | 'ocr';
export type Origin = 'parser' | 'gemini_nano';
export interface Thresholds {
  version: string;
  autoAccept: { digital: number | null; 'embedded-ocr': number | null; ocr: number | null };
  /** The one switch for auto-accept on the device (OD-027: on). Anything but `true` or absent in the file is off: every value waits to be checked. */
  autoAcceptOn?: boolean;
  autoAcceptMaxErrorRate?: number | null;
}
export interface RoutingInput { origin: Origin; source: Source; confidence: number; marker_code: string | null; unit_recognised: boolean; plausible?: boolean;
  /** a reason from auto-accept-gate.ts: the dictionary says this value needs a person, whatever its score */ hold: string | null;
  /** STORY-124: certain-row.ts proved the row, so a test without a unit need not wait */ certain?: boolean }
export interface Routing { verification_status: 'auto_accepted' | 'pending'; origin: Origin; chart_eligible: boolean }

const NONE: Thresholds = { version: 'unset', autoAccept: { digital: null, 'embedded-ocr': null, ocr: null }, autoAcceptMaxErrorRate: null };
const level = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null);

/** A threshold file as written; one that is missing or not the right shape reads as all null, and a bad number reads as null (nothing is auto-accepted on a value nobody can read). */
export function parseThresholds(file: unknown): Thresholds {
  if (typeof file !== 'object' || file === null || Array.isArray(file)) return NONE;
  const f = file as Record<string, unknown>;
  if (typeof f.version !== 'string') return NONE;
  const a = typeof f.autoAccept === 'object' && f.autoAccept !== null && !Array.isArray(f.autoAccept) ? (f.autoAccept as Record<string, unknown>) : {};
  // fails closed (security S1): a file that does not say `autoAcceptOn: true` in so many words has auto-accept off
  const off = f.autoAcceptOn !== true;
  return { ...(off ? { autoAcceptOn: false } : {}), version: f.version, autoAccept: { digital: level(a.digital), 'embedded-ocr': level(a['embedded-ocr']), ocr: level(a.ocr) }, autoAcceptMaxErrorRate: level(f.autoAcceptMaxErrorRate) };
}
export const shippedThresholds: Thresholds = parseThresholds(raw);

export function routeValue(input: RoutingInput, thresholds: Thresholds = shippedThresholds): Routing {
  // a ratio or pH has no unit that could show the row was read right: a person checks it (docs/clinical/unitless-markers.md)
  if (entryOf(input.marker_code ?? '')?.unitless && !(input.certain === true && input.source === 'digital')) return { verification_status: 'pending', origin: input.origin, chart_eligible: false };
  const t = thresholds.autoAccept.digital;
  const accepted = thresholds.autoAcceptOn !== false && input.origin === 'parser' && input.source === 'digital' && input.marker_code !== null && input.unit_recognised === true && input.plausible !== false && input.hold === null
    && typeof input.confidence === 'number' && Number.isFinite(input.confidence) && t !== null && input.confidence >= t;
  return accepted ? { verification_status: 'auto_accepted', origin: input.origin, chart_eligible: true } : { verification_status: 'pending', origin: input.origin, chart_eligible: false };
}
