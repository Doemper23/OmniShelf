import type { IncomingItem } from '@/store/shelf';
import { Status } from '@/types';
import { normalizeTitle } from '../text';
import { parseXml, textOf, XNode } from './generic';
import { ImportError } from './importError';
import type { ParsedImport } from './importers';

/**
 * Moly.hu export: a ZIP of XML files. Only the book-related ones are read:
 *   readings.xml  <reading>  book ("Szerző: Cím"), start_time, end_time, earlier, stopped, publisher, pages, …
 *   reviews.xml   <review>   book, rating (1–10), review
 *   copies.xml    <copy>     book  (physical copies you own)
 *   wishes.xml    <wish>     book  (wishlist)
 *   shelves.xml   <shelf>    title, books
 * Profile, messages, votes and badges are never opened.
 */
export const MOLY_FILE = /(^|\/)(readings|reviews|copies|wishes|shelves)\.xml$/i;
export const looksLikeMolyXml = (text: string) => /<(reading|review|copy|wish|shelf)>/.test(text.slice(0, 4000));

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sze', 'okt', 'nov', 'dec'];
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** "2013. június  2., 08:11" → timestamp (no time zone given; treated as UTC). */
export function parseMolyDate(s?: string): number | undefined {
  const m = s?.match(/(\d{4})\.\s*([^\s\d.,]+)\s+(\d{1,2})\.(?:[,\s]+(\d{1,2}):(\d{2}))?/);
  if (!m) return undefined;
  const month = MONTHS.indexOf(plain(m[2]).slice(0, 3));
  return month < 0 ? undefined : Date.UTC(+m[1], month, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
}

/** Moly writes "Author: Title". Without a colon the whole text is the title. */
export function splitBook(s: string): { creator?: string; title: string } {
  const t = s.trim();
  const i = t.indexOf(': ');
  if (i > 0 && i <= 70 && t.slice(i + 2).trim()) return { creator: t.slice(0, i).trim(), title: t.slice(i + 2).trim() };
  return { title: t };
}

/** Moly rates 1–10; our scale is 1–5 stars. */
export function molyRating(s?: string): number | undefined {
  const n = parseFloat((s ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.max(1, Math.min(5, Math.round(n > 5 ? n / 2 : n)));
}

const RANK: Record<Status, number> = { queue: 0, dropped: 1, in_progress: 2, completed: 3 };

interface Acc {
  raw: string;
  added: number[];
  started: number[];
  finished: number[];
  statuses: Status[];
  rating?: { value: number; at: number };
  notes: string[];
  owned: boolean;
  tags: Set<string>;
  publisher?: string;
  pages?: number;
  year?: number;
}

const child = (n: XNode, name: string) => {
  const c = n.children.find((x) => x.name === name);
  return c ? textOf(c).trim() : '';
};
const num = (s: string) => {
  const n = parseInt(s.replace(/\D/g, ''), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function parseMolyFiles(xmls: string[], ignored: string[] = []): ParsedImport {
  const books = new Map<string, Acc>();
  const get = (raw: string): Acc => {
    const key = normalizeTitle(raw);
    let a = books.get(key);
    if (!a) {
      a = { raw, added: [], started: [], finished: [], statuses: [], notes: [], owned: false, tags: new Set() };
      books.set(key, a);
    }
    return a;
  };
  const counts = { readings: 0, reviews: 0, copies: 0, wishes: 0, shelves: 0 };
  const note = (a: Acc, s: string) => s && !a.notes.includes(s) && a.notes.push(s);

  for (const xml of xmls) {
    const top = parseXml(xml).children[0];
    for (const rec of top?.children ?? []) {
      const book = child(rec, 'book');
      const created = parseMolyDate(child(rec, 'created_at'));
      if (rec.name === 'shelf') {
        counts.shelves++;
        const title = child(rec, 'title').toLowerCase();
        const list = rec.children.find((c) => c.name === 'books');
        for (const b of list?.children ?? []) if (title && textOf(b)) get(textOf(b)).tags.add(title);
        continue;
      }
      if (!book) continue;
      const a = get(book);
      if (created) a.added.push(created);
      if (rec.name === 'reading') {
        counts.readings++;
        const start = parseMolyDate(child(rec, 'start_time'));
        const end = parseMolyDate(child(rec, 'end_time'));
        const stopped = child(rec, 'stopped') === 'true';
        const earlier = child(rec, 'earlier') === 'true';
        const status: Status = stopped ? 'dropped' : end || earlier ? 'completed' : 'in_progress';
        a.statuses.push(status);
        if (start) a.started.push(start);
        if (end && status === 'completed') a.finished.push(end);
        a.publisher ||= child(rec, 'publisher') || undefined;
        a.pages ||= num(child(rec, 'pages'));
        a.year ||= num(child(rec, 'year_of_publication'));
        note(a, child(rec, 'note'));
      } else if (rec.name === 'review') {
        counts.reviews++;
        const value = molyRating(child(rec, 'rating'));
        if (value && (!a.rating || (created ?? 0) >= a.rating.at)) a.rating = { value, at: created ?? 0 };
        note(a, child(rec, 'review'));
      } else if (rec.name === 'copy') {
        counts.copies++;
        a.owned = true;
        note(a, child(rec, 'note'));
      } else if (rec.name === 'wish') {
        counts.wishes++;
        note(a, child(rec, 'note'));
      }
    }
  }

  const now = Date.now();
  const items: IncomingItem[] = [];
  for (const a of books.values()) {
    const { creator, title } = splitBook(a.raw);
    // The furthest reading wins ("read" beats "dropped"); a rating without a reading means it was read.
    const status = a.statuses.reduce<Status | undefined>((best, s) => (best === undefined || RANK[s] > RANK[best] ? s : best), undefined) ?? (a.rating ? 'completed' : 'queue');
    const added = a.added.length ? Math.min(...a.added) : now;
    const started = a.started.length ? Math.min(...a.started) : undefined;
    items.push({
      sourceKey: `moly:${normalizeTitle(a.raw)}`,
      category: 'book',
      title,
      // Moly is a Hungarian site: its titles are the Hungarian editions' titles.
      titles: { hu: title },
      creator,
      year: a.year,
      details: a.publisher || a.pages ? { publisher: a.publisher, pages: a.pages } : undefined,
      status,
      rating: a.rating?.value,
      note: a.notes.join('\n') || undefined,
      tags: a.tags.size ? [...a.tags] : undefined,
      owned: a.owned || undefined,
      addedAt: added,
      startedAt: status === 'in_progress' || status === 'completed' ? started ?? added : undefined,
      finishedAt: status === 'completed' ? (a.finished.length ? Math.max(...a.finished) : added) : undefined,
      importedFrom: 'moly',
    });
  }
  if (!items.length) throw new ImportError('No readings, reviews, copies or wishes found in this Moly export.');

  const read = Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(' · ');
  return {
    source: 'moly',
    items,
    warnings: ignored.length ? [`Not read (private): ${ignored.join(', ')}.`] : [],
    sample: items.slice(0, 3).map((i) => [i.title, i.creator].filter(Boolean).join(' — ')),
    files: read,
  };
}
