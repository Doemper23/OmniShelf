import { callFunction, hasBackend } from '@/lib/backend';
import type { Category, Episode } from '@/types';

/**
 * Our own shared catalogue (Edge Function `catalog`): title variants, book covers and series episode
 * lists, fetched and cached once on the server for everybody and kept fresh on a schedule.
 * Every call returns undefined when the backend is missing or failing, so callers fall back to asking
 * the public catalogues directly.
 */
export interface ResolveReply {
  found: boolean;
  titles?: Record<string, string>;
  originalTitle?: string;
  coverUrl?: string;
  creator?: string;
  year?: number;
  source?: string;
}

export interface EpisodesReply {
  found: boolean;
  tvmazeId?: number;
  status?: string | null;
  episodes?: Episode[];
}

const BACKOFF_MS = 5 * 60_000;
let disabledUntil = 0;
export const catalogEnabled = () => hasBackend && disabledUntil < Date.now();

async function call<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T | undefined> {
  if (!catalogEnabled()) return undefined;
  try {
    return await callFunction<T>('catalog', body, signal);
  } catch {
    if (!signal?.aborted) disabledUntil = Date.now() + BACKOFF_MS;
    return undefined;
  }
}

export function catalogResolve(
  spec: { category: Category; title: string; titles?: string[]; creator?: string; year?: number; isbn?: string; variants: boolean; cover: boolean },
  signal?: AbortSignal,
): Promise<ResolveReply | undefined> {
  return call<ResolveReply>({ op: 'resolve', ...spec }, signal);
}

export function catalogEpisodes(spec: { tvmazeId?: number; titles: string[]; year?: number }, signal?: AbortSignal): Promise<EpisodesReply | undefined> {
  return call<EpisodesReply>({ op: 'episodes', ...spec }, signal);
}
