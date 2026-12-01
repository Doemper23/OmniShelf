import { describe, expect, it } from 'vitest';
import { searchEverything, SearchDeps } from '@/lib/search';
import { rankAndDedupe } from '@/lib/search/rank';
import { SearchResult } from '@/types';

const r = (p: Partial<SearchResult> & Pick<SearchResult, 'title' | 'category' | 'provider'>): SearchResult => ({
  key: `${p.provider}:${p.title}:${p.category}:${p.year}`,
  externalId: p.title,
  ...p,
});

// Fake catalogue: only English titles exist in the "category providers".
const catalogue: SearchResult[] = [
  r({ provider: 'openlibrary', category: 'book', title: 'East of Eden', year: 1952, creator: 'John Steinbeck', coverUrl: 'x' }),
  r({ provider: 'tvmaze', category: 'tv', title: 'East of Eden', year: 2025 }),
  r({ provider: 'itunes', category: 'movie', title: 'East of Eden', year: 1955 }),
  r({ provider: 'anilist', category: 'anime', title: 'Eden of the East', year: 2009 }),
];
const providerSearch = async (q: string) =>
  catalogue.filter((c) => c.title.toLowerCase().includes(q.toLowerCase().slice(0, 6)));

function deps(overrides: Partial<SearchDeps> = {}): SearchDeps {
  return {
    resolve: async (q) =>
      q.toLowerCase().startsWith('édentől')
        ? {
            englishTitles: ['East of Eden'],
            results: [r({ provider: 'wikidata', category: 'book', title: 'East of Eden', altTitle: 'Édentől keletre', year: 1952 })],
          }
        : { englishTitles: [], results: [] },
    suggest: async (q) => (q === 'est of edn' ? 'east of eden' : undefined),
    providers: [providerSearch],
    singleShotProviders: [],
    ...overrides,
  };
}

describe('searchEverything', () => {
  it('translates a Hungarian title and returns every category of the same work', async () => {
    const out = await searchEverything('Édentől keletre', { lang: 'hu', deps: deps() });
    expect(out.interpretedAs).toBe('East of Eden');
    const cats = out.results.filter((x) => x.title === 'East of Eden').map((x) => x.category).sort();
    expect(cats).toEqual(['book', 'movie', 'tv']);
    // Wikidata duplicate of the book is merged into the Open Library record, keeping the Hungarian alt title.
    const book = out.results.find((x) => x.category === 'book')!;
    expect(book.provider).toBe('openlibrary');
    expect(book.altTitle).toBe('Édentől keletre');
  });

  it('corrects typos via the spelling suggestion', async () => {
    const out = await searchEverything('est of edn', { deps: deps() });
    expect(out.interpretedAs).toBe('east of eden');
    expect(out.results.some((x) => x.category === 'book' && x.title === 'East of Eden')).toBe(true);
  });

  it('survives failing providers and reports them', async () => {
    const out = await searchEverything('East of Eden', {
      deps: deps({ providers: [providerSearch, async () => Promise.reject(new Error('offline'))] }),
    });
    expect(out.failures).toBe(1);
    expect(out.results.length).toBeGreaterThan(0);
  });

  it('ignores queries shorter than 2 characters', async () => {
    expect((await searchEverything(' a ', { deps: deps() })).results).toEqual([]);
  });
});

describe('rankAndDedupe', () => {
  it('drops irrelevant results and does not merge different years', () => {
    const out = rankAndDedupe(
      [
        r({ provider: 'itunes', category: 'movie', title: 'Dune', year: 1984 }),
        r({ provider: 'itunes', category: 'movie', title: 'Dune', year: 2021 }),
        r({ provider: 'itunes', category: 'movie', title: 'Totally Unrelated Thing', year: 2000 }),
      ],
      ['dune'],
    );
    expect(out.map((x) => x.year)).toEqual(expect.arrayContaining([1984, 2021]));
    expect(out).toHaveLength(2);
  });
});

describe('wikidata resolver', () => {
  it('picks the label matching the typed query as alt title, whatever the device language', async () => {
    const { resolveWithWikidata } = await import('@/lib/search/providers/wikidata');
    const responses = [
      { query: { search: [{ title: 'Q1' }] } },
      {
        entities: {
          Q1: {
            id: 'Q1',
            labels: { en: { value: 'East of Eden' }, hu: { value: 'Édentől keletre' }, de: { value: 'Jenseits von Eden' } },
            claims: { P31: [{ mainsnak: { datavalue: { value: { id: 'Q8261' } } } }] },
          },
        },
      },
    ];
    globalThis.fetch = (async () => ({ ok: true, json: async () => responses.shift() })) as any;
    const out = await resolveWithWikidata('Edentol keletre', 'en');
    expect(out.englishTitles).toEqual(['East of Eden']);
    expect(out.results[0]).toMatchObject({ category: 'book', title: 'East of Eden', altTitle: 'Édentől keletre' });
  });
});

describe('wikidata works filter', () => {
  it('restricts full-text search to creative-work classes', async () => {
    const { WORKS_FILTER } = await import('@/lib/search/providers/wikidata');
    expect(WORKS_FILTER.startsWith('haswbstatement:')).toBe(true);
    for (const cls of ['Q8261', 'Q11424', 'Q5398426', 'Q7889', 'Q482994', 'Q1107']) expect(WORKS_FILTER).toContain(`P31=${cls}`);
  });

  it('keeps the search language through dedupe merges', () => {
    const out = rankAndDedupe(
      [
        r({ provider: 'openlibrary', category: 'book', title: 'Foundation', year: 1951, coverUrl: 'c' }),
        r({ provider: 'wikidata', category: 'book', title: 'Foundation', year: 1951, titles: { en: 'Foundation', hu: 'Alapítvány' }, titleLang: 'hu' }),
      ],
      ['Alapítvány', 'Foundation'],
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ provider: 'openlibrary', coverUrl: 'c', titleLang: 'hu', titles: { hu: 'Alapítvány' } });
  });
});
