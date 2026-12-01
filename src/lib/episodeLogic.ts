import { Episode, ShelfItem } from '@/types';

export const epKey = (e: Pick<Episode, 'season' | 'number'>) => `${e.season}:${e.number}`;
export const epLabel = (e: Pick<Episode, 'season' | 'number'>) => `S${String(e.season).padStart(2, '0')}E${String(e.number).padStart(2, '0')}`;

const byOrder = (a: Episode, b: Episode) => a.season - b.season || a.number - b.number;

export function seasonsOf(episodes: Episode[]): { season: number; episodes: Episode[] }[] {
  const map = new Map<number, Episode[]>();
  for (const e of [...episodes].sort(byOrder)) map.set(e.season, [...(map.get(e.season) ?? []), e]);
  return [...map.entries()].map(([season, list]) => ({ season, episodes: list }));
}

/** Has this episode aired (or have we no date to say otherwise)? */
export const hasAired = (e: Episode, now = Date.now()) => !e.air || Date.parse(e.air) <= now;

/** The first episode, in order, that has aired and is not watched yet. */
export function nextEpisode(item: Pick<ShelfItem, 'episodes' | 'seenEpisodes'>, now = Date.now()): Episode | undefined {
  const seen = new Set(item.seenEpisodes);
  return [...(item.episodes ?? [])].sort(byOrder).find((e) => !seen.has(epKey(e)) && hasAired(e, now));
}

export function seenCount(item: Pick<ShelfItem, 'episodes' | 'seenEpisodes'>): number {
  const seen = new Set(item.seenEpisodes);
  return (item.episodes ?? []).filter((e) => seen.has(epKey(e))).length;
}

/** Episodes up to and including this one, in order (for "watched everything until here"). */
export function episodesUpTo(episodes: Episode[], upTo: Episode): Episode[] {
  return [...episodes].sort(byOrder).filter((e) => byOrder(e, upTo) <= 0);
}
