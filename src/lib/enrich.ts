import { create } from 'zustand';
import { useShelf } from '@/store/shelf';
import { Category, SearchResult, ShelfItem } from '@/types';
import { ProviderFn } from './search';
import { searchAniList } from './search/providers/anilist';
import { searchOpenLibrary } from './search/providers/books';
import { resolveCover } from './covers';
import { searchGames } from './search/providers/games';
import { searchScreen } from './search/providers/screen';
import { fetchTitleVariants } from './search/providers/wikidata';
import { titleSimilarity } from './text';

/** Items still missing a cover are retried after 10 minutes (a catalogue may have been down or unconfigured); others weekly. */
const RETRY_NO_COVER_MS = 10 * 60 * 1000;
const RETRY_AFTER_MS = 7 * 24 * 3600 * 1000;
/** Pause between items to stay polite with free APIs. */
const DELAY_MS = 350;

const COVER_PROVIDERS: Partial<Record<Category, ProviderFn>> = {
  movie: searchScreen,
  tv: searchScreen,
  book: searchOpenLibrary,
  comic: searchAniList,
  anime: searchAniList,
  game: searchGames,
  // Albums: MusicBrainz is rate-limited to 1 req/s; albums are rarely imported, skipped for now.
};

export function needsEnrichment(item: ShelfItem, now = Date.now()): boolean {
  if (item.enrichedAt && now - item.enrichedAt < (item.coverUrl ? RETRY_AFTER_MS : RETRY_NO_COVER_MS)) return false;
  return !item.coverUrl || !item.titles;
}

/** Best provider match for an item: same category, near-identical title, year within ±1. */
export function bestMatch(item: ShelfItem, candidates: SearchResult[]): SearchResult | undefined {
  let best: { r: SearchResult; s: number } | undefined;
  for (const r of candidates) {
    if (r.category !== item.category) continue;
    if (item.year && r.year && Math.abs(item.year - r.year) > 1) continue;
    const s = titleSimilarity(item.title, r.title) + (r.coverUrl ? 0.01 : 0);
    if (s >= 0.9 && (!best || s > best.s)) best = { r, s };
  }
  return best?.r;
}

async function enrichOne(item: ShelfItem) {
  const patch: Parameters<ReturnType<typeof useShelf.getState>['enrich']>[1] = {};
  const tasks: Promise<void>[] = [];
  if (!item.coverUrl) {
    tasks.push(
      (async () => {
        const provider = COVER_PROVIDERS[item.category];
        if (provider) {
          try {
            const m = bestMatch(item, await provider(item.title));
            if (m) Object.assign(patch, { coverUrl: m.coverUrl, creator: m.creator, year: m.year });
          } catch {
            // fall through to the cover service
          }
        }
        // Albums, games and anything the catalogue had no art for (e.g. a key not configured).
        if (!patch.coverUrl) patch.coverUrl = await resolveCover(item);
      })(),
    );
  }
  if (!item.titles) {
    tasks.push(
      fetchTitleVariants(item)
        .then((titles) => {
          if (titles) patch.titles = titles;
        })
        .catch(() => {}),
    );
  }
  await Promise.all(tasks);
  // Marks enrichedAt even when nothing was found, so we do not retry immediately.
  useShelf.getState().enrich(item.id, patch);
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
