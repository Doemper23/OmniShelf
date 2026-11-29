import { callFunction, hasBackend } from '@/lib/backend';
import { MediaDetails, SearchResult } from '@/types';

/**
 * Catalogues that need secret API keys (TMDB, IGDB) are only reached through the
 * `media-proxy` Edge Function: keys stay on the server, responses are cached there
 * (shared across users, which also keeps us inside the providers' rate limits), and
 * results come back already mapped to the unified SearchResult shape.
 */
export type ProxyProvider = 'tmdb' | 'igdb';

export const proxyAvailable = hasBackend;

export async function proxySearch(provider: ProxyProvider, query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  if (!hasBackend) return [];
  const res = await callFunction<{ results: SearchResult[] }>('media-proxy', { op: 'search', provider, query }, signal);
  return res.results ?? [];
}

export async function proxyDetails(provider: ProxyProvider, externalId: string, signal?: AbortSignal): Promise<MediaDetails | undefined> {
  if (!hasBackend) return undefined;
  const res = await callFunction<{ details?: MediaDetails }>('media-proxy', { op: 'details', provider, id: externalId }, signal);
  return res.details;
}
