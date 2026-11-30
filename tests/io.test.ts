import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '@/lib/io/csv';
import { buildCsv, buildJsonBackup } from '@/lib/io/exporters';
import { ImportError, parseImportFile } from '@/lib/io/importers';
import { reducers } from '@/store/shelf';
import { Collection, ShelfItem } from '@/types';

const bytes = (s: string) => strToU8(s);

describe('csv', () => {
  it('handles quotes, embedded commas/newlines, CRLF and BOM', () => {
    const rows = parseCsv('﻿a,b\r\n"x, y","he said ""hi""\nbye"\r\n');
    expect(rows).toEqual([['a', 'b'], ['x, y', 'he said "hi"\nbye']]);
  });
  it('round-trips through toCsv', () => {
    const csv = toCsv(['t', 'n'], [{ t: 'A "quoted", title', n: 3 }]);
    expect(parseCsv(csv)).toEqual([['t', 'n'], ['A "quoted", title', '3']]);
  });
});

const LB_WATCHLIST = 'Date,Name,Year,Letterboxd URI\n2024-01-02,East of Eden,1955,https://boxd.it/aaa\n2024-01-03,Dune,2021,https://boxd.it/bbb\n';
const LB_WATCHED = 'Date,Name,Year,Letterboxd URI\n2024-02-01,Dune,2021,https://boxd.it/bbb\n';
const LB_RATINGS = 'Date,Name,Year,Letterboxd URI,Rating\n2024-02-01,Dune,2021,https://boxd.it/bbb,4.5\n';

describe('Letterboxd import', () => {
  it('reads a ZIP export and merges watchlist/watched/ratings per film', () => {
    const zip = zipSync({
      'watchlist.csv': bytes(LB_WATCHLIST),
      'watched.csv': bytes(LB_WATCHED),
      'ratings.csv': bytes(LB_RATINGS),
      'lists/my-list.csv': bytes('Letterboxd list export v7\n'),
    });
    const out = parseImportFile('letterboxd-user-2024.zip', zip);
    expect(out.source).toBe('letterboxd');
    expect(out.items).toHaveLength(2);
    const dune = out.items.find((i) => i.title === 'Dune')!;
    expect(dune).toMatchObject({ status: 'completed', rating: 5, year: 2021, category: 'movie' });
    expect(out.items.find((i) => i.title === 'East of Eden')).toMatchObject({ status: 'queue', year: 1955 });
  });

  it('reads a single watchlist CSV', () => {
    const out = parseImportFile('watchlist.csv', bytes(LB_WATCHLIST));
    expect(out.items.every((i) => i.status === 'queue')).toBe(true);
  });
});

const GOODREADS =
  'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Owned Copies\n' +
  '4406,East of Eden,John Steinbeck,"Steinbeck, John",,"=""0142004235""","=""9780142004234""",5,4.4,Penguin,Paperback,601,2002,1952,2023/05/01,2023/01/10,,,read,,1\n' +
  '34,"The Fellowship of the Ring (The Lord of the Rings, #1)",J.R.R. Tolkien,"Tolkien, J.R.R.",,"=""""","=""""",0,4.4,HMH,Paperback,398,2003,1954,,2024/03/02,,,to-read,\n' +
  '99,Some Book,Someone,"Someone",,,,0,4,X,Y,320,2020,2020,,2024/03/02,"favourites, to-read",,currently-reading,\n' +
  '100,Meh Book,Other,"Other",,,,0,3,X,Y,1,2020,2020,,2024/03/02,,,dnf,\n' +
  '101,Weird Shelf Book,Other,"Other",,,,0,3,X,Y,1,2020,2020,,2024/03/02,,,my-custom-shelf,\n';

describe('Goodreads import', () => {
  it('maps shelves, ratings, ISBN covers and strips series suffixes', () => {
    const out = parseImportFile('goodreads_library_export.csv', bytes(GOODREADS));
    expect(out.source).toBe('goodreads');
    expect(out.items).toHaveLength(4);
    const eden = out.items[0];
    expect(eden).toMatchObject({ title: 'East of Eden', status: 'completed', rating: 5, year: 1952, creator: 'John Steinbeck' });
    expect(eden.details).toMatchObject({ pages: 601, isbn: '9780142004234', publisher: 'Penguin' });
    expect(eden).toMatchObject({ owned: true, format: 'paperback' });
    expect(out.items[1].owned).toBeUndefined();
    expect(eden.coverUrl).toContain('/isbn/9780142004234-');
    const lotr = out.items[1];
    expect(lotr).toMatchObject({ title: 'The Fellowship of the Ring', status: 'queue', rating: undefined, coverUrl: undefined });
    expect(out.items[2]).toMatchObject({ status: 'in_progress', tags: ['favourites'] });
    expect(out.items[3]).toMatchObject({ status: 'dropped' });
    expect(out.warnings[0]).toMatch(/1 book/);
  });
});

describe('OmniShelf backup', () => {
  const item: ShelfItem = {
    id: 'a1', sourceKey: 'openlibrary:/works/OL1W', category: 'book', title: 'East of Eden',
    titles: { en: 'East of Eden', hu: 'Édentől keletre' }, year: 1952, status: 'in_progress', addedAt: 1, startedAt: 2, updatedAt: 3,
    progress: { current: 120, total: 601, unit: 'page' }, rating: 4, note: 'loved it, "really"', tags: ['classics', 'usa'],
    owned: true, format: 'hardcover',
  };
  const list: Collection = { id: 'l1', kind: 'list', name: 'California', itemIds: ['a1'], createdAt: 1, updatedAt: 1 };

  it('JSON round-trips items and collections', () => {
    const json = buildJsonBackup({ items: { a1: item }, collections: { l1: list } });
    const out = parseImportFile('omnishelf-2026-11-29.json', bytes(json));
    expect(out.items[0]).toEqual(item);
    expect(out.collections).toEqual([list]);
  });

  it('reads v2 backups (want/done + topLists)', () => {
    const legacy = JSON.stringify({ app: 'omnishelf', version: 2, items: [{ ...item, status: 'done' }], topLists: { book: ['a1'] } });
    const out = parseImportFile('old.json', bytes(legacy));
    expect(out.items[0].status).toBe('completed');
    expect(out.collections).toEqual([{ kind: 'top10', name: 'Top 10', category: 'book', itemIds: ['a1'] }]);
  });

  it('CSV round-trips the important fields, including title variants, progress and tags', () => {
    const out = parseImportFile('omnishelf.csv', bytes(buildCsv([item])));
    expect(out.items[0]).toMatchObject({
      title: 'East of Eden', titles: { en: 'East of Eden', hu: 'Édentől keletre' }, status: 'in_progress', rating: 4,
      note: 'loved it, "really"', progress: { current: 120, total: 601, unit: 'page' }, tags: ['classics', 'usa'],
      owned: true, format: 'hardcover',
    });
  });

  it('rejects unknown files with a readable error', () => {
    expect(() => parseImportFile('x.csv', bytes('foo,bar\n1,2\n'))).toThrow(ImportError);
  });
});

describe('importing into an existing library', () => {
  it('merges duplicates across languages, only moves status forward, keeps user data, remaps lists', () => {
    const existing: ShelfItem = {
      id: 'e1', sourceKey: 'wikidata:Q1', category: 'book', title: 'East of Eden',
      titles: { en: 'East of Eden', hu: 'Édentől keletre' }, year: 1952, status: 'queue', addedAt: 100, updatedAt: 100, note: 'from mum',
    };
    const { items, collections, summary } = reducers.importItems(
      { items: { e1: existing }, collections: {} },
      [
        // Same work, Hungarian title (e.g. from a Hungarian-language CSV)
        { sourceKey: 'csv:x', category: 'book', title: 'Édentől keletre', year: 1952, status: 'completed', addedAt: 50, finishedAt: 60, rating: 5, id: 'b1' },
        { sourceKey: 'csv:y', category: 'movie', title: 'Dune', year: 2021, status: 'queue', addedAt: 70, id: 'b2' },
      ],
      [
        { kind: 'top10', name: 'Top 10', category: 'book', itemIds: ['b1'] },
        { kind: 'list', name: 'Desert', itemIds: ['b2', 'b1'] },
      ],
    );
    expect(summary).toEqual({ added: 1, updated: 1, unchanged: 0 });
    expect(items.e1).toMatchObject({ status: 'completed', finishedAt: 60, rating: 5, note: 'from mum', addedAt: 50 });
    expect(collections['top10-book'].itemIds).toEqual(['e1']);
    const desert = Object.values(collections).find((c) => c.name === 'Desert')!;
    expect(desert.itemIds).toHaveLength(2);
    expect(desert.itemIds[1]).toBe('e1');

    // A later "queue" import never downgrades a completed item.
    const again = reducers.importItems({ items, collections }, [{ sourceKey: 'x', category: 'book', title: 'East of Eden', status: 'queue', addedAt: 1 }]);
    expect(again.items.e1.status).toBe('completed');
  });

  it('re-importing the same file changes nothing', () => {
    const first = reducers.importItems({ items: {}, collections: {} }, parseImportFile('watchlist.csv', bytes(LB_WATCHLIST)).items);
    const again = reducers.importItems(first, parseImportFile('watchlist.csv', bytes(LB_WATCHLIST)).items);
    expect(again.summary).toEqual({ added: 0, updated: 0, unchanged: 2 });
  });
});
