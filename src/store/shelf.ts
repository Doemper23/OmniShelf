import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { Category, SearchResult, ShelfItem, Status } from '@/types';

export const TOP_LIST_SIZE = 10;

export interface ShelfState {
  items: Record<string, ShelfItem>;
  /** Ordered item ids per category, max TOP_LIST_SIZE. */
  topLists: Partial<Record<Category, string[]>>;

  addFromResult: (r: SearchResult, status?: Status) => ShelfItem;
  setStatus: (id: string, status: Status) => void;
  setRating: (id: string, rating: number | undefined) => void;
  setNote: (id: string, note: string) => void;
  remove: (id: string) => void;

  addToTop: (id: string) => boolean;
  removeFromTop: (category: Category, id: string) => void;
  moveInTop: (category: Category, id: string, delta: -1 | 1) => void;
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Pure reducers, kept separate so they are unit-testable without storage. */
export const reducers = {
  add(state: Pick<ShelfState, 'items'>, r: SearchResult, status: Status, now = Date.now()) {
    const existing = Object.values(state.items).find((i) => i.sourceKey === r.key);
    if (existing) return { items: state.items, item: existing };
    const item: ShelfItem = {
      id: newId(),
      sourceKey: r.key,
      category: r.category,
      title: r.title,
      altTitle: r.altTitle,
      year: r.year,
      creator: r.creator,
      coverUrl: r.coverUrl,
      status,
      addedAt: now,
      finishedAt: status === 'done' ? now : undefined,
    };
    return { items: { ...state.items, [item.id]: item }, item };
  },

  addToTop(topLists: ShelfState['topLists'], item: ShelfItem) {
    const list = topLists[item.category] ?? [];
    if (list.includes(item.id) || list.length >= TOP_LIST_SIZE) return null;
    return { ...topLists, [item.category]: [...list, item.id] };
  },

  move(list: string[], id: string, delta: -1 | 1): string[] {
    const i = list.indexOf(id);
    const j = i + delta;
    if (i === -1 || j < 0 || j >= list.length) return list;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  },
};

export const useShelf = create<ShelfState>()(
  persist(
    (set, get) => ({
      items: {},
      topLists: {},

      addFromResult: (r, status = 'want') => {
        const { items, item } = reducers.add(get(), r, status);
        set({ items });
        return item;
      },

      setStatus: (id, status) =>
        set((s) => {
          const item = s.items[id];
          if (!item) return s;
          return {
            items: {
              ...s.items,
              [id]: { ...item, status, finishedAt: status === 'done' ? item.finishedAt ?? Date.now() : undefined },
            },
          };
        }),

      setRating: (id, rating) =>
        set((s) => (s.items[id] ? { items: { ...s.items, [id]: { ...s.items[id], rating } } } : s)),

      setNote: (id, note) =>
        set((s) => (s.items[id] ? { items: { ...s.items, [id]: { ...s.items[id], note } } } : s)),

      remove: (id) =>
        set((s) => {
          const { [id]: removed, ...items } = s.items;
          if (!removed) return s;
          const list = s.topLists[removed.category];
          return {
            items,
            topLists: list ? { ...s.topLists, [removed.category]: list.filter((x) => x !== id) } : s.topLists,
          };
        }),

      addToTop: (id) => {
        const item = get().items[id];
        if (!item) return false;
        const next = reducers.addToTop(get().topLists, item);
        if (!next) return false;
        set({ topLists: next });
        return true;
      },

      removeFromTop: (category, id) =>
        set((s) => ({ topLists: { ...s.topLists, [category]: (s.topLists[category] ?? []).filter((x) => x !== id) } })),

      moveInTop: (category, id, delta) =>
        set((s) => ({ topLists: { ...s.topLists, [category]: reducers.move(s.topLists[category] ?? [], id, delta) } })),
    }),
    {
      name: 'omnishelf-v1',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items, topLists: s.topLists }),
    },
  ),
);

export const selectList = (items: Record<string, ShelfItem>, status: Status, category?: Category) =>
  Object.values(items)
    .filter((i) => i.status === status && (!category || i.category === category))
    .sort((a, b) => (status === 'done' ? (b.finishedAt ?? 0) - (a.finishedAt ?? 0) : b.addedAt - a.addedAt));
