import { SearchResult } from '@/types';
import { fetchJson } from '../http';

interface AniMedia {
  id: number;
  type: 'ANIME' | 'MANGA';
  format?: string;
  title: { romaji?: string; english?: string | null; native?: string };
  startDate?: { year?: number | null };
  coverImage?: { large?: string };
  popularity?: number;
  staff?: { nodes?: { name?: { full?: string } }[] };
  studios?: { nodes?: { name: string }[] };
}

const QUERY = `
query ($search: String) {
  Page(perPage: 10) {
    media(search: $search, sort: SEARCH_MATCH, isAdult: false) {
      id type format
      title { romaji english native }
      startDate { year }
      coverImage { large }
      popularity
      studios(isMain: true) { nodes { name } }
      staff(perPage: 1) { nodes { name { full } } }
    }
  }
}`;

/**
 * AniList: anime (category "anime") and manga (category "comic"). No API key.
 * AniList search is already typo- and romanization-tolerant.
 */
export async function searchAniList(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const data = await fetchJson<{ data?: { Page?: { media?: AniMedia[] } } }>('https://graphql.anilist.co', {
    signal,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { search: query } }),
    },
  });
  return (data.data?.Page?.media ?? []).map((m) => {
    const title = m.title.english || m.title.romaji || m.title.native || '';
    const alt = m.title.romaji && m.title.romaji !== title ? m.title.romaji : undefined;
    return {
      key: `anilist:${m.id}`,
      provider: 'anilist',
      externalId: String(m.id),
      category: m.type === 'ANIME' ? 'anime' : 'comic',
      title,
      altTitle: alt,
      year: m.startDate?.year ?? undefined,
      creator: m.type === 'ANIME' ? m.studios?.nodes?.[0]?.name : m.staff?.nodes?.[0]?.name?.full,
      coverUrl: m.coverImage?.large,
      popularity: Math.min(1, Math.log10((m.popularity ?? 0) + 1) / 6),
    } satisfies SearchResult;
  });
}
