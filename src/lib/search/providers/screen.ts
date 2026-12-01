import { SearchResult } from '@/types';
import { fetchJson, q, yearOf } from '../http';
import { proxyEnabled, proxySearch } from './proxy';

const stripHtml = (s?: string | null) => (s ? s.replace(/<[^>]+>/g, '').trim() : undefined);

// ---------- TVmaze (TV, no key) ----------
interface TvmazeHit {
  score: number;
  show: {
    id: number;
    name: string;
    premiered?: string | null;
    image?: { medium?: string; original?: string } | null;
    network?: { name: string } | null;
    webChannel?: { name: string } | null;
    weight?: number;
    genres?: string[];
    status?: string;
    runtime?: number | null;
    averageRuntime?: number | null;
    summary?: string | null;
    url?: string;
  };
}

export async function searchTvmaze(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const data = await fetchJson<TvmazeHit[]>(`https://api.tvmaze.com/search/shows?q=${q(query)}`, { signal });
  return data.slice(0, 6).map(({ show }) => ({
    key: `tvmaze:${show.id}`,
    provider: 'tvmaze',
    externalId: String(show.id),
    category: 'tv',
    title: show.name,
    year: yearOf(show.premiered),
    creator: show.network?.name ?? show.webChannel?.name,
    coverUrl: show.image?.medium ?? undefined,
    popularity: (show.weight ?? 0) / 100,
    details: {
      synopsis: stripHtml(show.summary),
      genres: show.genres?.length ? show.genres : undefined,
      airingStatus: show.status,
      runtimeMinutes: show.runtime ?? show.averageRuntime ?? undefined,
      url: show.url,
    },
  }));
}

// ---------- iTunes Search (movies, no key) ----------
interface ItunesMovie {
  trackId: number;
  trackName: string;
  artistName?: string; // director
  releaseDate?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  trackTimeMillis?: number;
  longDescription?: string;
  trackViewUrl?: string;
}

export async function searchItunesMovies(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const data = await fetchJson<{ results?: ItunesMovie[] }>(
    `https://itunes.apple.com/search?term=${q(query)}&media=movie&entity=movie&limit=6`,
    { signal },
  );
  return (data.results ?? []).map((m) => ({
    key: `itunes-movie:${m.trackId}`,
    provider: 'itunes',
    externalId: String(m.trackId),
    category: 'movie',
    title: m.trackName,
    year: yearOf(m.releaseDate),
    creator: m.artistName,
    coverUrl: m.artworkUrl100?.replace('100x100', '400x600'),
    popularity: 0.4,
    details: {
      synopsis: m.longDescription,
      genres: m.primaryGenreName ? [m.primaryGenreName] : undefined,
      runtimeMinutes: m.trackTimeMillis ? Math.round(m.trackTimeMillis / 60000) : undefined,
    },
  }));
}

/**
 * Movies & series: TMDB through the backend proxy when available (best data,
 * localized titles); otherwise TVmaze + iTunes. If the proxy fails, fall back too.
 */
export async function searchScreen(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  if (proxyEnabled('tmdb')) {
    try {
      const r = await proxySearch('tmdb', query, signal);
      // TMDB reports the original title as `altTitle` when it differs from the English one.
      if (r.length) return r.map((x) => ({ ...x, originalTitle: x.originalTitle ?? x.altTitle }));
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  const [tv, movies] = await Promise.allSettled([searchTvmaze(query, signal), searchItunesMovies(query, signal)]);
  return [...(tv.status === 'fulfilled' ? tv.value : []), ...(movies.status === 'fulfilled' ? movies.value : [])];
}
