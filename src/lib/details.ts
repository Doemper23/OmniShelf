import { MediaDetails, ShelfItem } from '@/types';
import { fetchJson } from './search/http';
import { proxyDetails } from './search/providers/proxy';

const stripHtml = (s?: string | null) => (s ? s.replace(/<[^>]+>/g, '').trim() : undefined);

async function tvmaze(id: string, signal?: AbortSignal): Promise<MediaDetails> {
  const show = await fetchJson<{
    summary?: string;
    genres?: string[];
    status?: string;
    runtime?: number | null;
    averageRuntime?: number | null;
    url?: string;
    _embedded?: { seasons?: { episodeOrder?: number | null }[] };
  }>(`https://api.tvmaze.com/shows/${id}?embed=seasons`, { signal });
  const seasons = show._embedded?.seasons ?? [];
  const episodes = seasons.reduce((n, s) => n + (s.episodeOrder ?? 0), 0);
  return {
    synopsis: stripHtml(show.summary),
    genres: show.genres,
    airingStatus: show.status,
    runtimeMinutes: show.runtime ?? show.averageRuntime ?? undefined,
    seasons: seasons.length || undefined,
    episodes: episodes || undefined,
    url: show.url,
  };
}

async function openLibrary(workKey: string, signal?: AbortSignal): Promise<MediaDetails> {
  const w = await fetchJson<{ description?: string | { value?: string }; subjects?: string[] }>(
    `https://openlibrary.org${workKey}.json`,
    { signal },
  );
  const desc = typeof w.description === 'string' ? w.description : w.description?.value;
  return {
    // Open Library descriptions often end with a source/links block.
    synopsis: desc?.split(/\n-{3,}|\(\[source\]/)[0].trim(),
    genres: w.subjects?.filter((s) => s.length < 30).slice(0, 5),
  };
}

async function musicBrainz(releaseGroupId: string, signal?: AbortSignal): Promise<MediaDetails> {
  const rg = await fetchJson<{ releases?: { id: string; date?: string; status?: string }[]; genres?: { name: string }[] }>(
    `https://musicbrainz.org/ws/2/release-group/${releaseGroupId}?inc=releases+genres&fmt=json`,
    { signal },
  );
  const release = [...(rg.releases ?? [])]
    .filter((r) => !r.status || r.status === 'Official')
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))[0];
  let tracklist: MediaDetails['tracklist'];
  if (release) {
    // MusicBrainz asks for ≤1 request/second.
    await new Promise((r) => setTimeout(r, 1100));
    const rel = await fetchJson<{ media?: { tracks?: { title: string; length?: number | null }[] }[] }>(
      `https://musicbrainz.org/ws/2/release/${release.id}?inc=recordings&fmt=json`,
      { signal },
    );
    tracklist = rel.media?.flatMap((m) => m.tracks ?? []).map((t) => ({ title: t.title, lengthSeconds: t.length ? Math.round(t.length / 1000) : undefined }));
  }
  return {
    genres: rg.genres?.map((g) => g.name).slice(0, 5),
    tracklist,
    url: `https://musicbrainz.org/release-group/${releaseGroupId}`,
  };
}

/**
 * Fetches the rich, category-specific metadata for an item, from whichever catalogue
 * it was added from. Returns undefined when the source has nothing more to offer.
 */
export async function fetchDetails(item: ShelfItem, signal?: AbortSignal): Promise<MediaDetails | undefined> {
  const [provider, ...rest] = item.sourceKey.split(':');
  const id = rest.join(':');
  switch (provider) {
    case 'tvmaze':
      return tvmaze(id, signal);
    case 'openlibrary':
      return openLibrary(id, signal);
    case 'musicbrainz':
      return musicBrainz(id, signal);
    case 'tmdb':
    case 'igdb':
      return proxyDetails(provider, id, signal);
    default:
      return undefined; // anilist / itunes: everything came with the search result
  }
}

/** Formats seconds as m:ss. */
export const formatDuration = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
