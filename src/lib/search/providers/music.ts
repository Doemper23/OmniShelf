import { SearchResult } from '@/types';
import { fetchJson, q, yearOf } from '../http';

interface ReleaseGroup {
  id: string;
  title: string;
  score?: number;
  'primary-type'?: string;
  'first-release-date'?: string;
  'artist-credit'?: { name: string }[];
}

/**
 * MusicBrainz release groups (= albums) with Cover Art Archive images. No key,
 * but MusicBrainz asks for max ~1 request/second, so the orchestrator only calls
 * this once per search.
 */
export async function searchMusicBrainz(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const lucene = `releasegroup:(${query.replace(/[":()]/g, ' ')}) AND primarytype:album`;
  const data = await fetchJson<{ 'release-groups'?: ReleaseGroup[] }>(
    `https://musicbrainz.org/ws/2/release-group?query=${q(lucene)}&fmt=json&limit=8`,
    { signal },
  );
  return (data['release-groups'] ?? []).map((rg) => ({
    key: `musicbrainz:${rg.id}`,
    provider: 'musicbrainz',
    externalId: rg.id,
    category: 'album',
    title: rg.title,
    year: yearOf(rg['first-release-date']),
    creator: rg['artist-credit']?.map((a) => a.name).join(', '),
    coverUrl: `https://coverartarchive.org/release-group/${rg.id}/front-250`,
    popularity: (rg.score ?? 50) / 200,
  }));
}
