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
  description?: string | null;
  genres?: string[];
  episodes?: number | null;
  chapters?: number | null;
  volumes?: number | null;
  duration?: number | null;
  status?: string | null;
  siteUrl?: string;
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
      description(asHtml: false) genres episodes chapters volumes duration status siteUrl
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
      originalTitle: m.title.romaji || m.title.native || undefined,
      year: m.startDate?.year ?? undefined,
      creator: m.type === 'ANIME' ? m.studios?.nodes?.[0]?.name : m.staff?.nodes?.[0]?.name?.full,
      coverUrl: m.coverImage?.large,
      popularity: Math.min(1, Math.log10((m.popularity ?? 0) + 1) / 6),
      details: {
        synopsis: m.description?.replace(/<[^>]+>/g, '').trim() || undefined,
        genres: m.genres?.length ? m.genres : undefined,
        episodes: m.episodes ?? undefined,
        chapters: m.chapters ?? undefined,
        volumes: m.volumes ?? undefined,
        runtimeMinutes: m.duration ?? undefined,
        airingStatus: m.status ? m.status.charAt(0) + m.status.slice(1).toLowerCase().replace(/_/g, ' ') : undefined,
        writers: m.type === 'MANGA' ? (m.staff?.nodes?.map((n) => n.name?.full).filter((x): x is string => !!x) ?? undefined) : undefined,
        url: m.siteUrl,
      },
    } satisfies SearchResult;
  });
}
