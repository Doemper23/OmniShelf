import { beforeEach, describe, expect, it } from 'vitest';
import { ENRICH_VERSION } from '@/lib/enrichVersion';
import { needsReview } from '@/lib/review';
import { useShelf } from '@/store/shelf';
import { ShelfItem } from '@/types';

const book = (over: Partial<ShelfItem> = {}): ShelfItem => ({
  id: 'b1', sourceKey: 'moly:x', category: 'book', title: 'Az ördög ügyvédje', creator: 'Morris West', status: 'completed', addedAt: 1, updatedAt: 1,
  titles: { hu: 'Az ördög ügyvédje' }, enrichedAt: 1, enrichVer: ENRICH_VERSION, ...over,
});

describe('review queue', () => {
  it('lists only items tried with the current lookup that found nothing', () => {
    expect(needsReview(book())).toBe(true);
    expect(needsReview(book({ coverUrl: 'c.jpg' }))).toBe(false);
    expect(needsReview(book({ titles: { hu: 'Az ördög ügyvédje', en: "The Devil's Advocate" } }))).toBe(false);
    expect(needsReview(book({ reviewDone: true }))).toBe(false);
    // Not yet tried with the current logic: the automatic lookup gets its chance first.
    expect(needsReview(book({ enrichVer: ENRICH_VERSION - 1 }))).toBe(false);
  });
});

describe('cover and match actions', () => {
  beforeEach(() => useShelf.setState({ items: { b1: book() }, collections: {}, pendingDeletes: [] }));

  it('a chosen cover is marked manual and "automatic" resets it for a new lookup', () => {
    useShelf.getState().setCover('b1', 'https://img/c.jpg');
    expect(useShelf.getState().items.b1).toMatchObject({ coverUrl: 'https://img/c.jpg', coverManual: true });
    useShelf.getState().setCover('b1', undefined);
    const i = useShelf.getState().items.b1;
    expect(i.coverUrl).toBeUndefined();
    expect(i.coverManual).toBeUndefined();
    expect(i.enrichVer).toBeUndefined();
  });

  it('confirming a match takes over the work but keeps status, and never replaces a manual cover', () => {
    const match = { key: 'openlibrary:/works/OL1W', provider: 'openlibrary', externalId: '/works/OL1W', category: 'book' as const, title: "The Devil's Advocate", creator: 'Morris West', year: 1959, coverUrl: 'https://auto/c.jpg', titles: { en: "The Devil's Advocate" } };
    useShelf.getState().applyMatch('b1', match);
    let i = useShelf.getState().items.b1;
    expect(i).toMatchObject({ status: 'completed', sourceKey: 'openlibrary:/works/OL1W', coverUrl: 'https://auto/c.jpg', year: 1959, reviewDone: true });
    expect(i.titles).toMatchObject({ hu: 'Az ördög ügyvédje', en: "The Devil's Advocate" });
    useShelf.setState({ items: { b1: book({ coverUrl: 'mine.jpg', coverManual: true }) } });
    useShelf.getState().applyMatch('b1', match);
    i = useShelf.getState().items.b1;
    expect(i.coverUrl).toBe('mine.jpg');
  });
});
