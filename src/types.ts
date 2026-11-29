export const CATEGORIES = ['movie', 'tv', 'book', 'comic', 'album', 'anime'] as const;
export type Category = (typeof CATEGORIES)[number];

/** "want" = on the shelf, waiting to be consumed. "done" = finished. */
export type Status = 'want' | 'done';

export interface CategoryMeta {
  label: string;
  plural: string;
  /** Verb used for the "finished" state, e.g. "Watched". */
  doneVerb: string;
  /** Imperative used for the action, e.g. "Mark as watched". */
  doneAction: string;
  icon: string;
  /** Cover aspect ratio (width / height). Albums are square. */
  aspect: number;
  color: string;
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  movie: { label: 'Movie', plural: 'Movies', doneVerb: 'Watched', doneAction: 'Mark as watched', icon: '🎬', aspect: 2 / 3, color: '#C0583B' },
  tv: { label: 'TV series', plural: 'TV series', doneVerb: 'Watched', doneAction: 'Mark as watched', icon: '📺', aspect: 2 / 3, color: '#4F7CAC' },
  book: { label: 'Book', plural: 'Books', doneVerb: 'Read', doneAction: 'Mark as read', icon: '📖', aspect: 2 / 3, color: '#6A8F4E' },
  comic: { label: 'Comic', plural: 'Comics', doneVerb: 'Read', doneAction: 'Mark as read', icon: '💥', aspect: 2 / 3, color: '#C9A227' },
  album: { label: 'Album', plural: 'Albums', doneVerb: 'Listened', doneAction: 'Mark as listened', icon: '💿', aspect: 1, color: '#8E5DA8' },
  anime: { label: 'Anime', plural: 'Anime', doneVerb: 'Watched', doneAction: 'Mark as watched', icon: '🌸', aspect: 2 / 3, color: '#D46A8E' },
};

/** A candidate returned by search, before it is put on the shelf. */
export interface SearchResult {
  /** Stable key: `${provider}:${externalId}` */
  key: string;
  provider: string;
  externalId: string;
  category: Category;
  title: string;
  /** Title in the original language or the user's language, if different. */
  altTitle?: string;
  /** Title variants by language code (from Wikidata), e.g. { en: 'East of Eden', hu: 'Édentől keletre' }. */
  titles?: Record<string, string>;
  year?: number;
  creator?: string;
  coverUrl?: string;
  /** 0..1, provider-specific popularity hint used for ranking. */
  popularity?: number;
  /** 0..1, filled in by the ranker. */
  score?: number;
}

export interface ShelfItem {
  id: string;
  sourceKey: string;
  category: Category;
  title: string;
  altTitle?: string;
  /** Title variants by language code. */
  titles?: Record<string, string>;
  year?: number;
  creator?: string;
  coverUrl?: string;
  status: Status;
  addedAt: number;
  finishedAt?: number;
  /** 1..5 */
  rating?: number;
  note?: string;
  /** Where the item came from when imported, e.g. "letterboxd". */
  importedFrom?: string;
  /** Last time background enrichment (cover / title variants) ran for this item. */
  enrichedAt?: number;
}
