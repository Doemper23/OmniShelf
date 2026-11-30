import { describe, expect, it } from 'vitest';
import { formatOf, packShelf, physicalSize, sortForShelf, spineStyle } from '@/lib/physical';
import { reducers } from '@/store/shelf';
import { ShelfItem } from '@/types';

const item = (id: string, o: Partial<ShelfItem> = {}): ShelfItem => ({
  id, sourceKey: id, category: 'book', title: id, status: 'queue', addedAt: 0, updatedAt: 0, owned: true, ...o,
});

describe('physical sizes', () => {
  it('derive book thickness from page count and format', () => {
    const thin = physicalSize(item('a', { format: 'paperback', details: { pages: 150 } }));
    const thick = physicalSize(item('b', { format: 'hardcover', details: { pages: 900 } }));
    expect(thick.thicknessMm).toBeGreaterThan(thin.thicknessMm * 3);
    expect(thick.heightMm).toBeGreaterThan(thin.heightMm);
  });

  it('uses real case sizes for discs and records', () => {
    expect(physicalSize(item('v', { category: 'album', format: 'vinyl' }))).toMatchObject({ heightMm: 315, frontAspect: 1 });
    expect(physicalSize(item('m', { category: 'movie' })).heightMm).toBe(170); // default Blu-ray
    // TV box sets get thicker with more seasons.
    expect(physicalSize(item('t', { category: 'tv', details: { seasons: 3 } })).thicknessMm).toBeGreaterThan(physicalSize(item('t1', { category: 'tv' })).thicknessMm);
  });

  it('ignores a format that does not belong to the category', () => {
    expect(formatOf(item('x', { category: 'album', format: 'hardcover' }))).toBe('vinyl');
  });

  it('is deterministic', () => {
    expect(spineStyle(item('same'))).toEqual(spineStyle(item('same')));
    expect(physicalSize(item('same'))).toEqual(physicalSize(item('same')));
  });
});

describe('packing and sorting', () => {
  it('fills rows in order without exceeding the width', () => {
    const items = Array.from({ length: 30 }, (_, i) => item(`b${i}`, { details: { pages: 400 } }));
    const rows = packShelf(items, 300, 0.6);
    expect(rows.length).toBeGreaterThan(1);
    for (const r of rows) expect(r.reduce((n, s) => n + s.width, 0) + r.length - 1).toBeLessThanOrEqual(300);
    expect(rows.flat().map((s) => s.item.id)).toEqual(items.map((i) => i.id));
  });

  it('sorts by creator, title and colour', () => {
    const list = [item('1', { title: 'B', creator: 'Zed' }), item('2', { title: 'A', creator: 'Amy' })];
    expect(sortForShelf(list, 'creator', (i) => i.title).map((i) => i.id)).toEqual(['2', '1']);
    expect(sortForShelf(list, 'title', (i) => i.title).map((i) => i.id)).toEqual(['2', '1']);
    const hues = sortForShelf(Array.from({ length: 8 }, (_, i) => item(`c${i}`)), 'color', (i) => i.title).map((i) => spineStyle(i).hue);
    expect([...hues].sort((a, b) => a - b)).toEqual(hues);
  });
});

describe('ownership merge', () => {
  it('owning is kept when merging imports', () => {
    const existing = item('e', { owned: undefined, title: 'Dune' });
    const out = reducers.importItems({ items: { e: existing }, collections: {} }, [
      { sourceKey: 'x', category: 'book', title: 'Dune', status: 'queue', addedAt: 1, owned: true, format: 'paperback' },
    ]);
    expect(out.items.e).toMatchObject({ owned: true, format: 'paperback' });
  });
});
