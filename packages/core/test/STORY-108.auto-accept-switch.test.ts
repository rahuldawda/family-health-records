// STORY-108 (S5-A12), security S1: the device's auto-accept switch fails closed. Only `autoAcceptOn: true` turns it on.
import { describe, expect, it } from 'vitest';
import { parseThresholds, routeValue, shippedThresholds } from '../src/extraction/route.ts';

const file = (extra: Record<string, unknown>) => ({ version: 'synthetic', autoAccept: { digital: 0.99, 'embedded-ocr': null, ocr: null }, ...extra });
const sure = { origin: 'parser', source: 'digital', confidence: 1, marker_code: 'CHOL_TOTAL', unit_recognised: true, hold: null } as const;
const status = (extra: Record<string, unknown>) => routeValue(sure, parseThresholds(file(extra))).verification_status;

describe('STORY-108 S1 the auto-accept switch fails closed', () => {
  it.each([['missing', {}], ['false', { autoAcceptOn: false }], ['the word "true"', { autoAcceptOn: 'true' }], ['1', { autoAcceptOn: 1 }], ['null', { autoAcceptOn: null }], ['misspelt', { autoacceptOn: true }]])(
    'STORY-108 S1 %s: off, the value waits', (_name, extra) => { expect(status(extra)).toBe('pending'); });
  it('STORY-108 S1 control: true is on', () => { expect(status({ autoAcceptOn: true })).toBe('auto_accepted'); });
  it('STORY-108 S1 the shipped file is on (OD-036); the server switch is the one that holds values', () => { expect(routeValue(sure, shippedThresholds).verification_status).toBe('auto_accepted'); });
});
