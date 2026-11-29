import { describe, expect, it } from 'vitest';
import { computeStats } from '@/lib/stats';
import { reducers, TOP_LIST_SIZE } from '@/store/shelf';
import { SearchResult, ShelfItem } from '@/types';

const result = (n: number): SearchResult => ({ key: `p:${n}`, provider: 'p', externalId: String(n), category: 'book', title: `Book ${n}` });

describe('reducers', () => {
  it('does not add the same source twice', () => {
    const a = reducers.add({ items: {} }, result(1), 'want');
    const b = reducers.add({ items: a.items }, result(1), 'done');
    expect(Object.keys(b.items)).toHaveLength(1);
    expect(b.item.id).toBe(a.item.id);
  });

  it('caps top lists at 10 and rejects duplicates', () => {
    let items: Record<string, ShelfItem> = {};
    let top = {};
    for (let i = 0; i < TOP_LIST_SIZE + 2; i++) {
      const res = reducers.add({ items }, result(i), 'done');
      items = res.items;
      top = reducers.addToTop(top, res.item) ?? top;
    }
    expect((top as any).book).toHaveLength(TOP_LIST_SIZE);
    const first = items[(top as any).book[0]];
    expect(reducers.addToTop(top, first)).toBeNull();
  });

  it('moves within bounds', () => {
    expect(reducers.move(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(reducers.move(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
  });
});

describe('computeStats', () => {
  it('buckets finished items by month and averages ratings', () => {
    const now = new Date(2026, 10, 29);
    const base = { sourceKey: 's', title: 't', addedAt: 0 } as const;
    const items: ShelfItem[] = [
      { ...base, id: '1', category: 'movie', status: 'done', finishedAt: new Date(2026, 10, 3).getTime(), rating: 4 },
      { ...base, id: '2', category: 'book', status: 'done', finishedAt: new Date(2026, 9, 3).getTime(), rating: 5 },
      { ...base, id: '3', category: 'album', status: 'want', addedAt: 5 },
    ];
    const s = computeStats(items, now);
    expect(s.finished).toBe(2);
    expect(s.onShelf).toBe(1);
    expect(s.averageRating).toBe(4.5);
    expect(s.monthly.at(-1)).toMatchObject({ label: 'Nov', count: 1 });
    expect(s.monthly.at(-2)).toMatchObject({ label: 'Oct', count: 1 });
    expect(s.oldestWaiting?.id).toBe('3');
  });
});
