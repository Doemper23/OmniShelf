import { SearchResult } from '@/types';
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
