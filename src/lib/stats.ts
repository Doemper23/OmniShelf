import { CATEGORIES, Category, ShelfItem, STATUSES, Status } from '@/types';

export interface Stats {
  byStatus: Record<Status, number>;
  owned: number;
  completedThisYear: number;
  averageRating?: number;
  byCategory: { category: Category; completed: number; queued: number; inProgress: number }[];
  /** Last 12 months, oldest first. `month` is 0-based. */
  monthly: { key: string; year: number; month: number; count: number }[];
  oldestQueued?: ShelfItem;
  /** Most used tags. */
  topTags: { tag: string; count: number }[];
}

export function computeStats(items: ShelfItem[], now = new Date()): Stats {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const i of items) byStatus[i.status]++;
  const completed = items.filter((i) => i.status === 'completed');
  const rated = items.filter((i) => i.rating);

  const monthly: Stats['monthly'] = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    monthly.push({ key: `${d.getFullYear()}-${d.getMonth()}`, year: d.getFullYear(), month: d.getMonth(), count: 0 });
  }
  for (const i of completed) {
    if (!i.finishedAt) continue;
    const d = new Date(i.finishedAt);
    const slot = monthly.find((m) => m.key === `${d.getFullYear()}-${d.getMonth()}`);
    if (slot) slot.count++;
  }

  const tagCounts = new Map<string, number>();
  for (const i of items) for (const t of i.tags ?? []) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);

  return {
    byStatus,
    owned: items.filter((i) => i.owned).length,
    completedThisYear: completed.filter((i) => i.finishedAt && new Date(i.finishedAt).getFullYear() === now.getFullYear()).length,
    averageRating: rated.length ? rated.reduce((s, i) => s + (i.rating ?? 0), 0) / rated.length : undefined,
    byCategory: CATEGORIES.map((category) => {
      const inCat = items.filter((i) => i.category === category);
      return {
        category,
        completed: inCat.filter((i) => i.status === 'completed').length,
        queued: inCat.filter((i) => i.status === 'queue').length,
        inProgress: inCat.filter((i) => i.status === 'in_progress').length,
      };
    }),
    monthly,
    oldestQueued: items
      .filter((i) => i.status === 'queue')
      .reduce<ShelfItem | undefined>((o, i) => (!o || i.addedAt < o.addedAt ? i : o), undefined),
    topTags: [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count })),
  };
}
