import { useEffect, useState } from 'react';
import { Category } from '@/types';
import { proxyCover } from './search/providers/proxy';

/** Categories the cover service can look up (books/comics get theirs from Open Library / AniList). */
export const COVER_LOOKUP: readonly Category[] = ['movie', 'tv', 'anime', 'game', 'album'];

export interface CoverSpec {
  category: Category;
  title: string;
  year?: number;
  creator?: string;
}

const keyOf = (s: CoverSpec) => [s.category, s.title.trim().toLowerCase(), s.year ?? '', (s.creator ?? '').trim().toLowerCase()].join('|');

const resolved = new Map<string, string | undefined>();
const inflight = new Map<string, Promise<string | undefined>>();

// At most a few lookups at a time: a library import can ask for hundreds.
const MAX_PARALLEL = 4;
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

/** Looks up a cover through the backend (cached per session; failures are not remembered). */
export function resolveCover(spec: CoverSpec): Promise<string | undefined> {
  if (!COVER_LOOKUP.includes(spec.category) || spec.title.trim().length < 2) return Promise.resolve(undefined);
  const key = keyOf(spec);
  if (resolved.has(key)) return Promise.resolve(resolved.get(key));
  let p = inflight.get(key);
  if (!p) {
    p = slot(() => proxyCover({ category: spec.category, title: spec.title.trim(), year: spec.year, creator: spec.creator }))
      .then((url) => {
        resolved.set(key, url);
        return url;
      })
      .catch(() => undefined)
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

/** Already-resolved cover, if any (synchronous). */
export const peekCover = (spec: CoverSpec) => resolved.get(keyOf(spec));

/**
 * The cover to show: the item's own, or — when it has none or it failed to load —
 * one found by the cover service.
 */
export function useCover(spec: CoverSpec & { coverUrl?: string }): string | undefined {
  const key = keyOf(spec);
  const needsLookup = !spec.coverUrl && COVER_LOOKUP.includes(spec.category);
  const [found, setFound] = useState<{ key: string; uri?: string }>();

  useEffect(() => {
    if (!needsLookup) return;
    let alive = true;
    void resolveCover(spec).then((uri) => alive && setFound({ key, uri }));
    return () => {
      alive = false;
    };
    // The spec is fully described by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, needsLookup]);

  if (spec.coverUrl) return spec.coverUrl;
  return found?.key === key ? found.uri : peekCover(spec);
}
