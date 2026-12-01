import { describe, expect, it } from 'vitest';
import { findDuplicate } from '@/lib/dedupe';
import { ENRICH_VERSION } from '@/lib/enrichVersion';
import { bestMatch, candidateTitles, hasVariants, needsEnrichment } from '@/lib/enrich';
import { DEFAULT_TITLE_MODES, displayTitle, guessLanguage, secondaryTitle, TitlePrefs } from '@/lib/languages';
import { pickBookMatch, sameAuthor } from '@/lib/search/providers/books';
import { reducers } from '@/store/shelf';
import { ShelfItem } from '@/types';

const prefs = (ui: string, modes: Partial<TitlePrefs['modes']> = {}): TitlePrefs => ({ ui, modes: { ...DEFAULT_TITLE_MODES, book: 'app', ...modes } });

const eden: ShelfItem = {
  id: '1', sourceKey: 'openlibrary:/works/OL1W', category: 'book', title: 'East of Eden',
  titles: { en: 'East of Eden', hu: 'Édentől keletre', de: 'Jenseits von Eden' }, year: 1952, status: 'queue', addedAt: 1, updatedAt: 1,
};

describe('title variants', () => {
  it('displays the language set for the category, with fallback', () => {
    expect(displayTitle(eden, prefs('hu'))).toBe('Édentől keletre');
    expect(displayTitle(eden, prefs('ja'))).toBe('East of Eden');
    expect(displayTitle(eden, prefs('hu', { book: 'en' }))).toBe('East of Eden');
    expect(secondaryTitle(eden, prefs('hu'))).toBe('East of Eden');
    expect(secondaryTitle(eden, prefs('en'))).toBeUndefined();
  });

  it('lets each category choose: films by original title, books in the app language', () => {
    const film: ShelfItem = { ...eden, id: '2', category: 'movie', title: 'The Lives of Others', originalTitle: 'Das Leben der Anderen', titles: { hu: 'A mások élete' } };
    const p = prefs('hu', { movie: 'original', book: 'app' });
    expect(displayTitle(film, p)).toBe('Das Leben der Anderen');
    expect(displayTitle(eden, p)).toBe('Édentől keletre');
    expect(displayTitle(film, prefs('hu', { movie: 'app' }))).toBe('A mások élete');
    // Unknown original: falls back to the catalogue title.
    expect(displayTitle({ ...film, originalTitle: undefined }, p)).toBe('The Lives of Others');
    expect(secondaryTitle(film, p)).toBe('The Lives of Others');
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
    expect(needsEnrichment({ ...eden, coverUrl: undefined, enrichedAt: Date.now(), enrichVer: ENRICH_VERSION })).toBe(false);
    // An item that found nothing under older logic is tried again once the logic improves.
    expect(needsEnrichment({ ...eden, coverUrl: undefined, enrichedAt: Date.now() })).toBe(true);
    expect(needsEnrichment({ ...eden, coverUrl: 'x' })).toBe(false);
  });
});

describe('search-language titles and re-adding', () => {
  it('a title picked by hand for one item beats the category setting', () => {
    const foundation: ShelfItem = { ...eden, title: 'Foundation', titles: { en: 'Foundation', hu: 'Alapítvány' }, titleLang: 'en' };
    expect(displayTitle(foundation, prefs('hu'))).toBe('Foundation');
    expect(displayTitle({ ...foundation, titleLang: undefined }, prefs('hu'))).toBe('Alapítvány');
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

describe('language guessing', () => {
  it('recognises Hungarian titles and stays silent when unsure', () => {
    expect(guessLanguage('A Gyűrűk Ura')).toBe('hu');
    expect(guessLanguage('Egy ember aki nem volt')).toBe('hu');
    expect(guessLanguage('The Lord of the Rings')).toBe('en');
    expect(guessLanguage('Dune')).toBeUndefined();
    expect(guessLanguage('A')).toBeUndefined();
  });
});

describe('covers for translated titles', () => {
  const doc = (title: string, creator: string, coverUrl = 'c.jpg') => ({ key: title, provider: 'openlibrary', externalId: title, category: 'book' as const, title, creator, coverUrl });

  it('matches authors in any name order', () => {
    expect(sameAuthor('Kertész Imre', 'Imre Kertész')).toBe(true);
    expect(sameAuthor('Stephen King', 'King, Stephen')).toBe(true);
    expect(sameAuthor('Stephen King', 'Neil Gaiman')).toBe(false);
  });

  it('accepts a book by author plus any known title, and rejects a stranger', () => {
    const docs = [doc('Fatelessness', 'Imre Kertész'), doc('Fate', 'Someone Else')];
    expect(pickBookMatch(docs, ['Fatelessness', 'Sorstalanság'], 'Kertész Imre')?.title).toBe('Fatelessness');
    // Hungarian title only and no English variant known: still no false positive.
    expect(pickBookMatch([doc('Zebra Crossing', 'Imre Kertész')], ['Sorstalanság'], 'Kertész Imre')).toBeUndefined();
    expect(pickBookMatch(docs, ['Sorstalanság'])).toBeUndefined();
    expect(pickBookMatch([{ ...doc('Fatelessness', 'Imre Kertész'), coverUrl: undefined }], ['Fatelessness'], 'Kertész Imre')).toBeUndefined();
  });

  it('queries the catalogues with English / original titles before local ones', () => {
    const item = { title: 'Sorstalanság', titles: { hu: 'Sorstalanság', en: 'Fatelessness' }, originalTitle: undefined };
    expect(candidateTitles(item)).toEqual(['Fatelessness', 'Sorstalanság']);
    expect(hasVariants(item)).toBe(true);
    expect(hasVariants({ title: 'Sorstalanság', titles: { hu: 'Sorstalanság' } })).toBe(false);
  });
});
