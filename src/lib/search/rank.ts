import { Category, SearchResult } from '@/types';
import { mergeTitles, titleKeys } from '../languages';
import { normalizeTitle, titleSimilarity } from '../text';

/** Results scoring below this against every query variant are dropped. */
export const MIN_SCORE = 0.45;

const PROVIDER_PRIORITY: Record<string, number> = {
  tmdb: 5, igdb: 5, anilist: 5, openlibrary: 4, musicbrainz: 4, tvmaze: 4, itunes: 3, wikidata: 1,
};

export function scoreResult(r: SearchResult, variants: string[]): number {
  const titles = [r.title, r.altTitle, ...Object.values(r.titles ?? {})].filter((t): t is string => !!t);
  let best = 0;
  for (const v of variants) for (const t of titles) best = Math.max(best, titleSimilarity(v, t));
  return best * 0.8 + (r.popularity ?? 0) * 0.15 + (r.coverUrl ? 0.05 : 0);
}

function sameWork(a: SearchResult, b: SearchResult): boolean {
  if (a.category !== b.category) return false;
  // Anime films/series are often filed as movie/tv by generic providers; the caller
  // dedupes per category only, which is the conservative choice.
  // Same work if any title variant matches (e.g. Wikidata's Hungarian label vs Open Library's English title).
  const keys = titleKeys(a);
  if (![...titleKeys(b)].some((k) => keys.has(k)) && normalizeTitle(a.title) !== normalizeTitle(b.title)) return false;
  if (a.year && b.year) return Math.abs(a.year - b.year) <= 1;
  return true;
}

/** Keep the richest record: higher-priority provider, then one with a cover. */
function better(a: SearchResult, b: SearchResult): SearchResult {
  const pa = PROVIDER_PRIORITY[a.provider] ?? 0;
  const pb = PROVIDER_PRIORITY[b.provider] ?? 0;
  const winner = pa !== pb ? (pa > pb ? a : b) : a.coverUrl || !b.coverUrl ? a : b;
  const loser = winner === a ? b : a;
  return {
    ...winner,
    year: winner.year ?? loser.year,
    creator: winner.creator ?? loser.creator,
    coverUrl: winner.coverUrl ?? loser.coverUrl,
    altTitle: winner.altTitle ?? loser.altTitle,
    titles: mergeTitles(winner.titles, loser.titles),
    titleLang: winner.titleLang ?? loser.titleLang,
    score: Math.max(winner.score ?? 0, loser.score ?? 0),
  };
}

export function rankAndDedupe(results: SearchResult[], variants: string[], perCategory = 6): SearchResult[] {
  const scored = results
    .map((r) => ({ ...r, score: scoreResult(r, variants) }))
    .filter((r) => r.title && r.score >= MIN_SCORE);

  const merged: SearchResult[] = [];
  for (const r of scored) {
    const i = merged.findIndex((m) => sameWork(m, r));
    if (i === -1) merged.push(r);
    else merged[i] = better(merged[i], r);
  }

  merged.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const counts: Partial<Record<Category, number>> = {};
  return merged.filter((r) => {
    counts[r.category] = (counts[r.category] ?? 0) + 1;
    return counts[r.category]! <= perCategory;
  });
}
