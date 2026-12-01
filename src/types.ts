/**
 * Unified Media Entity model. Every external catalogue (TMDB, IGDB, Open Library,
 * AniList, MusicBrainz, …) is mapped into these shapes, so the rest of the app never
 * sees provider-specific structures.
 */

/** Display order of categories (search tabs, library filters, stats). */
export const CATEGORIES = ['movie', 'tv', 'book', 'comic', 'game', 'album', 'anime'] as const;
export type Category = (typeof CATEGORIES)[number];

export const STATUSES = ['queue', 'in_progress', 'completed', 'dropped'] as const;
export type Status = (typeof STATUSES)[number];

/**
 * Statuses that make sense per category: a film or an album is either still to come or done,
 * it is never "in progress" or "dropped". The stored model keeps all four, so sync and imports
 * are unaffected; the interface only offers these.
 */
export function statusesFor(category: Category): readonly Status[] {
  return category === 'movie' || category === 'album' ? ['queue', 'completed'] : STATUSES;
}

export type ProgressUnit = 'episode' | 'page' | 'issue' | 'chapter' | 'percent';

/** Physical formats someone can own, per category (drives the generated shelf). */
export const PHYSICAL_FORMATS = {
  book: ['hardcover', 'paperback'],
  comic: ['issue', 'tpb', 'hardcover'],
  movie: ['bluray', 'uhd', 'dvd'],
  tv: ['bluray', 'uhd', 'dvd'],
  anime: ['bluray', 'dvd'],
  game: ['disc', 'cartridge'],
  album: ['vinyl', 'cd', 'cassette'],
} as const satisfies Record<string, readonly string[]>;
export type PhysicalFormat = (typeof PHYSICAL_FORMATS)[keyof typeof PHYSICAL_FORMATS][number];

export interface CategoryMeta {
  /** Ionicons glyph name. */
  icon: string;
  /** Cover aspect ratio (width / height). Albums are square, games/films posters 2:3. */
  aspect: number;
  /** Accent used for small category markers (dots, chips). */
  color: string;
  /** Unit used for progress tracking while "in progress", if any. */
  progressUnit?: ProgressUnit;
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  movie: { icon: 'film-outline', aspect: 2 / 3, color: '#F26D6D' },
  tv: { icon: 'tv-outline', aspect: 2 / 3, color: '#5EA8FF', progressUnit: 'episode' },
  book: { icon: 'book-outline', aspect: 2 / 3, color: '#5ED39A', progressUnit: 'page' },
  comic: { icon: 'flash-outline', aspect: 2 / 3, color: '#FFC24B', progressUnit: 'issue' },
  game: { icon: 'game-controller-outline', aspect: 3 / 4, color: '#B58CFF', progressUnit: 'percent' },
  album: { icon: 'disc-outline', aspect: 1, color: '#FF8FCB' },
  anime: { icon: 'sparkles-outline', aspect: 2 / 3, color: '#4FD6E0', progressUnit: 'episode' },
};

/** Rich, category-specific metadata. Every field is optional: providers fill what they know. */
export interface MediaDetails {
  synopsis?: string;
  genres?: string[];
  /** Film/episode runtime in minutes. */
  runtimeMinutes?: number;
  /** Books. */
  pages?: number;
  isbn?: string;
  publisher?: string;
  /** Comics. */
  issueNumber?: string;
  writers?: string[];
  artists?: string[];
  /** Series / anime. */
  seasons?: number;
  episodes?: number;
  airingStatus?: string;
  /** Comics/manga. */
  chapters?: number;
  volumes?: number;
  /** Games. */
  platforms?: string[];
  developer?: string;
  /** Albums. */
  tracklist?: { title: string; lengthSeconds?: number }[];
  /** Link to the source page. */
  url?: string;
}

/** A candidate returned by search, before it is saved. */
export interface SearchResult {
  /** Stable key: `${provider}:${externalId}` */
  key: string;
  provider: string;
  externalId: string;
  category: Category;
  title: string;
  /** Title in the original language or the user's language, if different. */
  altTitle?: string;
  /** Title in the work's original language (e.g. the Japanese or English title of a film). */
  originalTitle?: string;
  /** Title variants by language code (from Wikidata), e.g. { en: 'East of Eden', hu: 'Édentől keletre' }. */
  titles?: Record<string, string>;
  /** Language of the title the user searched with; shown in preference to the global setting. */
  titleLang?: string;
  year?: number;
  creator?: string;
  coverUrl?: string;
  /** Metadata the search response already contained (saves a details request). */
  details?: MediaDetails;
  /** 0..1, provider-specific popularity hint used for ranking. */
  popularity?: number;
  /** 0..1, filled in by the ranker. */
  score?: number;
}

/** One episode of a series (catalogue data, cached on the item). */
export interface Episode {
  season: number;
  number: number;
  name?: string;
  /** Air date, YYYY-MM-DD. */
  air?: string;
}

export interface Progress {
  current: number;
  total?: number;
  unit: ProgressUnit;
}

export interface ShelfItem {
  /** Client-generated UUID, also the primary key in the cloud. */
  id: string;
  sourceKey: string;
  category: Category;
  title: string;
  altTitle?: string;
  originalTitle?: string;
  titles?: Record<string, string>;
  /** Manual per-item display language (chosen on the item screen); beats the per-category setting. */
  titleLang?: string;
  year?: number;
  creator?: string;
  coverUrl?: string;
  /** The cover was chosen by the user: automatic lookups never replace it. */
  coverManual?: boolean;
  /** The user checked (or skipped) the automatic match in the review list. */
  reviewDone?: boolean;
  details?: MediaDetails;
  detailsFetchedAt?: number;
  /** Series: the episode list and which episodes have been watched (keys "season:number"). */
  episodes?: Episode[];
  episodesFetchedAt?: number;
  seenEpisodes?: string[];

  status: Status;
  progress?: Progress;
  /** 1..5 (stored as number to allow half stars later). Allowed in every status. */
  rating?: number;
  note?: string;
  tags?: string[];

  addedAt: number;
  startedAt?: number;
  finishedAt?: number;
  /** Last local modification; drives sync conflict resolution (last writer wins). */
  updatedAt: number;

  /** The user owns a physical copy. */
  owned?: boolean;
  /** Physical format of the owned copy (defaults per category). */
  format?: PhysicalFormat;

  /** Where the item came from when imported, e.g. "letterboxd". */
  importedFrom?: string;
  /** Last time background enrichment (cover / title variants) ran for this item. */
  enrichedAt?: number;
  /** Version of the enrichment logic that last ran; bumping it re-runs items that found nothing. */
  enrichVer?: number;
}

export type CollectionKind = 'list' | 'top10';

/** A user collection. Custom lists mix categories; Top 10s are ranked, single-category. */
export interface Collection {
  id: string;
  kind: CollectionKind;
  name: string;
  description?: string;
  /** For top10 lists. */
  category?: Category;
  /** Ordered. */
  itemIds: string[];
  createdAt: number;
  updatedAt: number;
}
