import { SearchResult } from '@/types';
import { normalizeTitle, titleSimilarity } from '../../text';
import { fetchJson, q } from '../http';

interface OLDoc {
  key: string; // "/works/OL123W"
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  edition_count?: number;
  subject?: string[];
  number_of_pages_median?: number;
  isbn?: string[];
  publisher?: string[];
}
interface OLResponse {
  docs?: OLDoc[];
}

const COMIC_SUBJECT = /comic|graphic novel|manga|bandes dessin/i;

/** Open Library: books, and also graphic novels/comics (detected by subject). No API key. */
export async function searchOpenLibrary(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const fields = 'key,title,author_name,first_publish_year,cover_i,edition_count,subject,number_of_pages_median,isbn,publisher';
  const data = await fetchJson<OLResponse>(
    `https://openlibrary.org/search.json?q=${q(query)}&fields=${fields}&limit=8`,
    { signal },
  );
  return (data.docs ?? []).map((d) => {
    const isComic = (d.subject ?? []).slice(0, 30).some((s) => COMIC_SUBJECT.test(s));
    return {
      key: `openlibrary:${d.key}`,
      provider: 'openlibrary',
      externalId: d.key,
      category: isComic ? 'comic' : 'book',
      title: d.title,
      year: d.first_publish_year,
      creator: d.author_name?.[0],
      coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
      popularity: Math.min(1, Math.log10((d.edition_count ?? 1) + 1) / 3),
      details: {
        pages: d.number_of_pages_median,
        isbn: d.isbn?.find((x) => x.length === 13) ?? d.isbn?.[0],
        publisher: d.publisher?.[0],
        genres: d.subject?.filter((s) => s.length < 30 && !/^(fiction|accessible book|protected daisy|in library)/i.test(s)).slice(0, 4),
        url: `https://openlibrary.org${d.key}`,
      },
    } satisfies SearchResult;
  });
}

const tokens = (s: string) =>
  normalizeTitle(s)
    .split(' ')
    .filter((w) => w.length >= 3);

/** Same person, whatever the name order ("Kertész Imre" / "Imre Kertész" / "Kertész, Imre"). */
export function sameAuthor(a: string, b: string): boolean {
  const tb = new Set(tokens(b));
  return tokens(a).some((w) => tb.has(w));
}

/**
 * Picks the Open Library work that is this book. Title variants in every known language are
 * compared, because the library entry may be a translation (e.g. a Hungarian title) while Open
 * Library lists the work under its original one. With a known author, a looser title match is
 * accepted; without one the title must be near-identical.
 */
export function pickBookMatch(
  docs: SearchResult[],
  titles: string[],
  creator?: string,
): SearchResult | undefined {
  let best: { r: SearchResult; s: number } | undefined;
  for (const r of docs) {
    if (r.category === 'album' || !r.coverUrl) continue;
    const s = Math.max(0, ...titles.map((t) => titleSimilarity(t, r.title)));
    const authorOk = !!creator && !!r.creator && sameAuthor(creator, r.creator);
    const ok = creator ? (authorOk && s >= 0.6) || s >= 0.95 : s >= 0.9;
    if (ok && (!best || s > best.s)) best = { r, s };
  }
  return best?.r;
}

async function searchOpenLibraryBy(params: Record<string, string>, signal?: AbortSignal): Promise<SearchResult[]> {
  const fields = 'key,title,author_name,first_publish_year,cover_i,edition_count,subject,isbn,publisher';
  const qs = Object.entries(params)
    .map(([k, v]) => `${k}=${q(v)}`)
    .join('&');
  const data = await fetchJson<OLResponse>(`https://openlibrary.org/search.json?${qs}&fields=${fields}&limit=8`, { signal });
  return (data.docs ?? []).map((d) => ({
    key: `openlibrary:${d.key}`,
    provider: 'openlibrary',
    externalId: d.key,
    category: 'book',
    title: d.title,
    year: d.first_publish_year,
    creator: d.author_name?.[0],
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
  }));
}

/**
 * Cover for a book or graphic novel from Open Library: first by ISBN (exact), then by
 * title + author for each known title variant (English / original before local ones).
 * The cover may be of an English or original-language edition: any cover beats none.
 */
export async function findBookCover(
  item: { title: string; creator?: string; isbn?: string },
  titles: string[],
  signal?: AbortSignal,
): Promise<SearchResult | undefined> {
  if (item.isbn) {
    const hit = (await searchOpenLibraryBy({ q: `isbn:${item.isbn}` }, signal).catch(() => [])).find((r) => r.coverUrl);
    if (hit) return hit;
  }
  for (const title of titles.slice(0, 4)) {
    const params: Record<string, string> = { title };
    if (item.creator) params.author = item.creator;
    const hit = pickBookMatch(await searchOpenLibraryBy(params, signal), titles, item.creator);
    if (hit) return hit;
  }
  return undefined;
}

interface GBooksResponse {
  items?: { volumeInfo?: { title?: string; authors?: string[]; publishedDate?: string; imageLinks?: { thumbnail?: string; smallThumbnail?: string } } }[];
}

/**
 * Google Books as the last resort. It knows local editions (a Hungarian title + author finds the
 * Hungarian cover directly), which Open Library often does not.
 * Unofficial/non-commercial-use fallback: review its terms before monetising (see README).
 */
export async function findGoogleBooksCover(
  item: { title: string; creator?: string },
  titles: string[],
  signal?: AbortSignal,
): Promise<SearchResult | undefined> {
  for (const title of titles.slice(0, 3)) {
    const query = `intitle:${title}${item.creator ? ` inauthor:${item.creator}` : ''}`;
    const data = await fetchJson<GBooksResponse>(
      `https://www.googleapis.com/books/v1/volumes?q=${q(query)}&maxResults=6&printType=books&fields=items(volumeInfo(title,authors,publishedDate,imageLinks))`,
      { signal },
    );
    const docs: SearchResult[] = (data.items ?? []).flatMap((it) => {
      const v = it.volumeInfo;
      const img = v?.imageLinks?.thumbnail ?? v?.imageLinks?.smallThumbnail;
      if (!v?.title || !img) return [];
      return [
        {
          key: `gbooks:${v.title}`,
          provider: 'gbooks',
          externalId: v.title,
          category: 'book' as const,
          title: v.title,
          creator: v.authors?.[0],
          // The thumbnail link is http and curled; https + flat is cleaner and cacheable.
          coverUrl: img.replace(/^http:/, 'https:').replace('&edge=curl', ''),
        },
      ];
    });
    const hit = pickBookMatch(docs, titles, item.creator);
    if (hit) return hit;
  }
  return undefined;
}

/**
 * Every cover Open Library has for this book under any known title (and its ISBN), for the user to choose from.
 * Different editions have different covers: the picker lets the user take the one that matches their copy.
 */
export async function listBookCovers(
  item: { creator?: string; isbn?: string },
  titles: string[],
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  const found = new Map<string, SearchResult>();
  const add = (docs: SearchResult[]) => docs.forEach((d) => d.coverUrl && !found.has(d.coverUrl) && found.set(d.coverUrl, d));
  if (item.isbn) add(await searchOpenLibraryBy({ q: `isbn:${item.isbn}` }, signal).catch(() => []));
  for (const title of titles.slice(0, 4)) {
    // With the author first (precise), then by title alone (finds translations filed without the author).
    if (item.creator) add(await searchOpenLibraryBy({ title, author: item.creator }, signal).catch(() => []));
    add(await searchOpenLibraryBy({ title }, signal).catch(() => []));
    if (found.size >= 12) break;
  }
  return [...found.values()].slice(0, 12);
}
