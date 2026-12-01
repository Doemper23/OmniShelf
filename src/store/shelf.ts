import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { findDuplicate } from '@/lib/dedupe';
import { ENRICH_VERSION } from '@/lib/enrichVersion';
import { epKey, seenCount } from '@/lib/episodeLogic';
import { uuid } from '@/lib/id';
import { mergeTitles } from '@/lib/languages';
import { CATEGORY_META, Category, Collection, Episode, MediaDetails, PhysicalFormat, Progress, SearchResult, ShelfItem, Status } from '@/types';

export const TOP_LIST_SIZE = 10;

/** Deletions waiting to be pushed to the cloud. */
export interface PendingDelete {
  kind: 'item' | 'collection';
  id: string;
  at: number;
}

export interface ShelfState {
  items: Record<string, ShelfItem>;
  collections: Record<string, Collection>;
  pendingDeletes: PendingDelete[];
  /** Account this on-device library belongs to (undefined = built without an account). */
  ownerId?: string;
  setOwner: (id: string | undefined) => void;

  addFromResult: (r: SearchResult, status?: Status) => ShelfItem;
  setStatus: (id: string, status: Status) => void;
  setProgress: (id: string, current: number, total?: number) => void;
  /** Stores a series' episode list (undefined = none found; remembered so we do not hammer the catalogue). */
  setEpisodes: (id: string, episodes: Episode[] | undefined, status?: string) => void;
  markEpisodes: (id: string, keys: string[], seen: boolean) => void;
  /** A cover picked by the user (kept for good), or undefined to go back to the automatic one. */
  setCover: (id: string, url: string | undefined) => void;
  /** The user confirmed which work this is (from the review list): takes over its data, keeps status, rating and notes. */
  applyMatch: (id: string, r: SearchResult) => void;
  dismissReview: (id: string) => void;
  setRating: (id: string, rating: number | undefined) => void;
  setNote: (id: string, note: string) => void;
  setTags: (id: string, tags: string[]) => void;
  /** Show this item under its title in the given language (undefined = follow the global setting). */
  setTitleLang: (id: string, lang: string | undefined) => void;
  /** Physical copy: owned flag and format. */
  setOwned: (id: string, owned: boolean, format?: PhysicalFormat) => void;
  setDetails: (id: string, details: MediaDetails) => void;
  remove: (id: string) => void;
  /** Patch fields that come from enrichment (cover, title variants). */
  enrich: (id: string, patch: Pick<ShelfItem, 'coverUrl' | 'titles' | 'originalTitle' | 'creator' | 'year'> & { replaceCover?: boolean }) => void;
  importItems: (incoming: IncomingItem[], collections?: IncomingCollection[]) => ImportSummary;

  createList: (name: string, description?: string) => Collection;
  updateList: (id: string, patch: Pick<Collection, 'name' | 'description'>) => void;
  deleteList: (id: string) => void;
  toggleInList: (listId: string, itemId: string) => void;
  /** Top 10 for a category, created lazily. */
  addToTop: (itemId: string) => boolean;
  removeFromList: (listId: string, itemId: string) => void;
  moveInList: (listId: string, itemId: string, delta: -1 | 1) => void;

  /** Used by the sync engine to apply remote changes without re-marking them dirty. */
  applyRemote: (items: ShelfItem[], collections: Collection[], deletedItemIds: string[], deletedCollectionIds: string[]) => void;
  clearPendingDeletes: (upTo: number) => void;
  clearAll: () => void;
}

/** An item arriving from an import. `id` is only set for OmniShelf backups (used to remap lists). */
export type IncomingItem = Omit<ShelfItem, 'id' | 'updatedAt'> & { id?: string; updatedAt?: number };
export type IncomingCollection = Omit<Collection, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: number; updatedAt?: number };

export interface ImportSummary {
  added: number;
  /** Existing items that got new info (status, rating, cover, variants). */
  updated: number;
  /** Exact duplicates with nothing new. */
  unchanged: number;
}

/** How "far along" a status is; imports and merges never move an item backwards. */
const STATUS_RANK: Record<Status, number> = { queue: 0, dropped: 1, in_progress: 2, completed: 3 };
export const furtherStatus = (a: Status, b: Status) => (STATUS_RANK[b] > STATUS_RANK[a] ? b : a);

export const topListId = (c: Category) => `top10-${c}`;

/** Applies a status change with the timestamps and progress it implies. */
export function withStatus(item: ShelfItem, status: Status, now = Date.now()): ShelfItem {
  const unit = CATEGORY_META[item.category].progressUnit;
  let progress = item.progress;
  if (status === 'in_progress' && !progress && unit) {
    progress = { current: 0, unit, total: defaultTotal(item, unit) };
  }
  if (status === 'completed' && progress?.total) progress = { ...progress, current: progress.total };
  return {
    ...item,
    status,
    progress,
    startedAt: status === 'in_progress' || status === 'completed' ? item.startedAt ?? now : item.startedAt,
    finishedAt: status === 'completed' ? item.finishedAt ?? now : undefined,
    updatedAt: now,
  };
}

/**
 * A series' progress follows its watched episodes: the first one starts it, the last one finishes
 * it, and un-ticking one (or a new season appearing) reopens it.
 */
export function syncEpisodeProgress(item: ShelfItem, now = Date.now()): ShelfItem {
  const total = item.episodes?.length ?? 0;
  const current = seenCount(item);
  let next = item;
  if (current > 0 && item.status === 'queue') next = withStatus(next, 'in_progress', now);
  if (total > 0 && current >= total && next.status !== 'completed') next = withStatus(next, 'completed', now);
  if (current < total && next.status === 'completed') next = withStatus(next, 'in_progress', now);
  return { ...next, progress: { unit: 'episode', current, total: total || undefined }, updatedAt: now };
}

function defaultTotal(item: ShelfItem, unit: Progress['unit']): number | undefined {
  const d = item.details;
  if (unit === 'percent') return 100;
  if (unit === 'page') return d?.pages;
  if (unit === 'episode') return d?.episodes;
  if (unit === 'chapter') return d?.chapters;
  return undefined;
}

/** Pure reducers, kept separate so they are unit-testable without storage. */
export const reducers = {
  add(state: Pick<ShelfState, 'items'>, r: SearchResult, status: Status, now = Date.now()) {
    // Language-independent: "Édentől keletre" and "East of Eden" (same category & year) are one item.
    const existing = findDuplicate(Object.values(state.items), { ...r, sourceKey: r.key });
    if (existing) {
      // Same work again (any language): fill in what the earlier copy was missing,
      // e.g. a cover that a catalogue could not provide at the time.
      const merged: ShelfItem = {
        ...existing,
        titles: mergeTitles(existing.titles, r.titles),
        originalTitle: existing.originalTitle ?? r.originalTitle,
        coverUrl: existing.coverUrl ?? r.coverUrl,
        creator: existing.creator ?? r.creator,
        year: existing.year ?? r.year,
        details: existing.details || r.details ? { ...r.details, ...existing.details } : undefined,
      };
      if (JSON.stringify(merged) === JSON.stringify(existing)) return { items: state.items, item: existing };
      const item = { ...merged, updatedAt: now };
      return { items: { ...state.items, [item.id]: item }, item };
    }
    const base: ShelfItem = {
      id: uuid(),
      sourceKey: r.key,
      category: r.category,
      title: r.title,
      altTitle: r.altTitle,
      titles: r.titles,
      originalTitle: r.originalTitle,
      year: r.year,
      creator: r.creator,
      coverUrl: r.coverUrl,
      details: r.details,
      status: 'queue',
      addedAt: now,
      updatedAt: now,
    };
    const item = status === 'queue' ? base : withStatus(base, status, now);
    return { items: { ...state.items, [item.id]: item }, item };
  },

  /**
   * Merges imported items. Duplicates (any language) are upgraded, never downgraded:
   * status only moves forward, existing ratings/notes are kept, missing data is filled in.
   */
  importItems(
    state: Pick<ShelfState, 'items' | 'collections'>,
    incoming: IncomingItem[],
    incomingCollections: IncomingCollection[] = [],
    now = Date.now(),
  ): { items: Record<string, ShelfItem>; collections: Record<string, Collection>; summary: ImportSummary } {
    const items = { ...state.items };
    const idMap: Record<string, string> = {};
    const summary: ImportSummary = { added: 0, updated: 0, unchanged: 0 };

    for (const inc of incoming) {
      const dup = findDuplicate(Object.values(items), inc);
      if (!dup) {
        const id = uuid();
        items[id] = { ...inc, id, updatedAt: now };
        if (inc.id) idMap[inc.id] = id;
        summary.added++;
        continue;
      }
      if (inc.id) idMap[inc.id] = dup.id;
      const status = furtherStatus(dup.status, inc.status);
      const merged: ShelfItem = {
        ...dup,
        status,
        progress: dup.progress ?? inc.progress,
        startedAt: dup.startedAt ?? inc.startedAt,
        finishedAt: status === 'completed' ? dup.finishedAt ?? inc.finishedAt ?? now : dup.finishedAt,
        rating: dup.rating ?? inc.rating,
        note: dup.note || inc.note,
        tags: dup.tags || inc.tags ? Array.from(new Set([...(dup.tags ?? []), ...(inc.tags ?? [])])) : undefined,
        coverUrl: dup.coverUrl ?? inc.coverUrl,
        owned: dup.owned || inc.owned || undefined,
        format: dup.format ?? inc.format,
        creator: dup.creator ?? inc.creator,
        year: dup.year ?? inc.year,
        details: dup.details ?? inc.details,
        titles: mergeTitles(dup.titles, inc.titles),
        originalTitle: dup.originalTitle ?? inc.originalTitle,
        addedAt: Math.min(dup.addedAt, inc.addedAt),
      };
      if (JSON.stringify(merged) === JSON.stringify(dup)) summary.unchanged++;
      else {
        items[dup.id] = { ...merged, updatedAt: now };
        summary.updated++;
      }
    }

    const collections = { ...state.collections };
    for (const c of incomingCollections) {
      const itemIds = Array.from(new Set(c.itemIds.map((id) => idMap[id]).filter((id): id is string => !!id && !!items[id])));
      if (c.kind === 'top10' && c.category) {
        const id = topListId(c.category);
        // Existing rankings win; imported ones only fill empty categories.
        if (collections[id]?.itemIds.length || !itemIds.length) continue;
        collections[id] = { ...c, id, itemIds: itemIds.slice(0, TOP_LIST_SIZE), createdAt: now, updatedAt: now };
      } else {
        const existing = Object.values(collections).find((x) => x.kind === 'list' && x.name === c.name);
        if (existing) {
          collections[existing.id] = { ...existing, itemIds: Array.from(new Set([...existing.itemIds, ...itemIds])), updatedAt: now };
        } else {
          const id = uuid();
          collections[id] = { ...c, id, kind: 'list', itemIds, createdAt: c.createdAt ?? now, updatedAt: now };
        }
      }
    }
    return { items, collections, summary };
  },

  addToTop(collections: ShelfState['collections'], item: ShelfItem, now = Date.now()) {
    const id = topListId(item.category);
    const list: Collection = collections[id] ?? {
      id,
      kind: 'top10',
      name: 'Top 10',
      category: item.category,
      itemIds: [],
      createdAt: now,
      updatedAt: now,
    };
    if (list.itemIds.includes(item.id) || list.itemIds.length >= TOP_LIST_SIZE) return null;
    return { ...collections, [id]: { ...list, itemIds: [...list.itemIds, item.id], updatedAt: now } };
  },

  move(list: string[], id: string, delta: -1 | 1): string[] {
    const i = list.indexOf(id);
    const j = i + delta;
    if (i === -1 || j < 0 || j >= list.length) return list;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  },

  /** Last-writer-wins merge of remote rows into local state. */
  applyRemote(
    state: Pick<ShelfState, 'items' | 'collections'>,
    remoteItems: ShelfItem[],
    remoteCollections: Collection[],
    deletedItemIds: string[],
    deletedCollectionIds: string[],
  ) {
    const items = { ...state.items };
    // Strictly newer only: re-applying our own echoed rows must not count as a change.
    for (const r of remoteItems) if (!items[r.id] || items[r.id].updatedAt < r.updatedAt) items[r.id] = r;
    for (const id of deletedItemIds) delete items[id];
    const collections = { ...state.collections };
    for (const r of remoteCollections) if (!collections[r.id] || collections[r.id].updatedAt < r.updatedAt) collections[r.id] = r;
    for (const id of deletedCollectionIds) delete collections[id];
    for (const c of Object.values(collections)) {
      const kept = c.itemIds.filter((id) => items[id]);
      if (kept.length !== c.itemIds.length) collections[c.id] = { ...c, itemIds: kept };
    }
    return { items, collections };
  },
};

function patchItem(s: ShelfState, id: string, fn: (i: ShelfItem) => ShelfItem): Partial<ShelfState> | ShelfState {
  const item = s.items[id];
  return item ? { items: { ...s.items, [id]: fn(item) } } : s;
}
function patchList(s: ShelfState, id: string, fn: (c: Collection) => Collection): Partial<ShelfState> | ShelfState {
  const c = s.collections[id];
  return c ? { collections: { ...s.collections, [id]: fn(c) } } : s;
}

export const useShelf = create<ShelfState>()(
  persist(
    (set, get) => ({
      items: {},
      collections: {},
      pendingDeletes: [],
      ownerId: undefined,
      setOwner: (ownerId) => set((s) => (s.ownerId === ownerId ? s : { ownerId })),

      addFromResult: (r, status = 'queue') => {
        const { items, item } = reducers.add(get(), r, status);
        set({ items });
        return item;
      },

      setStatus: (id, status) =>
        set((s) =>
          patchItem(s, id, (i) => {
            const next = withStatus(i, status);
            // "Watched" on a series means every episode.
            return status === 'completed' && next.episodes ? { ...next, seenEpisodes: next.episodes.map(epKey) } : next;
          }),
        ),

      setCover: (id, url) =>
        set((s) =>
          patchItem(s, id, (i) =>
            url
              ? { ...i, coverUrl: url, coverManual: true, updatedAt: Date.now() }
              : // Back to automatic: forget the cover and let the lookup run again.
                { ...i, coverUrl: undefined, coverManual: undefined, enrichedAt: undefined, enrichVer: undefined, updatedAt: Date.now() },
          ),
        ),

      applyMatch: (id, r) =>
        set((s) =>
          patchItem(s, id, (i) => ({
            ...i,
            sourceKey: r.key,
            coverUrl: i.coverManual ? i.coverUrl : (r.coverUrl ?? i.coverUrl),
            titles: mergeTitles(i.titles, r.titles),
            originalTitle: i.originalTitle ?? r.originalTitle,
            creator: i.creator ?? r.creator,
            year: i.year ?? r.year,
            details: i.details || r.details ? { ...r.details, ...i.details } : undefined,
            reviewDone: true,
            enrichedAt: undefined,
            enrichVer: undefined,
            updatedAt: Date.now(),
          })),
        ),

      dismissReview: (id) => set((s) => patchItem(s, id, (i) => ({ ...i, reviewDone: true, updatedAt: Date.now() }))),

      setEpisodes: (id, episodes, status) =>
        set((s) =>
          patchItem(s, id, (i) => {
            if (!episodes?.length) return { ...i, episodesFetchedAt: Date.now() };
            // A manual "episode 5" counter from before becomes "the first 5 episodes are watched".
            const sorted = [...episodes].sort((a, b) => a.season - b.season || a.number - b.number);
            const seed = !i.seenEpisodes && i.progress?.unit === 'episode' && i.progress.current > 0 ? sorted.slice(0, i.progress.current).map(epKey) : i.seenEpisodes;
            return syncEpisodeProgress({ ...i, episodes, episodesFetchedAt: Date.now(), seenEpisodes: seed, details: status ? { ...i.details, airingStatus: status } : i.details });
          }),
        ),

      markEpisodes: (id, keys, seen) =>
        set((s) =>
          patchItem(s, id, (i) => {
            const now = new Set(i.seenEpisodes);
            for (const k of keys) {
              if (seen) now.add(k);
              else now.delete(k);
            }
            return syncEpisodeProgress({ ...i, seenEpisodes: [...now] });
          }),
        ),

      setProgress: (id, current, total) =>
        set((s) =>
          patchItem(s, id, (i) => {
            const unit = i.progress?.unit ?? CATEGORY_META[i.category].progressUnit ?? 'percent';
            const t = total ?? i.progress?.total;
            const value = Math.max(0, t ? Math.min(current, t) : current);
            let next: ShelfItem = { ...i, progress: { unit, current: value, total: t }, updatedAt: Date.now() };
            if (i.status === 'queue' && value > 0) next = withStatus(next, 'in_progress');
            if (t && value >= t && i.status !== 'completed') next = withStatus(next, 'completed');
            return next;
          }),
        ),

      setRating: (id, rating) => set((s) => patchItem(s, id, (i) => ({ ...i, rating, updatedAt: Date.now() }))),
      setNote: (id, note) => set((s) => patchItem(s, id, (i) => ({ ...i, note, updatedAt: Date.now() }))),
      setTags: (id, tags) =>
        set((s) =>
          patchItem(s, id, (i) => ({
            ...i,
            tags: Array.from(new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))),
            updatedAt: Date.now(),
          })),
        ),
      setTitleLang: (id, lang) => set((s) => patchItem(s, id, (i) => ({ ...i, titleLang: lang, updatedAt: Date.now() }))),
      setOwned: (id, owned, format) =>
        set((s) =>
          patchItem(s, id, (i) => ({ ...i, owned: owned || undefined, format: format ?? i.format, updatedAt: Date.now() })),
        ),
      setDetails: (id, details) =>
        set((s) =>
          patchItem(s, id, (i) => {
            const merged = { ...i.details, ...details };
            // Fill in a progress total once we learn it (e.g. page count).
            let progress = i.progress;
            if (progress && !progress.total) progress = { ...progress, total: defaultTotal({ ...i, details: merged }, progress.unit) };
            return { ...i, details: merged, progress, detailsFetchedAt: Date.now(), updatedAt: Date.now() };
          }),
        ),

      remove: (id) =>
        set((s) => {
          const { [id]: removed, ...items } = s.items;
          if (!removed) return s;
          const collections = { ...s.collections };
          for (const c of Object.values(collections)) {
            if (c.itemIds.includes(id)) collections[c.id] = { ...c, itemIds: c.itemIds.filter((x) => x !== id), updatedAt: Date.now() };
          }
          return { items, collections, pendingDeletes: [...s.pendingDeletes, { kind: 'item', id, at: Date.now() }] };
        }),

      enrich: (id, patch) =>
        set((s) =>
          patchItem(s, id, (item) => ({
            ...item,
            coverUrl: patch.replaceCover ? patch.coverUrl : item.coverUrl ?? patch.coverUrl,
            creator: item.creator ?? patch.creator,
            year: item.year ?? patch.year,
            titles: mergeTitles(item.titles, patch.titles),
            originalTitle: item.originalTitle ?? patch.originalTitle,
            enrichedAt: Date.now(),
            enrichVer: ENRICH_VERSION,
            updatedAt: Date.now(),
          })),
        ),

      importItems: (incoming, cols) => {
        const { items, collections, summary } = reducers.importItems(get(), incoming, cols);
        set({ items, collections });
        return summary;
      },

      createList: (name, description) => {
        const now = Date.now();
        const list: Collection = {
          id: uuid(),
          kind: 'list',
          name: name.trim(),
          description: description?.trim() || undefined,
          itemIds: [],
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ collections: { ...s.collections, [list.id]: list } }));
        return list;
      },
      updateList: (id, patch) => set((s) => patchList(s, id, (c) => ({ ...c, ...patch, updatedAt: Date.now() }))),
      deleteList: (id) =>
        set((s) => {
          const { [id]: gone, ...collections } = s.collections;
          if (!gone) return s;
          return { collections, pendingDeletes: [...s.pendingDeletes, { kind: 'collection', id, at: Date.now() }] };
        }),
      toggleInList: (listId, itemId) =>
        set((s) =>
          patchList(s, listId, (c) => ({
            ...c,
            itemIds: c.itemIds.includes(itemId) ? c.itemIds.filter((x) => x !== itemId) : [...c.itemIds, itemId],
            updatedAt: Date.now(),
          })),
        ),
      addToTop: (itemId) => {
        const item = get().items[itemId];
        if (!item) return false;
        const next = reducers.addToTop(get().collections, item);
        if (!next) return false;
        set({ collections: next });
        return true;
      },
      removeFromList: (listId, itemId) =>
        set((s) => patchList(s, listId, (c) => ({ ...c, itemIds: c.itemIds.filter((x) => x !== itemId), updatedAt: Date.now() }))),
      moveInList: (listId, itemId, delta) =>
        set((s) => patchList(s, listId, (c) => ({ ...c, itemIds: reducers.move(c.itemIds, itemId, delta), updatedAt: Date.now() }))),

      // Skipping empty batches matters: a no-op state change would re-trigger sync forever.
      applyRemote: (ri, rc, di, dc) =>
        set((s) => (ri.length || rc.length || di.length || dc.length ? reducers.applyRemote(s, ri, rc, di, dc) : s)),
      clearPendingDeletes: (upTo) => set((s) => ({ pendingDeletes: s.pendingDeletes.filter((d) => d.at > upTo) })),
      clearAll: () => set({ items: {}, collections: {}, pendingDeletes: [] }),
    }),
    {
      name: 'omnishelf-v1',
      version: 4,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items, collections: s.collections, pendingDeletes: s.pendingDeletes, ownerId: s.ownerId }),
      migrate: (persisted, version) => migrateShelf(persisted as LegacyState, version) as unknown as ShelfState,
    },
  ),
);

interface LegacyState {
  items?: Record<string, Omit<ShelfItem, 'status' | 'updatedAt'> & { status: string; updatedAt?: number }>;
  topLists?: Partial<Record<Category, string[]>>;
  collections?: Record<string, Collection>;
  pendingDeletes?: PendingDelete[];
}

/**
 * v1/v2 (want/done + topLists) → v3 (4 statuses + collections) → v4 (titles follow the
 * per-category setting: the language a search was typed in no longer pins an item's title).
 * Exported for tests.
 */
export function migrateShelf(old: LegacyState, version: number): Pick<ShelfState, 'items' | 'collections' | 'pendingDeletes'> {
  let state: Pick<ShelfState, 'items' | 'collections' | 'pendingDeletes'>;
  if (version >= 3) {
    state = { items: (old.items ?? {}) as Record<string, ShelfItem>, collections: old.collections ?? {}, pendingDeletes: old.pendingDeletes ?? [] };
  } else {
    const items: Record<string, ShelfItem> = {};
    for (const i of Object.values(old.items ?? {})) {
      const status: Status = i.status === 'done' ? 'completed' : i.status === 'want' ? 'queue' : (i.status as Status);
      items[i.id] = { ...i, status, updatedAt: i.updatedAt ?? i.finishedAt ?? i.addedAt };
    }
    const collections: Record<string, Collection> = {};
    const now = Date.now();
    for (const [cat, ids] of Object.entries(old.topLists ?? {}) as [Category, string[]][]) {
      if (!ids?.length) continue;
      const id = topListId(cat);
      collections[id] = { id, kind: 'top10', name: 'Top 10', category: cat, itemIds: ids.filter((x) => items[x]), createdAt: now, updatedAt: now };
    }
    state = { items, collections, pendingDeletes: [] };
  }
  if (version < 4) {
    const now = Date.now();
    for (const [id, item] of Object.entries(state.items)) {
      if (item.titleLang) state.items[id] = { ...item, titleLang: undefined, updatedAt: now };
    }
  }
  return state;
}

export const selectByStatus = (items: Record<string, ShelfItem>, status: Status, category?: Category) =>
  Object.values(items)
    .filter((i) => i.status === status && (!category || i.category === category))
    .sort((a, b) =>
      status === 'completed'
        ? (b.finishedAt ?? 0) - (a.finishedAt ?? 0)
        : status === 'in_progress'
          ? b.updatedAt - a.updatedAt
          : b.addedAt - a.addedAt,
    );

export const allTags = (items: Record<string, ShelfItem>) => {
  const counts = new Map<string, number>();
  for (const i of Object.values(items)) for (const t of i.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([tag, count]) => ({ tag, count }));
};
