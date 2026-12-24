// STORY-010: a second file of the fx01 report whose PAGE CONTENT differs (one added line), so that it stays another file after the upload removes metadata and optimises.
// fx36 differs from fx01 only in metadata, which the upload strips: the two become the same bytes and the same-file warning (STORY-009) comes first.
// Usage: node reissue.mjs   (writes ../duplicates/fx01-reissued/report.pdf). Deterministic: fixed text, fixed dates, no clock or network. Synthetic data only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(here, '..', 'reports', 'fx01-lipid-single-column-digital', 'report.pdf');
const out = path.join(here, '..', 'duplicates', 'fx01-reissued', 'report.pdf');
const DATE = new Date('2026-01-01T00:00:00Z');

const pdf = await PDFDocument.load(fs.readFileSync(source), { updateMetadata: false });
pdf.setTitle('fx01-reissued'); pdf.setCreationDate(DATE); pdf.setModificationDate(DATE);
const font = await pdf.embedFont(StandardFonts.Helvetica);
pdf.getPages().at(-1).drawText('Reissued copy', { x: 40, y: 14, size: 8, font, color: rgb(0.3, 0.3, 0.3) });
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, await pdf.save({ useObjectStreams: false }));
process.stdout.write(`wrote ${path.relative(process.cwd(), out)}\n`);
