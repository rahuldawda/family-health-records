// STORY-112 AC7: a result removed on request (docs/ops/REMOVAL.md) is in no download. The erase functions leave an empty `rejected` row: that row is left out. A row a
// person rejected as "Not a test result" keeps what was read and stays in. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { runExport } from '../src/export/index.ts';
import { A, buildWorld, ID, jsonAt, makePorts } from './helpers/export-world.ts';

describe('STORY-112 AC7 the download after a removal on request', () => {
  it.each([['mine', A.member], ['family', A.owner]] as const)('STORY-112 AC7 (%s) holds no emptied row, and still the rejected row that was read', async (scope, account) => {
    const w = buildWorld();
    const first = w.values.find((v) => v.id === ID('f0', 1))!;
    const emptied = { ...first, id: ID('f0', 90), verification_status: 'rejected', raw_text: '', marker_code: null, value_original: null };
    const notAResult = { ...first, id: ID('f0', 91), verification_status: 'rejected', raw_text: 'Synthetic page footer' };
    w.values.push(emptied, notAResult);
    const made = makePorts(w, account);
    await runExport(scope, made.ports as never);
    const ids = (jsonAt(made.trace, 'lab_values.json') as { id: string }[]).map((v) => v.id);
    expect(ids).not.toContain(emptied.id);
    expect(ids).toContain(notAResult.id);
    expect(ids).toContain(first.id);
  });
});
