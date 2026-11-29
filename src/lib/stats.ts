import { CATEGORIES, Category, ShelfItem } from '@/types';

export interface Stats {
  onShelf: number;
  finished: number;
  finishedThisYear: number;
  averageRating?: number;
  byCategory: { category: Category; done: number; want: number }[];
  /** Last 12 months, oldest first. */
  monthly: { key: string; label: string; count: number }[];
  oldestWaiting?: ShelfItem;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeStats(items: ShelfItem[], now = new Date()): Stats {
  const done = items.filter((i) => i.status === 'done');
  const want = items.filter((i) => i.status === 'want');
  const rated = done.filter((i) => i.rating);

  const monthly: Stats['monthly'] = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    monthly.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: MONTHS[d.getMonth()], count: 0 });
  }
  for (const i of done) {
    if (!i.finishedAt) continue;
    const d = new Date(i.finishedAt);
    const slot = monthly.find((m) => m.key === `${d.getFullYear()}-${d.getMonth()}`);
    if (slot) slot.count++;
  }

  return {
    onShelf: want.length,
    finished: done.length,
    finishedThisYear: done.filter((i) => i.finishedAt && new Date(i.finishedAt).getFullYear() === now.getFullYear()).length,
    averageRating: rated.length ? rated.reduce((s, i) => s + (i.rating ?? 0), 0) / rated.length : undefined,
    byCategory: CATEGORIES.map((category) => ({
      category,
      done: done.filter((i) => i.category === category).length,
      want: want.filter((i) => i.category === category).length,
    })),
    monthly,
    oldestWaiting: want.reduce<ShelfItem | undefined>((o, i) => (!o || i.addedAt < o.addedAt ? i : o), undefined),
  };
}
