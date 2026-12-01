import { callFunction, hasBackend } from '@/lib/backend';
import { MediaDetails, SearchResult } from '@/types';

/**
 * Catalogues that need secret API keys (TMDB, IGDB) are only reached through the
 * `media-proxy` Edge Function: keys stay on the server, responses are cached there
 * (shared across users, which also keeps us inside the providers' rate limits), and
 * results come back already mapped to the unified SearchResult shape.
 */
export type ProxyProvider = 'tmdb' | 'igdb' | 'cover';

export const proxyAvailable = hasBackend;

/** After a server-side failure (e.g. the provider's key is not configured), skip that provider for a while. */
const BACKOFF_MS = 5 * 60_000;
const disabledUntil: Partial<Record<ProxyProvider, number>> = {};
export const proxyEnabled = (p: ProxyProvider) => hasBackend && (disabledUntil[p] ?? 0) < Date.now();

async function guarded<T>(provider: ProxyProvider, fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!signal?.aborted) disabledUntil[provider] = Date.now() + BACKOFF_MS;
    throw e;
  }
}

export async function proxySearch(provider: ProxyProvider, query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  if (!proxyEnabled(provider)) return [];
  const res = await guarded(provider, () => callFunction<{ results: SearchResult[] }>('media-proxy', { op: 'search', provider, query }, signal), signal);
  return res.results ?? [];
}

/** Best cover for an item that search could not supply one for (albums, games, films/series/anime). */
export async function proxyCover(
  spec: { category: string; title: string; year?: number; creator?: string },
  signal?: AbortSignal,
): Promise<string | undefined> {
  if (!proxyEnabled('cover')) return undefined;
  const res = await guarded('cover', () => callFunction<{ coverUrl: string | null }>('media-proxy', { op: 'cover', ...spec }, signal), signal);
  return res.coverUrl ?? undefined;
}

export async function proxyDetails(provider: ProxyProvider, externalId: string, signal?: AbortSignal): Promise<MediaDetails | undefined> {
  if (!proxyEnabled(provider)) return undefined;
  const res = await guarded(provider, () => callFunction<{ details?: MediaDetails }>('media-proxy', { op: 'details', provider, id: externalId }, signal), signal);
  return res.details;
}
