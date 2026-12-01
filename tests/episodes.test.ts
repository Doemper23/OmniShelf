import { describe, expect, it } from 'vitest';
import { epKey, episodesUpTo, nextEpisode, seasonsOf, seenCount } from '@/lib/episodeLogic';
import { syncEpisodeProgress, withStatus } from '@/store/shelf';
import { Episode, ShelfItem } from '@/types';

const ep = (season: number, number: number, air?: string): Episode => ({ season, number, name: `E${season}${number}`, air });
const show = (over: Partial<ShelfItem> = {}): ShelfItem => ({
  id: 's', sourceKey: 'tvmaze:1', category: 'tv', title: 'Show', status: 'queue', addedAt: 1, updatedAt: 1,
  episodes: [ep(1, 1, '2020-01-01'), ep(1, 2, '2020-01-08'), ep(2, 1, '2020-02-01'), ep(2, 2, '2999-01-01')],
  ...over,
});

describe('episode tracking', () => {
  it('finds the next aired, unwatched episode in order', () => {
    expect(nextEpisode(show())).toMatchObject({ season: 1, number: 1 });
    expect(nextEpisode(show({ seenEpisodes: ['1:1', '1:2'] }))).toMatchObject({ season: 2, number: 1 });
    // The only unwatched episode is in the future: nothing to watch yet.
    expect(nextEpisode(show({ seenEpisodes: ['1:1', '1:2', '2:1'] }))).toBeUndefined();
  });

  it('groups by season and cuts "everything up to here"', () => {
    const s = show();
    expect(seasonsOf(s.episodes!).map((x) => x.episodes.length)).toEqual([2, 2]);
    expect(episodesUpTo(s.episodes!, ep(2, 1)).map(epKey)).toEqual(['1:1', '1:2', '2:1']);
  });

  it('the first watched episode starts the series, the last finishes it, un-ticking reopens it', () => {
    let s = syncEpisodeProgress(show({ seenEpisodes: ['1:1'] }));
    expect(s.status).toBe('in_progress');
    expect(s.progress).toEqual({ unit: 'episode', current: 1, total: 4 });
    s = syncEpisodeProgress({ ...s, seenEpisodes: ['1:1', '1:2', '2:1', '2:2'] });
    expect(s.status).toBe('completed');
    s = syncEpisodeProgress({ ...s, seenEpisodes: ['1:1', '1:2', '2:1'] });
    expect(s.status).toBe('in_progress');
    expect(seenCount(s)).toBe(3);
  });

  it('a dropped series stays dropped while episodes are ticked', () => {
    expect(syncEpisodeProgress(withStatus(show({ seenEpisodes: ['1:1'] }), 'dropped')).status).toBe('dropped');
  });
});
