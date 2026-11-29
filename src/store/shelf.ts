import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { findDuplicate } from '@/lib/dedupe';
import { mergeTitles } from '@/lib/languages';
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

  /** Patch fields that come from enrichment (cover, title variants). */
  enrich: (id: string, patch: Pick<ShelfItem, 'coverUrl' | 'titles' | 'creator' | 'year'>) => void;
  importItems: (incoming: IncomingItem[], topLists?: ShelfState['topLists']) => ImportSummary;

  addToTop: (id: string) => boolean;
  removeFromTop: (category: Category, id: string) => void;
  moveInTop: (category: Category, id: string, delta: -1 | 1) => void;
}

/** An item arriving from an import. `id` is only set for OmniShelf backups (used to remap top lists). */
export type IncomingItem = Omit<ShelfItem, 'id'> & { id?: string };

export interface ImportSummary {
  added: number;
  /** Existing items that got new info (finished state, rating, cover, variants). */
  updated: number;
  /** Exact duplicates with nothing new. */
  unchanged: number;
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Pure reducers, kept separate so they are unit-testable without storage. */
export const reducers = {
  add(state: Pick<ShelfState, 'items'>, r: SearchResult, status: Status, now = Date.now()) {
    // Language-independent: "Édentől keletre" and "East of Eden" (same category & year) are one item.
    const existing = findDuplicate(Object.values(state.items), { ...r, sourceKey: r.key });
    if (existing) {
      const titles = mergeTitles(existing.titles, r.titles);
      if (titles === existing.titles || JSON.stringify(titles) === JSON.stringify(existing.titles)) {
        return { items: state.items, item: existing };
      }
      const item = { ...existing, titles };
      return { items: { ...state.items, [item.id]: item }, item };
    }
    const item: ShelfItem = {
      id: newId(),
      sourceKey: r.key,
      category: r.category,
      title: r.title,
      altTitle: r.altTitle,
      titles: r.titles,
      year: r.year,
      creator: r.creator,
      coverUrl: r.coverUrl,
      status,
      addedAt: now,
      finishedAt: status === 'done' ? now : undefined,
    };
    return { items: { ...state.items, [item.id]: item }, item };
  },

  /**
   * Merges imported items. Duplicates (any language) are upgraded, never downgraded:
   * "done" wins over "want", existing ratings/notes are kept, missing data is filled in.
   */
  importItems(
    state: Pick<ShelfState, 'items' | 'topLists'>,
    incoming: IncomingItem[],
    incomingTop?: ShelfState['topLists'],
  ): { items: Record<string, ShelfItem>; topLists: ShelfState['topLists']; summary: ImportSummary } {
    const items = { ...state.items };
    const idMap: Record<string, string> = {};
    const summary: ImportSummary = { added: 0, updated: 0, unchanged: 0 };

    for (const inc of incoming) {
      const dup = findDuplicate(Object.values(items), inc);
      if (!dup) {
        const id = newId() + summary.added.toString(36);
        items[id] = { ...inc, id };
        if (inc.id) idMap[inc.id] = id;
        summary.added++;
        continue;
      }
      if (inc.id) idMap[inc.id] = dup.id;
      const merged: ShelfItem = {
        ...dup,
        status: dup.status === 'done' || inc.status === 'done' ? 'done' : 'want',
        finishedAt: dup.finishedAt ?? inc.finishedAt ?? (inc.status === 'done' ? Date.now() : undefined),
        rating: dup.rating ?? inc.rating,
        note: dup.note || inc.note,
        coverUrl: dup.coverUrl ?? inc.coverUrl,
        creator: dup.creator ?? inc.creator,
        year: dup.year ?? inc.year,
        titles: mergeTitles(dup.titles, inc.titles),
        addedAt: Math.min(dup.addedAt, inc.addedAt),
      };
      if (JSON.stringify(merged) === JSON.stringify(dup)) summary.unchanged++;
      else {
        items[dup.id] = merged;
        summary.updated++;
      }
    }

    let topLists = state.topLists;
    if (incomingTop) {
      topLists = { ...state.topLists };
      for (const [cat, ids] of Object.entries(incomingTop) as [Category, string[]][]) {
        // Existing rankings win; imported ones only fill empty categories.
        if (topLists[cat]?.length) continue;
        const mapped = ids.map((id) => idMap[id]).filter((id): id is string => !!id && !!items[id]);
        if (mapped.length) topLists[cat] = Array.from(new Set(mapped)).slice(0, TOP_LIST_SIZE);
      }
    }
    return { items, topLists, summary };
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

      enrich: (id, patch) =>
        set((s) => {
          const item = s.items[id];
          if (!item) return s;
          return {
            items: {
              ...s.items,
              [id]: {
                ...item,
                coverUrl: item.coverUrl ?? patch.coverUrl,
                creator: item.creator ?? patch.creator,
                year: item.year ?? patch.year,
                titles: mergeTitles(item.titles, patch.titles),
                enrichedAt: Date.now(),
              },
            },
          };
        }),

      importItems: (incoming, top) => {
        const { items, topLists, summary } = reducers.importItems(get(), incoming, top);
        set({ items, topLists });
        return summary;
      },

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
      // v2 added optional fields only (titles, importedFrom, enrichedAt): no data migration needed.
      version: 2,
      migrate: (persisted) => persisted as ShelfState,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items, topLists: s.topLists }),
    },
  ),
);

export const selectList = (items: Record<string, ShelfItem>, status: Status, category?: Category) =>
  Object.values(items)
    .filter((i) => i.status === status && (!category || i.category === category))
    .sort((a, b) => (status === 'done' ? (b.finishedAt ?? 0) - (a.finishedAt ?? 0) : b.addedAt - a.addedAt));
