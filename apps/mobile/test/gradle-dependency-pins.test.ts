// The Gradle dependency pins (docs/CI.md, "Gradle dependency pins"): the three versions the Gradle audit flagged in the shipped classpath are forced, once, for every project and configuration.
import { describe, expect, it } from 'vitest';
import { PINS, PINS_MARKER, addPins, pinsBlock } from '../plugins/with-gradle-dependency-pins.ts';

describe('Gradle dependency pins', () => {
  it('forces gson 2.8.9, okio 3.4.0 and commons-io 2.22.0 (not below 2.14.0), every one above the version the audit flagged', () => {
    expect(PINS.map((p) => `${p.module}:${p.version}`)).toEqual(['com.google.code.gson:gson:2.8.9', 'com.squareup.okio:okio:3.4.0', 'commons-io:commons-io:2.22.0']);
    const cmp = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
    for (const p of PINS) { expect(cmp(p.version, p.was)).toBeGreaterThan(0); expect(cmp(p.version, p.fixedIn)).toBeGreaterThanOrEqual(0); }
  });
  it('applies to every project and every configuration, and adding it twice changes nothing', () => {
    const block = pinsBlock();
    expect(block).toContain('rootProject.allprojects'); expect(block).toContain('configurations.configureEach'); expect(block).toContain("force 'com.squareup.okio:okio:3.4.0'");
    const once = addPins('android {\n}\n'); expect(once).toContain(PINS_MARKER); expect(addPins(once)).toBe(once);
  });
});
