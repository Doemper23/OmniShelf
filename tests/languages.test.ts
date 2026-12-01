import { describe, expect, it } from 'vitest';
import { findDuplicate } from '@/lib/dedupe';
import { bestMatch, needsEnrichment } from '@/lib/enrich';
import { displayTitle, secondaryTitle } from '@/lib/languages';
import { reducers } from '@/store/shelf';
import { ShelfItem } from '@/types';

const eden: ShelfItem = {
  id: '1', sourceKey: 'openlibrary:/works/OL1W', category: 'book', title: 'East of Eden',
  titles: { en: 'East of Eden', hu: 'Édentől keletre', de: 'Jenseits von Eden' }, year: 1952, status: 'queue', addedAt: 1, updatedAt: 1,
};

describe('title variants', () => {
  it('displays the preferred language with fallback', () => {
    expect(displayTitle(eden, 'hu')).toBe('Édentől keletre');
    expect(displayTitle(eden, 'ja')).toBe('East of Eden');
    expect(secondaryTitle(eden, 'hu')).toBe('East of Eden');
    expect(secondaryTitle(eden, 'en')).toBeUndefined();
  });

  it('treats the same work in another language as a duplicate, but not other categories or years', () => {
    expect(findDuplicate([eden], { category: 'book', title: 'Jenseits von Eden' })).toBe(eden);
    expect(findDuplicate([eden], { category: 'book', title: 'edentol keletre', year: 1952 })).toBe(eden);
    expect(findDuplicate([eden], { category: 'movie', title: 'East of Eden', year: 1955 })).toBeUndefined();
    expect(findDuplicate([eden], { category: 'book', title: 'East of Eden', year: 2003 })).toBeUndefined();
  });

  it('adding the Hungarian search result does not create a second item and keeps variants', () => {
    const { items, item } = reducers.add(
      { items: { '1': { ...eden, titles: undefined } } },
      { key: 'wikidata:Q1', provider: 'wikidata', externalId: 'Q1', category: 'book', title: 'East of Eden', titles: { hu: 'Édentől keletre' }, year: 1952 },
      'queue',
    );
    expect(Object.keys(items)).toEqual(['1']);
    expect(item.titles).toEqual({ hu: 'Édentől keletre' });
  });
});

describe('enrichment matching', () => {
  it('requires same category, close title and year', () => {
    const base = { provider: 'p', externalId: 'x', key: 'k' };
    const item = { ...eden, coverUrl: undefined };
    expect(bestMatch(item, [{ ...base, category: 'book', title: 'East of Eden', year: 1952, coverUrl: 'c' }])?.coverUrl).toBe('c');
    expect(bestMatch(item, [{ ...base, category: 'book', title: 'East of Eden', year: 2002 }])).toBeUndefined();
    expect(bestMatch(item, [{ ...base, category: 'movie', title: 'East of Eden', year: 1952 }])).toBeUndefined();
    expect(bestMatch(item, [{ ...base, category: 'book', title: 'Paradise Lost', year: 1952 }])).toBeUndefined();
  });

  it('skips items enriched recently', () => {
    expect(needsEnrichment({ ...eden, coverUrl: undefined })).toBe(true);
    expect(needsEnrichment({ ...eden, coverUrl: undefined, enrichedAt: Date.now() })).toBe(false);
    expect(needsEnrichment({ ...eden, coverUrl: 'x' })).toBe(false);
  });
});

describe('search-language titles and re-adding', () => {
  it('shows an item under the language it was searched in, overriding the global setting', () => {
    const foundation = { title: 'Foundation', titles: { en: 'Foundation', hu: 'Alapítvány', de: 'Foundation' }, titleLang: 'hu' };
    expect(displayTitle(foundation, 'en')).toBe('Alapítvány');
    expect(displayTitle({ ...foundation, titleLang: undefined }, 'en')).toBe('Foundation');
    expect(secondaryTitle(foundation, 'en')).toBe('Foundation');
  });

  it('re-adding the same work fills in a missing cover instead of ignoring it', () => {
    const { items } = reducers.add(
      { items: { '1': { ...eden, coverUrl: undefined, titles: undefined } } },
      { key: 'openlibrary:/works/X', provider: 'openlibrary', externalId: 'X', category: 'book', title: 'East of Eden', year: 1952, coverUrl: 'https://covers/x.jpg', details: { pages: 601 } },
      'queue',
    );
    expect(Object.keys(items)).toEqual(['1']);
    expect(items['1']).toMatchObject({ coverUrl: 'https://covers/x.jpg', details: { pages: 601 } });
  });
});
