// STORY-007 AC1: the browser's optimise step asks about blank pages on the file AS PICKED, and removes only the page that proof and the engine's own view agree on. The engine workers are faked.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const engine = vi.hoisted(() => ({ analyseFile: vi.fn(), optimiseFile: vi.fn(), processFile: vi.fn(), readBlank: vi.fn(), readImages: vi.fn(), readTexts: vi.fn() }));
vi.mock('../src/engines/pipeline.ts', () => engine);
import { browserPorts } from '../src/upload/ports.ts';

const line = (text: string) => ({ text, x: 50, y: 300, w: 200, h: 10 });
const layout = (page: number, items: ReturnType<typeof line>[]) => ({ page, width: 595, height: 842, items, graphicsAreaFraction: 0 });
const cleaned = Uint8Array.of(1); const picked = Uint8Array.of(2);
const optimise = () => browserPorts({ api: {} as never, token: async () => 't' }).engines.optimise(cleaned, picked);

beforeEach(() => {
  engine.analyseFile.mockResolvedValue([layout(1, [line('Haemoglobin 13.5 g/dL')]), layout(2, [])]);
  engine.readBlank.mockResolvedValue([false, true]);
  engine.readImages.mockResolvedValue({ pages: [{ images: [], invisibleText: false }, { images: [], invisibleText: false }], metadata: { producer: null, creator: null } });
  engine.optimiseFile.mockReset().mockResolvedValue({ ok: true, bytes: Uint8Array.of(3), pageCount: 1, removedPageCount: 1 });
});

describe('STORY-007 AC1 the browser removes only a proven blank page', () => {
  it('STORY-007 AC1 AC7 the picked file is asked, and the blank page goes and is counted', async () => {
    expect(await optimise()).toMatchObject({ ok: true, removedPages: 1 });
    expect(engine.readBlank).toHaveBeenCalledWith(picked);
    expect(engine.optimiseFile).toHaveBeenCalledWith(cleaned, expect.objectContaining({ remove: [2], kinds: ['blank'] }));
  });
  it.each([
    ['the proof says no', () => engine.readBlank.mockResolvedValue([false, false])], ['the proof could not be made', () => engine.readBlank.mockResolvedValue(null)],
    ['the proof has another page count', () => engine.readBlank.mockResolvedValue([false, true, true])], ['the pictures cannot be told', () => engine.readImages.mockResolvedValue(null)],
    ['the engine sees text there', () => engine.analyseFile.mockResolvedValue([layout(1, [line('Haemoglobin 13.5 g/dL')]), layout(2, [line('Reactive')])])],
  ])('STORY-007 AC1 nothing is removed when %s', async (_n, arrange) => {
    arrange();
    expect((await optimise()).ok).toBe(false);
    expect(engine.optimiseFile).not.toHaveBeenCalled();
  });
});
