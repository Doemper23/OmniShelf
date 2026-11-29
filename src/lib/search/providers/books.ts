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
}
interface OLResponse {
  docs?: OLDoc[];
}

const COMIC_SUBJECT = /comic|graphic novel|manga|bandes dessin/i;

/** Open Library: books, and also graphic novels/comics (detected by subject). No API key. */
export async function searchOpenLibrary(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const fields = 'key,title,author_name,first_publish_year,cover_i,edition_count,subject';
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
    } satisfies SearchResult;
  });
}
