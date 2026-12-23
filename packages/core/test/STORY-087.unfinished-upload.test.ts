// STORY-087: a report whose upload never finished (status `uploading`, removed by the nightly job) is not a report. Neither it nor a value read from it is in the archive.
import { describe, expect, it } from 'vitest';
import { runExport } from '../src/export/index.ts';
import { A, buildWorld, ID, jsonAt, makePorts, P, paths } from './helpers/export-world.ts';

describe('STORY-087 an upload that never finished', () => {
  it('STORY-087 is not listed, not fetched, not counted as missing, and its values are left out', async () => {
    const w = buildWorld();
    const first = w.docs[0]!;
    w.docs.push({ ...first, id: ID('d0', 40), status: 'uploading' }, { ...first, id: ID('d0', 41), profile_id: P.managed, status: 'uploading' });
    w.values.push({ ...w.values[0]!, id: ID('f0', 40), document_id: ID('d0', 40) });
    const made = makePorts(w, A.member);
    await runExport('mine', made.ports as never);
    const listed = jsonAt(made.trace, 'documents.json').map((d: { id: string }) => d.id);
    expect(listed).toContain(first.id);
    expect(listed).not.toContain(ID('d0', 40));
    expect(paths(made.trace).join()).not.toContain(ID('d0', 40));
    expect(jsonAt(made.trace, 'missing.json')).toEqual([]);
    expect(jsonAt(made.trace, 'lab_values.json').map((v: { id: string }) => v.id)).not.toContain(ID('f0', 40));
    // the report uploaded by this person for someone else is not counted either
    expect(jsonAt(made.trace, 'documents-for-others.json')).toHaveLength(1);
  });
});
