import { describe, expect, it } from '@jest/globals';

import { IDS_PER_REQUEST, PAGE_SIZE, readAll, readAllByIds } from '@/services/read-all';

/** A table behind an API that never returns more than PAGE_SIZE rows. */
function table(count: number) {
  const rows = Array.from({ length: count }, (_, i) => i);
  const asked: [number, number][] = [];
  return {
    asked,
    page: async (from: number, to: number) => {
      asked.push([from, to]);
      return { data: rows.slice(from, Math.min(to + 1, from + PAGE_SIZE)), error: null };
    },
  };
}

describe('readAll', () => {
  it('needs one request for a short list', async () => {
    const t = table(3);
    expect(await readAll(t.page)).toEqual([0, 1, 2]);
    expect(t.asked).toEqual([[0, 999]]);
  });

  it('reads past the row limit', async () => {
    for (const count of [PAGE_SIZE, PAGE_SIZE + 1, 2 * PAGE_SIZE + 500]) {
      const rows = await readAll<number>(table(count).page);
      expect(rows).toHaveLength(count);
      expect(new Set(rows).size).toBe(count);
    }
  });

  it('fails as a whole when a later page fails', async () => {
    const t = table(1500);
    const page = async (from: number, to: number) =>
      from === 0 ? t.page(from, to) : { data: null, error: { message: 'boom' } };
    await expect(readAll(page)).rejects.toThrow('boom');
  });
});

describe('readAllByIds', () => {
  it('splits the ids and keeps every row', async () => {
    const ids = Array.from({ length: 2 * IDS_PER_REQUEST + 1 }, (_, i) => `id${i}`);
    const sizes: number[] = [];
    const rows = await readAllByIds<string>(ids, async (chunk) => {
      sizes.push(chunk.length);
      return { data: chunk, error: null };
    });
    expect(sizes).toEqual([IDS_PER_REQUEST, IDS_PER_REQUEST, 1]);
    expect(rows).toEqual(ids);
  });

  it('asks nothing for no ids', async () => {
    expect(await readAllByIds([], async () => ({ data: ['x'], error: null }))).toEqual([]);
  });
});
