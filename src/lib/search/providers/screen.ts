import { SearchResult } from '@/types';
import { fetchJson, q, yearOf } from '../http';

const TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY;
export const hasTmdb = !!TMDB_KEY;

// ---------- TMDB (optional, needs a free API key) ----------
interface TmdbItem {
  id: number;
  media_type: 'movie' | 'tv' | 'person';
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  original_language?: string;
  genre_ids?: number[];
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  popularity?: number;
}
const TMDB_ANIMATION_GENRE = 16;

export async function searchTmdb(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  if (!TMDB_KEY) return [];
  const data = await fetchJson<{ results?: TmdbItem[] }>(
    `https://api.themoviedb.org/3/search/multi?query=${q(query)}&include_adult=false&api_key=${TMDB_KEY}`,
    { signal },
  );
  return (data.results ?? [])
    .filter((r): r is TmdbItem & { media_type: 'movie' | 'tv' } => r.media_type === 'movie' || r.media_type === 'tv')
    .slice(0, 10)
    .map((r) => {
      const title = r.title ?? r.name ?? '';
      const original = r.original_title ?? r.original_name;
      // Japanese animation is filed under Anime so it sits with the AniList results.
      const isAnime = r.original_language === 'ja' && r.genre_ids?.includes(TMDB_ANIMATION_GENRE);
      return {
        key: `tmdb:${r.media_type}:${r.id}`,
        provider: 'tmdb',
        externalId: `${r.media_type}:${r.id}`,
        category: isAnime ? 'anime' : r.media_type,
        title,
        altTitle: original && original !== title ? original : undefined,
        year: yearOf(r.release_date || r.first_air_date),
        coverUrl: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : undefined,
        popularity: Math.min(1, Math.log10((r.popularity ?? 0) + 1) / 3),
      } satisfies SearchResult;
    });
}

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
  }));
}

// ---------- iTunes Search (movies, no key) ----------
interface ItunesMovie {
  trackId: number;
  trackName: string;
  artistName?: string; // director
  releaseDate?: string;
  artworkUrl100?: string;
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
  }));
}

export async function searchScreen(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  if (hasTmdb) return searchTmdb(query, signal);
  const [tv, movies] = await Promise.allSettled([searchTvmaze(query, signal), searchItunesMovies(query, signal)]);
  return [
    ...(tv.status === 'fulfilled' ? tv.value : []),
    ...(movies.status === 'fulfilled' ? movies.value : []),
  ];
}
