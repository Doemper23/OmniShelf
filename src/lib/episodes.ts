import { Episode, ShelfItem } from '@/types';
import { useShelf } from '@/store/shelf';
import { candidateTitles } from './enrich';
import { fetchJson } from './search/http';
import { catalogEpisodes } from './search/providers/catalog';
import { searchTvmaze } from './search/providers/screen';
import { titleSimilarity } from './text';

interface TvmazeEpisode {
  season: number;
  number: number | null;
  name?: string;
  airdate?: string;
}

/**
 * Episode list from TVmaze (no key). Works for any series: the TVmaze id comes from the
 * item itself when it was added from TVmaze, otherwise the show is looked up by its titles.
 */
export async function fetchEpisodes(item: ShelfItem, signal?: AbortSignal): Promise<{ episodes?: Episode[]; status?: string } | undefined> {
  // Our shared catalogue first: cached for everybody and refreshed on a schedule.
  const fromId = item.sourceKey.startsWith('tvmaze:') ? Number(item.sourceKey.slice(7)) : undefined;
  const shared = await catalogEpisodes({ tvmazeId: fromId && Number.isFinite(fromId) ? fromId : undefined, titles: candidateTitles(item), year: item.year }, signal);
  if (shared) return shared.found && shared.episodes?.length ? { episodes: shared.episodes, status: shared.status ?? undefined } : { episodes: undefined };
  const direct = await fetchEpisodesDirect(item, signal);
  return { episodes: direct };
}

/** Fallback without the backend: ask TVmaze directly. */
async function fetchEpisodesDirect(item: ShelfItem, signal?: AbortSignal): Promise<Episode[] | undefined> {
  let id = item.sourceKey.startsWith('tvmaze:') ? item.sourceKey.slice(7) : undefined;
  if (!id) {
    for (const title of candidateTitles(item).slice(0, 3)) {
      const hits = await searchTvmaze(title, signal);
      const match = hits
        .filter((h) => !item.year || !h.year || Math.abs(h.year - item.year) <= 1)
        .map((h) => ({ h, s: Math.max(...candidateTitles(item).map((t) => titleSimilarity(t, h.title))) }))
        .filter((x) => x.s >= 0.9)
        .sort((a, b) => b.s - a.s)[0];
      if (match) {
        id = match.h.externalId;
        break;
      }
    }
  }
  if (!id) return undefined;
  const list = await fetchJson<TvmazeEpisode[]>(`https://api.tvmaze.com/shows/${id}/episodes`, { signal });
  return list
    .filter((e) => e.number != null)
    .map((e) => ({ season: e.season, number: e.number as number, name: e.name || undefined, air: e.airdate || undefined }));
}

const inflight = new Set<string>();
/** Refresh a running show's list at most this often. */
const REFRESH_MS = 24 * 3600 * 1000;

/**
 * Loads (or refreshes) the episode list of a series on the shelf. Safe to call often:
 * one request per item at a time, and finished shows are not fetched again.
 */
export async function ensureEpisodes(id: string): Promise<void> {
  const item = useShelf.getState().items[id];
  if (!item || item.category !== 'tv' || inflight.has(id)) return;
  const ended = /ended/i.test(item.details?.airingStatus ?? '');
  const age = Date.now() - (item.episodesFetchedAt ?? 0);
  if (item.episodes && (ended || age < REFRESH_MS)) return;
  // A failed lookup is retried after 6 hours rather than on every screen visit.
  if (!item.episodes && item.episodesFetchedAt && age < 6 * 3600 * 1000) return;
  inflight.add(id);
  try {
    const res = await fetchEpisodes(item);
    useShelf.getState().setEpisodes(id, res?.episodes, res?.status);
  } catch {
    // network trouble: try again next time
  } finally {
    inflight.delete(id);
  }
}
