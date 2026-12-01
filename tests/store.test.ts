import { afterEach, describe, expect, it } from 'vitest';
import { airingLabel, setLocale, t } from '@/i18n';
import { computeStats } from '@/lib/stats';
import { furtherStatus, migrateShelf, reducers, TOP_LIST_SIZE, withStatus } from '@/store/shelf';
import { SearchResult, ShelfItem, statusesFor } from '@/types';

const result = (n: number, extra: Partial<SearchResult> = {}): SearchResult => ({
  key: `p:${n}`, provider: 'p', externalId: String(n), category: 'book', title: `Book ${n}`, ...extra,
});

describe('adding and statuses', () => {
  it('does not add the same source twice', () => {
    const a = reducers.add({ items: {} }, result(1), 'queue');
    const b = reducers.add({ items: a.items }, result(1), 'completed');
    expect(Object.keys(b.items)).toHaveLength(1);
    expect(b.item.id).toBe(a.item.id);
    expect(a.item.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('starting an item sets startedAt and a progress counter from known details', () => {
    const { item } = reducers.add({ items: {} }, result(2, { details: { pages: 300 } }), 'in_progress', 1000);
    expect(item).toMatchObject({ status: 'in_progress', startedAt: 1000, progress: { current: 0, total: 300, unit: 'page' } });
    const done = withStatus(item, 'completed', 2000);
    expect(done).toMatchObject({ finishedAt: 2000, progress: { current: 300 } });
    expect(withStatus(done, 'queue', 3000).finishedAt).toBeUndefined();
  });

  it('films have no progress unit; games use percent', () => {
    expect(reducers.add({ items: {} }, result(3, { category: 'movie' }), 'in_progress').item.progress).toBeUndefined();
    expect(reducers.add({ items: {} }, result(4, { category: 'game' }), 'in_progress').item.progress).toMatchObject({ unit: 'percent', total: 100 });
  });

  it('status only moves forward when merging', () => {
    expect(furtherStatus('completed', 'queue')).toBe('completed');
    expect(furtherStatus('queue', 'dropped')).toBe('dropped');
    expect(furtherStatus('dropped', 'in_progress')).toBe('in_progress');
  });
});

describe('top 10 and list ordering', () => {
  it('caps the per-category top 10 and rejects duplicates', () => {
    let items: Record<string, ShelfItem> = {};
    let cols = {};
    for (let i = 0; i < TOP_LIST_SIZE + 2; i++) {
      const res = reducers.add({ items }, result(i), 'completed');
      items = res.items;
      cols = reducers.addToTop(cols, res.item) ?? cols;
    }
    const top = (cols as Record<string, { itemIds: string[] }>)['top10-book'];
    expect(top.itemIds).toHaveLength(TOP_LIST_SIZE);
    expect(reducers.addToTop(cols, items[top.itemIds[0]])).toBeNull();
  });

  it('moves within bounds', () => {
    expect(reducers.move(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(reducers.move(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
  });
});

describe('migration from v2', () => {
  it('maps want/done to queue/completed and topLists to Top 10 collections', () => {
    const out = migrateShelf(
      {
        items: {
          a: { id: 'a', sourceKey: 's', category: 'movie', title: 'A', status: 'want', addedAt: 5 },
          b: { id: 'b', sourceKey: 't', category: 'movie', title: 'B', status: 'done', addedAt: 6, finishedAt: 9 },
        },
        topLists: { movie: ['b', 'missing'] },
      },
      2,
    );
    expect(out.items.a).toMatchObject({ status: 'queue', updatedAt: 5 });
    expect(out.items.b).toMatchObject({ status: 'completed', updatedAt: 9 });
    expect(out.collections['top10-movie']).toMatchObject({ kind: 'top10', category: 'movie', itemIds: ['b'] });
  });
});

describe('sync merge (applyRemote)', () => {
  const base = (id: string, updatedAt: number, title = id): ShelfItem => ({ id, sourceKey: id, category: 'book', title, status: 'queue', addedAt: 0, updatedAt });

  it('is last-writer-wins, applies tombstones and prunes list members', () => {
    const state = {
      items: { a: base('a', 10, 'local A'), b: base('b', 10) },
      collections: { l: { id: 'l', kind: 'list' as const, name: 'L', itemIds: ['a', 'b'], createdAt: 0, updatedAt: 0 } },
    };
    const out = reducers.applyRemote(state, [base('a', 5, 'stale remote A'), base('c', 7)], [], ['b'], []);
    expect(out.items.a.title).toBe('local A');
    expect(out.items.c).toBeDefined();
    expect(out.items.b).toBeUndefined();
    expect(out.collections.l.itemIds).toEqual(['a']);
    expect(reducers.applyRemote(state, [base('a', 20, 'newer remote A')], [], [], []).items.a.title).toBe('newer remote A');
  });
});

describe('stats', () => {
  it('counts statuses, buckets completions by month and averages ratings', () => {
    const now = new Date(2026, 10, 29);
    const b = { sourceKey: 's', title: 't', addedAt: 0, updatedAt: 0 } as const;
    const items: ShelfItem[] = [
      { ...b, id: '1', category: 'movie', status: 'completed', finishedAt: new Date(2026, 10, 3).getTime(), rating: 4, tags: ['noir'] },
      { ...b, id: '2', category: 'game', status: 'completed', finishedAt: new Date(2026, 9, 3).getTime(), rating: 5, tags: ['noir', 'coop'] },
      { ...b, id: '3', category: 'album', status: 'queue', addedAt: 5 },
      { ...b, id: '4', category: 'anime', status: 'dropped', rating: 2 },
    ];
    const s = computeStats(items, now);
    expect(s.byStatus).toEqual({ queue: 1, in_progress: 0, completed: 2, dropped: 1 });
    expect(s.averageRating).toBeCloseTo(11 / 3);
    expect(s.monthly.at(-1)).toMatchObject({ month: 10, count: 1 });
    expect(s.monthly.at(-2)).toMatchObject({ month: 9, count: 1 });
    expect(s.byCategory.find((c) => c.category === 'game')?.completed).toBe(1);
    expect(s.oldestQueued?.id).toBe('3');
    expect(s.topTags[0]).toEqual({ tag: 'noir', count: 2 });
  });
});

describe('i18n', () => {
  afterEach(() => setLocale('hu'));

  it('is Hungarian by default and English on request', () => {
    expect(t('common.items', { count: 3 })).toBe('3 tétel');
    expect(t('verb.completed.game')).toBe('Kijátszva');
    expect(t('home.added', { title: 'Dune', status: 'Várólista' })).toBe('„Dune” hozzáadva: Várólista');
    setLocale('en');
    expect(t('common.items', { count: 1 })).toBe('1 item');
    expect(t('common.items', { count: 3 })).toBe('3 items');
    expect(t('home.added', { title: 'Dune', status: 'Queue' })).toBe('“Dune” added to Queue');
    expect(t('verb.completed.game')).toBe('Played');
  });
});

describe('migration to per-category titles', () => {
  it('drops titleLang pins that came from the search language and marks the items changed', () => {
    const out = migrateShelf({ items: { a: { ...result(1), id: 'a', sourceKey: 'x', category: 'book', status: 'queue', addedAt: 1, updatedAt: 1, titleLang: 'hu' } as never } }, 3);
    expect(out.items.a.titleLang).toBeUndefined();
    expect(out.items.a.updatedAt).toBeGreaterThan(1);
    const kept = migrateShelf({ items: { a: { ...result(1), id: 'a', status: 'queue', addedAt: 1, updatedAt: 1, titleLang: 'hu' } as never } }, 4);
    expect(kept.items.a.titleLang).toBe('hu');
  });
});

describe('airing status', () => {
  it('is shown in Hungarian, unknown values pass through', () => {
    expect(airingLabel('Running')).toBe('Fut');
    expect(airingLabel('To Be Determined')).toBe('Még nem eldöntött');
    expect(airingLabel('Something new')).toBe('Something new');
    expect(airingLabel(undefined)).toBeUndefined();
  });
});

describe('statuses per category', () => {
  it('films and albums are only queued or done; the rest keep all four', () => {
    expect(statusesFor('movie')).toEqual(['queue', 'completed']);
    expect(statusesFor('album')).toEqual(['queue', 'completed']);
    expect(statusesFor('book')).toHaveLength(4);
    expect(statusesFor('tv')).toContain('in_progress');
  });
});
