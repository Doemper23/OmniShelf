import { create } from 'zustand';
import { useShelf } from '@/store/shelf';
import { Category, SearchResult, ShelfItem } from '@/types';
import { ProviderFn } from './search';
import { searchAniList } from './search/providers/anilist';
import { findBookCover, findGoogleBooksCover } from './search/providers/books';
import { resolveCover } from './covers';
import { ENRICH_VERSION } from './enrichVersion';
import { searchGames } from './search/providers/games';
import { searchScreen } from './search/providers/screen';
import { catalogResolve } from './search/providers/catalog';
import { fetchTitleVariants } from './search/providers/wikidata';
import { normalizeTitle, titleSimilarity } from './text';

/** Items still missing a cover are retried after 2 hours (a catalogue may have been down or unconfigured); others weekly. */
const RETRY_NO_COVER_MS = 2 * 3600 * 1000;
const RETRY_AFTER_MS = 7 * 24 * 3600 * 1000;
/** Pause between items to stay polite with free APIs. */
const DELAY_MS = 350;

const COVER_PROVIDERS: Partial<Record<Category, ProviderFn>> = {
  movie: searchScreen,
  tv: searchScreen,
  comic: searchAniList,
  anime: searchAniList,
  game: searchGames,
  // Albums: MusicBrainz is rate-limited to 1 req/s; albums are rarely imported, skipped for now.
};

/** True when we know at least one other spelling of the title (translation or original). */
export function hasVariants(item: Pick<ShelfItem, 'title' | 'titles' | 'originalTitle'>): boolean {
  const own = normalizeTitle(item.title);
  return !!item.originalTitle || Object.values(item.titles ?? {}).some((t) => normalizeTitle(t) !== own);
}

/** An ISBN cover link that may point at nothing (Open Library answers 404 for unknown ISBNs). */
const isSpeculativeCover = (url?: string) => !!url && url.includes('default=false');

export function needsEnrichment(item: ShelfItem, now = Date.now()): boolean {
  if (!item.coverUrl && (item.enrichVer ?? 0) < ENRICH_VERSION) return true;
  if (item.enrichedAt && now - item.enrichedAt < (item.coverUrl ? RETRY_AFTER_MS : RETRY_NO_COVER_MS)) return false;
  return !item.coverUrl || !hasVariants(item) || (isSpeculativeCover(item.coverUrl) && !item.enrichedAt);
}

/**
 * Every known title of a work, best for querying English-language catalogues first:
 * English, original, the catalogue title, then the rest (e.g. Hungarian).
 */
export function candidateTitles(item: Pick<ShelfItem, 'title' | 'titles' | 'originalTitle'>): string[] {
  const all = [item.titles?.en, item.originalTitle, item.title, ...Object.values(item.titles ?? {})];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of all) {
    const n = t ? normalizeTitle(t) : '';
    if (!t || !n || seen.has(n)) continue;
    seen.add(n);
    out.push(t);
  }
  return out.slice(0, 5);
}

/** Best provider match for an item: same category, near-identical title in any known language, year within ±1. */
export function bestMatch(item: ShelfItem, candidates: SearchResult[], titles: string[] = [item.title]): SearchResult | undefined {
  let best: { r: SearchResult; s: number } | undefined;
  for (const r of candidates) {
    if (r.category !== item.category) continue;
    if (item.year && r.year && Math.abs(item.year - r.year) > 1) continue;
    const s = Math.max(...titles.map((t) => titleSimilarity(t, r.title))) + (r.coverUrl ? 0.01 : 0);
    if (s >= 0.9 && (!best || s > best.s)) best = { r, s };
  }
  return best?.r;
}

/** Does this cover link actually resolve? Unknown (offline, blocked by CORS) counts as yes. */
async function coverResolves(url: string): Promise<boolean> {
  try {
    return (await fetch(url, { method: 'HEAD' })).ok;
  } catch {
    return true;
  }
}

async function enrichOne(item: ShelfItem) {
  const patch: Parameters<ReturnType<typeof useShelf.getState>['enrich']>[1] = {};

  // A speculative ISBN link that leads nowhere is replaced.
  let hasCover = !!item.coverUrl;
  if (hasCover && !item.coverManual && isSpeculativeCover(item.coverUrl) && !(await coverResolves(item.coverUrl!))) {
    hasCover = false;
    patch.replaceCover = true;
  }
  const printed = item.category === 'book' || item.category === 'comic';

  // 1. Our shared server-side catalogue first: title variants and, for books, the cover (cached for everybody).
  const needVariants = !hasVariants(item);
  const server =
    needVariants || (!hasCover && printed)
      ? await catalogResolve({
          category: item.category,
          title: item.title,
          titles: candidateTitles(item),
          creator: item.creator,
          year: item.year,
          isbn: item.details?.isbn,
          variants: needVariants,
          cover: !hasCover && printed,
        })
      : undefined;
  if (server?.titles) Object.assign(patch, { titles: server.titles, originalTitle: server.originalTitle });
  if (server?.coverUrl) {
    Object.assign(patch, { coverUrl: server.coverUrl, creator: server.creator, year: server.year });
    hasCover = true;
  }

  // 2. Without the server (offline demo, outage): ask the public catalogues directly.
  if (needVariants && !server) {
    try {
      const found = await fetchTitleVariants(item);
      if (found) Object.assign(patch, { titles: found.titles, originalTitle: found.originalTitle });
    } catch {
      // retried later
    }
  }
  if (!hasCover) {
    const known = { ...item, titles: { ...(item.titles ?? {}), ...(patch.titles ?? {}) }, originalTitle: item.originalTitle ?? patch.originalTitle };
    // The server already searched the book catalogues: only comics may still have art at AniList.
    const found = await findCover(known, candidateTitles(known), !!server && printed);
    if (found) Object.assign(patch, { coverUrl: found.coverUrl, creator: found.creator, year: found.year });
  }
  // Marks enrichedAt even when nothing was found, so we do not retry immediately.
  useShelf.getState().enrich(item.id, patch);
}

async function findCover(item: ShelfItem, titles: string[], serverSearchedBooks = false): Promise<{ coverUrl?: string; creator?: string; year?: number } | undefined> {
  if (item.category === 'book' || item.category === 'comic') {
    // Manga first for comics, then Open Library for everything printed.
    if (item.category === 'comic') {
      for (const t of titles.slice(0, 3)) {
        try {
          const m = bestMatch(item, await searchAniList(t), titles);
          if (m?.coverUrl) return { coverUrl: m.coverUrl, creator: m.creator, year: m.year };
        } catch {
          break;
        }
      }
    }
    if (serverSearchedBooks) return undefined;
    try {
      const m = await findBookCover({ title: item.title, creator: item.creator, isbn: item.details?.isbn }, titles);
      if (m?.coverUrl) return { coverUrl: m.coverUrl, creator: m.creator, year: m.year };
    } catch {
      // fall through to the next source
    }
    // The library's own title first: local editions are what Google Books knows best.
    try {
      const m = await findGoogleBooksCover(item, [item.title, ...titles.filter((t) => t !== item.title)]);
      if (m?.coverUrl) return { coverUrl: m.coverUrl };
    } catch {
      // nothing found
    }
    return undefined;
  }
  const provider = COVER_PROVIDERS[item.category];
  for (const t of titles.slice(0, 3)) {
    if (provider) {
      try {
        const m = bestMatch(item, await provider(t), titles);
        if (m?.coverUrl) return { coverUrl: m.coverUrl, creator: m.creator, year: m.year };
      } catch {
        // try the cover service
      }
    }
    // Albums, games and anything the catalogue had no art for (e.g. a key not configured).
    const url = await resolveCover({ ...item, title: t });
    if (url) return { coverUrl: url };
  }
  return undefined;
}

interface EnrichState {
  running: boolean;
  done: number;
  total: number;
}
export const useEnrichment = create<EnrichState>(() => ({ running: false, done: 0, total: 0 }));

/** Processes all items missing a cover or title variants, one at a time. Safe to call repeatedly. */
export async function runEnrichment(): Promise<void> {
  if (useEnrichment.getState().running) return;
  const queue = Object.values(useShelf.getState().items).filter((i) => needsEnrichment(i));
  if (!queue.length) return;
  useEnrichment.setState({ running: true, done: 0, total: queue.length });
  try {
    for (const item of queue) {
      const current = useShelf.getState().items[item.id];
      if (current) await enrichOne(current);
      useEnrichment.setState((s) => ({ done: s.done + 1 }));
      await new Promise((r) => setTimeout(r, DELAY_MS));
    }
  } finally {
    useEnrichment.setState({ running: false });
  }
}
