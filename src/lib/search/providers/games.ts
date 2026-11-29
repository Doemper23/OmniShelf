import { SearchResult } from '@/types';
import { proxyAvailable, proxySearch } from './proxy';

/**
 * Video games come from IGDB, which needs a Twitch client secret and therefore only
 * runs server-side (media-proxy). Without a backend, games still appear through the
 * Wikidata resolver (class "video game"), just without covers.
 */
export async function searchGames(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  if (!proxyAvailable) return [];
  return proxySearch('igdb', query, signal);
}
