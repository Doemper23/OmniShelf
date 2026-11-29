import { SearchResult } from '@/types';
import { searchAniList } from './providers/anilist';
import { searchOpenLibrary } from './providers/books';
import { searchGames } from './providers/games';
import { searchMusicBrainz } from './providers/music';
import { searchScreen } from './providers/screen';
import { spellingSuggestion } from './providers/spelling';
import { resolveWithWikidata, WikidataResolution } from './providers/wikidata';
import { rankAndDedupe } from './rank';
import { DEMO, demoDeps } from '../demo';
import { normalizeTitle } from '../text';

export type ProviderFn = (query: string, signal?: AbortSignal) => Promise<SearchResult[]>;

export interface SearchDeps {
  resolve: (query: string, lang: string, signal?: AbortSignal) => Promise<WikidataResolution>;
  suggest: (query: string, signal?: AbortSignal) => Promise<string | undefined>;
  /** Providers called once per query variant. */
  providers: ProviderFn[];
  /** Rate-limited providers, called only with the single best variant. */
  singleShotProviders: ProviderFn[];
}

const liveDeps: SearchDeps = {
  resolve: resolveWithWikidata,
  suggest: spellingSuggestion,
  providers: [searchOpenLibrary, searchScreen, searchAniList, searchGames],
  singleShotProviders: [searchMusicBrainz],
};
/** Demo builds search a small offline catalogue instead (see lib/demo.ts). */
export const defaultDeps: SearchDeps = DEMO ? demoDeps : liveDeps;

export interface SearchOutcome {
  results: SearchResult[];
  /** Set when the query was corrected or translated, e.g. "East of Eden". */
  interpretedAs?: string;
  /** Providers that failed (network errors), for a subtle UI hint. */
  failures: number;
}

export function deviceLanguage(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.split('-')[0] || 'en';
  } catch {
    return 'en';
  }
}

const MAX_VARIANTS = 3;

export async function searchEverything(
  rawQuery: string,
  opts: { lang?: string; signal?: AbortSignal; deps?: SearchDeps } = {},
): Promise<SearchOutcome> {
  const query = rawQuery.trim();
  if (query.length < 2) return { results: [], failures: 0 };
  const deps = opts.deps ?? defaultDeps;
  const lang = opts.lang ?? deviceLanguage();
  let failures = 0;
  const settle = async <T>(p: Promise<T>, fallback: T): Promise<T> => {
    try {
      return await p;
    } catch (e) {
      if (opts.signal?.aborted) throw e;
      failures++;
      return fallback;
    }
  };

  // Phase 1: query as typed + translation/correction, all in parallel.
  const [resolution, suggestion, ...direct] = await Promise.all([
    settle(deps.resolve(query, lang, opts.signal), { englishTitles: [], results: [] }),
    settle(deps.suggest(query, opts.signal), undefined),
    ...deps.providers.map((p) => settle(p(query, opts.signal), [] as SearchResult[])),
  ]);

  // Phase 2: re-query providers with canonical titles we did not search yet.
  const seen = new Set([normalizeTitle(query)]);
  const extra: string[] = [];
  for (const t of [suggestion, ...resolution.englishTitles]) {
    if (!t) continue;
    const n = normalizeTitle(t);
    if (seen.has(n)) continue;
    seen.add(n);
    extra.push(t);
    if (extra.length >= MAX_VARIANTS - 1) break;
  }
  const bestVariant = extra[0] ?? query;

  const followUps = await Promise.all([
    ...extra.flatMap((v) => deps.providers.map((p) => settle(p(v, opts.signal), [] as SearchResult[]))),
    ...deps.singleShotProviders.map((p) => settle(p(bestVariant, opts.signal), [] as SearchResult[])),
  ]);

  const all = [...direct.flat(), ...followUps.flat(), ...resolution.results];
  const results = rankAndDedupe(all, [query, ...extra]);
  return { results, interpretedAs: extra[0], failures };
}
