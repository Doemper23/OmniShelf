import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '@/lib/io/csv';
import { buildCsv, buildJsonBackup } from '@/lib/io/exporters';
import { ImportError, parseImportFile } from '@/lib/io/importers';
import { reducers } from '@/store/shelf';
import { ShelfItem } from '@/types';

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
    expect(dune).toMatchObject({ status: 'done', rating: 5, year: 2021, category: 'movie' });
    expect(out.items.find((i) => i.title === 'East of Eden')).toMatchObject({ status: 'want', year: 1955 });
  });

  it('reads a single watchlist CSV', () => {
    const out = parseImportFile('watchlist.csv', bytes(LB_WATCHLIST));
    expect(out.items.every((i) => i.status === 'want')).toBe(true);
  });
});

const GOODREADS =
  'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review\n' +
  '4406,East of Eden,John Steinbeck,"Steinbeck, John",,"=""0142004235""","=""9780142004234""",5,4.4,Penguin,Paperback,601,2002,1952,2023/05/01,2023/01/10,,,read,\n' +
  '34,"The Fellowship of the Ring (The Lord of the Rings, #1)",J.R.R. Tolkien,"Tolkien, J.R.R.",,"=""""","=""""",0,4.4,HMH,Paperback,398,2003,1954,,2024/03/02,,,to-read,\n' +
  '99,Some Book,Someone,"Someone",,,,0,4,X,Y,1,2020,2020,,2024/03/02,,,currently-reading,\n';

describe('Goodreads import', () => {
  it('maps shelves, ratings, ISBN covers and strips series suffixes', () => {
    const out = parseImportFile('goodreads_library_export.csv', bytes(GOODREADS));
    expect(out.source).toBe('goodreads');
    expect(out.items).toHaveLength(2);
    const eden = out.items[0];
    expect(eden).toMatchObject({ title: 'East of Eden', status: 'done', rating: 5, year: 1952, creator: 'John Steinbeck' });
    expect(eden.coverUrl).toContain('/isbn/9780142004234-');
    const lotr = out.items[1];
    expect(lotr).toMatchObject({ title: 'The Fellowship of the Ring', status: 'want', rating: undefined, coverUrl: undefined });
    expect(out.warnings[0]).toMatch(/1 book/);
  });
});

describe('OmniShelf backup', () => {
  const item: ShelfItem = {
    id: 'a1', sourceKey: 'openlibrary:/works/OL1W', category: 'book', title: 'East of Eden',
    titles: { en: 'East of Eden', hu: 'Édentől keletre' }, year: 1952, status: 'done', addedAt: 1, finishedAt: 2, rating: 4, note: 'loved it, "really"',
  };

  it('JSON round-trips items and top lists', () => {
    const json = buildJsonBackup({ items: { a1: item }, topLists: { book: ['a1'] } });
    const out = parseImportFile('omnishelf-2026-11-29.json', bytes(json));
    expect(out.items[0]).toEqual(item);
    expect(out.topLists).toEqual({ book: ['a1'] });
  });

  it('CSV round-trips the important fields, including title variants', () => {
    const out = parseImportFile('omnishelf.csv', bytes(buildCsv([item])));
    expect(out.items[0]).toMatchObject({ title: 'East of Eden', titles: { en: 'East of Eden', hu: 'Édentől keletre' }, status: 'done', rating: 4, note: 'loved it, "really"' });
  });

  it('rejects unknown files with a readable error', () => {
    expect(() => parseImportFile('x.csv', bytes('foo,bar\n1,2\n'))).toThrow(ImportError);
  });
});

describe('importing into an existing shelf', () => {
  it('merges duplicates across languages and upgrades status, keeping user data', () => {
    const existing: ShelfItem = {
      id: 'e1', sourceKey: 'wikidata:Q1', category: 'book', title: 'East of Eden',
      titles: { en: 'East of Eden', hu: 'Édentől keletre' }, year: 1952, status: 'want', addedAt: 100, note: 'from mum',
    };
    const { items, topLists, summary } = reducers.importItems(
      { items: { e1: existing }, topLists: {} },
      [
        // Same work, Hungarian title (e.g. from a Hungarian-language CSV)
        { sourceKey: 'csv:x', category: 'book', title: 'Édentől keletre', year: 1952, status: 'done', addedAt: 50, finishedAt: 60, rating: 5, id: 'b1' },
        { sourceKey: 'csv:y', category: 'movie', title: 'Dune', year: 2021, status: 'want', addedAt: 70, id: 'b2' },
      ],
      { book: ['b1'], movie: ['b2'] },
    );
    expect(summary).toEqual({ added: 1, updated: 1, unchanged: 0 });
    expect(items.e1).toMatchObject({ status: 'done', finishedAt: 60, rating: 5, note: 'from mum', addedAt: 50 });
    expect(topLists.book).toEqual(['e1']);
    expect(topLists.movie).toHaveLength(1);
  });

  it('re-importing the same file changes nothing', () => {
    const first = reducers.importItems({ items: {}, topLists: {} }, parseImportFile('watchlist.csv', bytes(LB_WATCHLIST)).items);
    const again = reducers.importItems(first, parseImportFile('watchlist.csv', bytes(LB_WATCHLIST)).items);
    expect(again.summary).toEqual({ added: 0, updated: 0, unchanged: 2 });
  });
});
