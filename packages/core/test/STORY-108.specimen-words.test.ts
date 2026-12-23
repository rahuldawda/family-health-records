// STORY-108 (security H-A, H-B): the words that name a specimen, and the known panel headings. The matching written here is the rule the data file states; the pipeline wires it.
// Synthetic headings only.
import { describe, expect, it } from 'vitest';
import data from '../src/extraction/specimen-words.json' with { type: 'json' };
import { nameKey } from '../src/extraction/matching.ts';
import { entries } from './helpers/dictionary.ts';

const has = (hay: string, needle: string): boolean => ` ${hay} `.includes(` ${needle} `);
function named(text: string): string[] {
  let k = ` ${nameKey(text)} `;
  for (const p of [...data.ignore].sort((a, b) => b.length - a.length)) k = k.split(` ${nameKey(p)} `).join(' ');
  return data.specimens.filter((s) => s.words.some((w) => has(k.trim(), nameKey(w)))).map((s) => s.specimen);
}
const held = (code: string, heading: string): boolean => {
  const allowed = (entries.find((e) => e.code === code) as unknown as { specimen: string[] }).specimen;
  return named(heading).some((s) => !allowed.includes(s));
};

describe('STORY-108 a heading that names another specimen holds the value', () => {
  it.each([
    ['CREAT', 'URINE BIOCHEMISTRY'], ['NA', 'URINE BIOCHEMISTRY'], ['CREAT', 'Sample Type: Urine'], ['CREAT', 'Urine Albumin Creatinine Ratio'], ['CREAT', '24 HOURS URINE'],
    ['CREAT', '24-Hour Collection'], ['CREAT', '24Hrs Sample'], ['CREAT', 'SPOT SAMPLE'], ['CREAT', 'UACR'], ['CREAT', 'Microalbumin'],
    ['GLU_FASTING', 'PLEURAL FLUID ANALYSIS'], ['PROTEIN_TOTAL', 'Ascitic Fluid'], ['CHOL_TOTAL', 'PERITONEAL FLUID'], ['PROTEIN_TOTAL', 'CSF ANALYSIS'], ['NA', 'C.S.F. EXAMINATION'],
    ['NA', 'Cerebrospinal Fluid'], ['PROTEIN_TOTAL', 'STOOL EXAMINATION'], ['PROTEIN_TOTAL', 'SEMEN ANALYSIS'], ['GLU_RANDOM', 'Synovial Fluid'], ['GLU_RANDOM', 'Specimen: Body Fluid'],
    ['URINE_PH', 'STOOL ROUTINE'], ['URINE_PH', 'Semen Analysis'],
  ])('STORY-108 %s under "%s" is held', (code, heading) => { expect(held(code, heading)).toBe(true); });

  it.each(['Lipid Profile', 'Kidney Function Test', 'RENAL PROFILE', 'Sample Type: Serum', 'Sample Type: EDTA Whole Blood', 'Specimen: Fluoride Plasma', 'Blood Urea Nitrogen', 'Uric Acid', 'Blood Sugar (Post Prandial, 2 hours)',
    '24 Hours Service', 'Open 24 Hours', '24 Hour Home Collection', 'Tissue Transglutaminase IgA', 'G-CSF', 'Fluoride', 'Balance', 'Spot Registration'])('STORY-108 "%s" names no other specimen', (heading) => { expect(named(heading)).toEqual([]); });

  it('STORY-108 a urine marker is not held under a urine heading, "24 hour" and "spot" included', () => {
    for (const h of ['Urine Routine Examination', 'CUE', '24 Hour Urine', 'Spot Urine']) expect(held('URINE_PH', h), h).toBe(false);
  });

  it('STORY-108 every panel heading of the dictionary is a known heading', () => {
    const known = new Set(data.panelHeadings.map(nameKey));
    for (const e of entries) for (const p of (e as unknown as { panels: string[] }).panels) if (!['Blood sugar', 'Diabetes screen', 'Glycosylated hemoglobin'].includes(p)) expect(known.has(nameKey(p)), `${e.code}: ${p}`).toBe(true);
  });

  it('STORY-108 no known heading is a test name or a part of one that two lines could split it into', () => {
    const names = entries.flatMap((e) => { const x = e as unknown as { name: string; synonyms: string[]; abbreviations: string[] }; return [x.name, ...x.synonyms, ...x.abbreviations].map(nameKey); });
    const headings = data.panelHeadings.map(nameKey);
    for (const h of headings) expect(names.includes(h), h).toBe(false);
    for (const part of ['cholesterol', 'hdl', 'ldl', 'non hdl', 'creatinine', 'urine', 'protein', 'bilirubin', 'glucose', 'total', 'direct', 'free', 'vitamin d', 'fasting', 'random']) expect(headings, part).not.toContain(part);
  });
});
