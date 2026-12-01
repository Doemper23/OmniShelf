import { unzipSync, strFromU8 } from 'fflate';
import type { IncomingCollection, IncomingItem } from '@/store/shelf';
import { CATEGORIES, CATEGORY_META, Category, PHYSICAL_FORMATS, PhysicalFormat, STATUSES, Status } from '@/types';
import { parseCsvObjects } from './csv';
import { BACKUP_APP_ID } from './exporters';
import { ImportError } from './importError';
import { decodeText, parseGenericFile } from './generic';
import { looksLikeMolyXml, MOLY_FILE, parseMolyFiles } from './moly';

export type ImportSource = 'letterboxd' | 'goodreads' | 'omnishelf' | 'moly' | 'generic';

export interface ParsedImport {
  source: ImportSource;
  items: IncomingItem[];
  collections?: IncomingCollection[];
  /** Human-readable notes, e.g. rows that were skipped. */
  warnings: string[];
  /** A few titles from the file, so the preview can be sanity-checked. */
  sample?: string[];
  /** Which columns were recognised (generic imports). */
  columns?: string;
  /** What was read from a multi-file export, e.g. "readings 21 · copies 76". */
  files?: string;
}

export { ImportError };

const toTime = (s?: string): number | undefined => {
  if (!s) return undefined;
  // Goodreads uses "2023/04/15", Letterboxd "2023-04-15".
  const t = Date.parse(s.replace(/\//g, '-'));
  return Number.isFinite(t) ? t : undefined;
};
const toYear = (s?: string) => {
  const y = parseInt(s ?? '', 10);
  return Number.isFinite(y) && y > 0 ? y : undefined;
};
/** Goodreads wraps ISBNs as ="0140177396" to stop spreadsheets mangling them. */
const cleanIsbn = (s?: string) => (s ?? '').replace(/[^0-9X]/gi, '') || undefined;
const has = (headers: string[], ...names: string[]) => names.every((n) => headers.includes(n));

// ---------------- Letterboxd ----------------

/**
 * Letterboxd exports a ZIP with watchlist.csv, watched.csv, ratings.csv, diary.csv
 * (columns include Date, Name, Year, Letterboxd URI, and Rating on a 0.5–5 scale).
 * Files can also be imported one by one; the file name tells watchlist from watched.
 */
export function parseLetterboxdCsv(text: string, fileName: string): IncomingItem[] {
  const { headers, rows } = parseCsvObjects(text);
  if (!has(headers, 'Name')) return [];
  const isWatchlist = /watchlist/i.test(fileName);
  return rows
    .filter((r) => r.Name)
    .map((r) => {
      const status: Status = isWatchlist ? 'queue' : 'completed';
      const date = toTime(r['Watched Date'] || r.Date) ?? Date.now();
      const rating = r.Rating ? Math.max(1, Math.min(5, Math.round(parseFloat(r.Rating)))) : undefined;
      const uri = r['Letterboxd URI'];
      return {
        sourceKey: uri ? `letterboxd:${uri}` : `letterboxd:${r.Name}:${r.Year}`,
        category: 'movie' as Category,
        title: r.Name,
        year: toYear(r.Year),
        status,
        addedAt: date,
        finishedAt: status === 'completed' ? date : undefined,
        rating: Number.isFinite(rating) ? rating : undefined,
        importedFrom: 'letterboxd',
      };
    });
}

/** Moly.hu exports (XML files) and Letterboxd exports (CSV files) both arrive as ZIPs. */
function parseZip(bytes: Uint8Array): ParsedImport {
  const xml = unzipSync(bytes, { filter: (f) => MOLY_FILE.test(f.name) });
  const names = Object.keys(xml);
  if (names.length) {
    const ignored = ['profile', 'messages', 'votes', 'badges'].filter((n) => Object.keys(unzipSync(bytes, { filter: (f) => new RegExp(`(^|/)${n}\\.xml$`, 'i').test(f.name) })).length);
    return parseMolyFiles(names.map((n) => decodeText(xml[n])), ignored);
  }
  return parseLetterboxdZip(bytes);
}

export function parseLetterboxdZip(bytes: Uint8Array): ParsedImport {
  const files = unzipSync(bytes, { filter: (f) => /\.csv$/i.test(f.name) });
  // Order matters: later files upgrade earlier ones (watchlist < watched < diary < ratings).
  const order = ['watchlist.csv', 'watched.csv', 'diary.csv', 'ratings.csv'];
  const items: IncomingItem[] = [];
  for (const name of order) {
    // Root-level file (or inside a single wrapping folder if the user re-zipped it), not lists/likes/deleted.
    const key = Object.keys(files).find(
      (k) => k.toLowerCase().split('/').pop() === name && !/(^|\/)(lists|likes|deleted|orphaned)\//i.test(k),
    );
    if (key) items.push(...parseLetterboxdCsv(strFromU8(files[key]), name));
  }
  if (!items.length) throw new ImportError('This ZIP does not look like a Letterboxd export (no watchlist/watched CSV found).');
  return { source: 'letterboxd', items: collapse(items), warnings: [] };
}

// ---------------- Goodreads ----------------

const GOODREADS_SHELF: Record<string, Status> = {
  'to-read': 'queue',
  'currently-reading': 'in_progress',
  read: 'completed',
};
const DROPPED_SHELF = /^(dnf|did-not-finish|abandoned|dropped|gave-up)$/i;

/** Goodreads "Export Library" CSV: to-read → Queue, currently-reading → In progress, read → Completed, DNF → Dropped. */
export function parseGoodreadsCsv(text: string): ParsedImport {
  const { headers, rows } = parseCsvObjects(text);
  const warnings: string[] = [];
  const items: IncomingItem[] = [];
  let skipped = 0;
  for (const r of rows) {
    if (!r.Title) continue;
    const shelf = r['Exclusive Shelf'];
    const status: Status | undefined = GOODREADS_SHELF[shelf] ?? (DROPPED_SHELF.test(shelf) ? 'dropped' : undefined);
    if (!status) {
      skipped++; // other custom exclusive shelves
      continue;
    }
    const isbn = cleanIsbn(r.ISBN13) ?? cleanIsbn(r.ISBN);
    const added = toTime(r['Date Added']) ?? Date.now();
    const rating = parseInt(r['My Rating'] ?? '0', 10);
    const owned = parseInt(r['Owned Copies'] ?? '0', 10) > 0;
    const binding = (r.Binding ?? '').toLowerCase();
    // Series in Goodreads titles look like "The Fellowship of the Ring (The Lord of the Rings, #1)".
    const title = r.Title.replace(/\s*\([^)]*#\d+(\.\d+)?\)\s*$/, '');
    items.push({
      sourceKey: r['Book Id'] ? `goodreads:${r['Book Id']}` : `goodreads:${title}`,
      category: 'book',
      title,
      altTitle: title !== r.Title ? r.Title : undefined,
      creator: r.Author || undefined,
      year: toYear(r['Original Publication Year']) ?? toYear(r['Year Published']),
      coverUrl: isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false` : undefined,
      details: {
        pages: toYear(r['Number of Pages']),
        isbn,
        publisher: r.Publisher || undefined,
      },
      status,
      owned: owned || undefined,
      format: owned ? (binding.includes('hardcover') ? 'hardcover' : binding.includes('paperback') ? 'paperback' : undefined) : undefined,
      addedAt: added,
      startedAt: status === 'in_progress' ? added : undefined,
      finishedAt: status === 'completed' ? toTime(r['Date Read']) ?? added : undefined,
      tags: (r.Bookshelves ?? '')
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter((x) => x && !GOODREADS_SHELF[x] && !DROPPED_SHELF.test(x)),
      rating: rating > 0 ? rating : undefined,
      importedFrom: 'goodreads',
    });
  }
  if (!has(headers, 'Title', 'Exclusive Shelf')) throw new ImportError('This CSV does not look like a Goodreads export.');
  if (skipped) warnings.push(`${skipped} book(s) on other exclusive shelves were skipped.`);
  for (const i of items) if (!i.tags?.length) delete i.tags;
  return { source: 'goodreads', items, warnings };
}

// ---------------- OmniShelf ----------------

export function parseOmniShelfJson(text: string): ParsedImport {
  let data: {
    app?: string;
    version?: number;
    items?: (IncomingItem & { status: string })[];
    collections?: IncomingCollection[];
    /** v1/v2 backups. */
    topLists?: Partial<Record<Category, string[]>>;
  };
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError('The file is not valid JSON.');
  }
  if (data.app !== BACKUP_APP_ID || !Array.isArray(data.items)) throw new ImportError('This JSON is not an OmniShelf backup.');
  const items = data.items
    .filter((i) => i && i.title && CATEGORIES.includes(i.category))
    .map((i) => ({ ...i, status: legacyStatus(i.status) }));
  const collections: IncomingCollection[] = data.collections ?? [];
  for (const [category, itemIds] of Object.entries(data.topLists ?? {}) as [Category, string[]][]) {
    collections.push({ kind: 'top10', name: 'Top 10', category, itemIds });
  }
  return { source: 'omnishelf', items, collections, warnings: [] };
}

export function parseOmniShelfCsv(text: string): ParsedImport {
  const { rows } = parseCsvObjects(text);
  const items: IncomingItem[] = [];
  for (const r of rows) {
    const category = r.category as Category;
    if (!r.title || !CATEGORIES.includes(category)) continue;
    const titles: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) if (k.startsWith('title_') && v) titles[k.slice(6)] = v;
    items.push({
      sourceKey: r.source || `csv:${category}:${r.title}:${r.year}`,
      category,
      title: r.title,
      titles: Object.keys(titles).length ? titles : undefined,
      year: toYear(r.year),
      creator: r.creator || undefined,
      coverUrl: r.cover_url || undefined,
      status: legacyStatus(r.status),
      progress:
        r.progress && CATEGORY_META[category].progressUnit
          ? { current: parseInt(r.progress, 10) || 0, total: parseInt(r.progress_total, 10) || undefined, unit: CATEGORY_META[category].progressUnit! }
          : undefined,
      tags: r.tags ? r.tags.split(';').map((x) => x.trim()).filter(Boolean) : undefined,
      owned: r.owned === 'yes' || r.owned === 'true' || undefined,
      format: r.owned && r.format && (PHYSICAL_FORMATS[category] as readonly string[]).includes(r.format) ? (r.format as PhysicalFormat) : undefined,
      addedAt: toTime(r.added_at) ?? Date.now(),
      startedAt: toTime(r.started_at),
      finishedAt: toTime(r.finished_at),
      rating: r.rating ? parseInt(r.rating, 10) || undefined : undefined,
      note: r.note || undefined,
    });
  }
  return { source: 'omnishelf', items, warnings: [] };
}

/** Accepts current statuses and the v1/v2 "want"/"done". */
function legacyStatus(s?: string): Status {
  if (s === 'done') return 'completed';
  if (s && (STATUSES as readonly string[]).includes(s)) return s as Status;
  return 'queue';
}

// ---------------- Detection ----------------

/** Within one import, keep one entry per work, preferring the most informative row. */
function collapse(items: IncomingItem[]): IncomingItem[] {
  const map = new Map<string, IncomingItem>();
  for (const i of items) {
    const prev = map.get(i.sourceKey);
    map.set(
      i.sourceKey,
      prev
        ? {
            ...prev,
            status: prev.status === 'completed' || i.status === 'completed' ? 'completed' : prev.status,
            finishedAt: prev.finishedAt ?? i.finishedAt,
            rating: i.rating ?? prev.rating,
            addedAt: Math.min(prev.addedAt, i.addedAt),
          }
        : i,
    );
  }
  return [...map.values()];
}

/** Picks the right parser from the file name and content. */
export function parseImportFile(fileName: string, content: Uint8Array): ParsedImport {
  const name = fileName.toLowerCase();
  if (name.endsWith('.zip') || (content[0] === 0x50 && content[1] === 0x4b)) return parseZip(content);

  const text = decodeText(content);
  const trimmed = text.trimStart();
  if (trimmed.startsWith('<') && looksLikeMolyXml(text)) return parseMolyFiles([text]);
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return /"app"\s*:\s*"omnishelf"/.test(trimmed.slice(0, 200)) ? parseOmniShelfJson(text) : parseGenericFile(text, name);
  }

  const headerLine = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0];
  if (headerLine.includes('Exclusive Shelf')) return parseGoodreadsCsv(text);
  if (headerLine.includes('Letterboxd URI') || /^Date,Name,Year/.test(headerLine)) {
    return { source: 'letterboxd', items: collapse(parseLetterboxdCsv(text, name)), warnings: [] };
  }
  if (/(^|,)category(,|$)/.test(headerLine) && /(^|,)status(,|$)/.test(headerLine)) return parseOmniShelfCsv(text);
  // Anything else (Moly.hu, a spreadsheet export, XML…): recognise the columns by name.
  return parseGenericFile(text, name);
}
