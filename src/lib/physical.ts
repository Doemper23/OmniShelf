import { Category, PHYSICAL_FORMATS, PhysicalFormat, ShelfItem } from '@/types';

/**
 * Generates the physical shelf from item metadata: every owned item becomes a spine
 * whose real-world size comes from its format (and page count for books), and whose
 * colours/labels are derived deterministically from the item, so the same library
 * always produces the same shelf.
 */

export const DEFAULT_FORMAT: Record<Category, PhysicalFormat> = {
  book: 'hardcover',
  comic: 'tpb',
  movie: 'bluray',
  tv: 'bluray',
  anime: 'bluray',
  game: 'disc',
  album: 'vinyl',
};

export const formatsFor = (c: Category): readonly PhysicalFormat[] => PHYSICAL_FORMATS[c];
export const formatOf = (item: Pick<ShelfItem, 'category' | 'format'>): PhysicalFormat =>
  item.format && (formatsFor(item.category) as readonly string[]).includes(item.format) ? item.format : DEFAULT_FORMAT[item.category];

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface PhysicalSize {
  /** Spine height in millimetres. */
  heightMm: number;
  /** Spine thickness in millimetres. */
  thicknessMm: number;
  /** Front face aspect (width / height), used when the item is picked up. */
  frontAspect: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Real-world dimensions of the object, from its format and metadata. */
export function physicalSize(item: Pick<ShelfItem, 'id' | 'category' | 'format' | 'details'>): PhysicalSize {
  const f = formatOf(item);
  const pages = item.details?.pages;
  // Unknown page counts still vary a little per title, so a shelf of novels isn't uniform.
  const guessPages = 260 + (hash(item.id) % 260);
  switch (f) {
    case 'hardcover':
      return item.category === 'comic'
        ? { heightMm: 285, thicknessMm: 24, frontAspect: 0.68 }
        : { heightMm: 235 + (hash(item.id) % 12), thicknessMm: clamp((pages ?? guessPages) * 0.075 + 6, 16, 72), frontAspect: 0.66 };
    case 'paperback':
      return { heightMm: 197 + (hash(item.id) % 8), thicknessMm: clamp((pages ?? guessPages) * 0.065 + 1, 9, 56), frontAspect: 0.65 };
    case 'issue':
      return { heightMm: 260, thicknessMm: 4, frontAspect: 0.65 };
    case 'tpb':
      return { heightMm: 260, thicknessMm: 12 + (hash(item.id) % 10), frontAspect: 0.65 };
    case 'bluray':
    case 'uhd': {
      const seasons = item.category === 'tv' ? clamp(item.details?.seasons ?? 1, 1, 5) : 1;
      return { heightMm: 170, thicknessMm: 13 + (seasons - 1) * 9, frontAspect: 135 / 170 };
    }
    case 'dvd':
      return { heightMm: 190, thicknessMm: 14, frontAspect: 135 / 190 };
    case 'disc':
      return { heightMm: 170, thicknessMm: 14, frontAspect: 135 / 170 };
    case 'cartridge':
      return { heightMm: 170, thicknessMm: 11, frontAspect: 105 / 170 };
    case 'vinyl':
      return { heightMm: 315, thicknessMm: 5, frontAspect: 1 };
    case 'cd':
      return { heightMm: 125, thicknessMm: 10, frontAspect: 142 / 125 };
    case 'cassette':
      return { heightMm: 109, thicknessMm: 17, frontAspect: 70 / 109 };
  }
}

export interface SpineStyle {
  bg: string;
  fg: string;
  /** Optional header band (cases have one), with a small format label. */
  band?: { color: string; text: string; fg: string };
  /** Vinyl sleeves and CD cases read better with a hairline edge. */
  edge?: string;
  /** Used for "sort by colour". */
  hue: number;
}

const FORMAT_LABEL: Record<PhysicalFormat, string> = {
  hardcover: '',
  paperback: '',
  issue: '',
  tpb: '',
  bluray: 'BLU-RAY',
  uhd: '4K UHD',
  dvd: 'DVD',
  disc: 'GAME',
  cartridge: 'GAME',
  vinyl: '',
  cd: '',
  cassette: '',
};

/** Deterministic, tasteful spine colours per item and format. */
export function spineStyle(item: Pick<ShelfItem, 'id' | 'title' | 'category' | 'format'>): SpineStyle {
  const h = hash(item.title + item.id);
  const hue = h % 360;
  const f = formatOf(item);
  // A curated, slightly desaturated range reads as "designed" rather than random.
  const sat = 38 + ((h >> 9) % 32);
  const light = 30 + ((h >> 15) % 36);
  const bg = `hsl(${hue}, ${sat}%, ${light}%)`;
  const fg = light > 52 ? 'rgba(15,15,20,0.9)' : 'rgba(255,255,255,0.92)';
  switch (f) {
    case 'bluray':
      return { bg, fg, hue, band: { color: '#1C5FC9', text: FORMAT_LABEL[f], fg: '#fff' } };
    case 'uhd':
      return { bg: '#111114', fg: '#f2f2f2', hue, band: { color: '#000', text: FORMAT_LABEL[f], fg: '#fff' } };
    case 'dvd':
      return { bg, fg, hue, band: { color: '#18181b', text: FORMAT_LABEL[f], fg: '#fff' } };
    case 'disc':
    case 'cartridge':
      return { bg, fg, hue, band: { color: f === 'cartridge' ? '#D3312F' : '#2D2D33', text: FORMAT_LABEL[f], fg: '#fff' } };
    case 'cd':
      return { bg: 'rgba(235,238,242,0.92)', fg: 'rgba(20,20,25,0.85)', hue, edge: 'rgba(0,0,0,0.18)' };
    case 'vinyl':
      return { bg, fg, hue, edge: 'rgba(0,0,0,0.25)' };
    case 'cassette':
      return { bg: `hsl(${hue}, 20%, 85%)`, fg: 'rgba(20,20,25,0.85)', hue, edge: 'rgba(0,0,0,0.2)' };
    default:
      return { bg, fg, hue };
  }
}

export type ShelfSort = 'category' | 'creator' | 'title' | 'color';

export function sortForShelf(items: ShelfItem[], sort: ShelfSort, label: (i: ShelfItem) => string): ShelfItem[] {
  const by = (fn: (i: ShelfItem) => string | number) => (a: ShelfItem, b: ShelfItem) => {
    const x = fn(a);
    const y = fn(b);
    return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
  };
  const order: Category[] = ['book', 'comic', 'album', 'movie', 'tv', 'anime', 'game'];
  const copy = [...items];
  switch (sort) {
    case 'category':
      return copy.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || by((i) => i.creator ?? '')(a, b) || by(label)(a, b));
    case 'creator':
      return copy.sort((a, b) => by((i) => i.creator ?? '~')(a, b) || by((i) => i.year ?? 0)(a, b));
    case 'title':
      return copy.sort(by(label));
    case 'color':
      return copy.sort(by((i) => spineStyle(i).hue));
  }
}

export interface PlacedSpine {
  item: ShelfItem;
  width: number;
  height: number;
}

/**
 * Packs spines left-to-right into shelf rows of a given width (px), keeping order.
 * `pxPerMm` scales real sizes to the screen.
 */
export function packShelf(items: ShelfItem[], rowWidth: number, pxPerMm: number, gap = 1): PlacedSpine[][] {
  const rows: PlacedSpine[][] = [];
  let row: PlacedSpine[] = [];
  let used = 0;
  for (const item of items) {
    const { heightMm, thicknessMm } = physicalSize(item);
    const s = { item, width: Math.max(5, Math.round(thicknessMm * pxPerMm)), height: Math.round(heightMm * pxPerMm) };
    if (row.length && used + gap + s.width > rowWidth) {
      rows.push(row);
      row = [];
      used = 0;
    }
    used += (row.length ? gap : 0) + s.width;
    row.push(s);
  }
  if (row.length) rows.push(row);
  return rows;
}
