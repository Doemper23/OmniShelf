import { Category, SearchResult } from '@/types';
import { normalizeTitle, titleSimilarity } from '../../text';
import { fetchJson, q, yearOf } from '../http';

/**
 * Wikidata is used as a multilingual title resolver: its full-text search indexes
 * labels and aliases in every language, so "Édentől keletre" finds the entities for
 * "East of Eden" (novel, film, miniseries). We return their English labels so the
 * category providers can be queried with the canonical title, plus the entities
 * themselves as fallback results.
 *
 * "instance of" (P31) class IDs. Best-effort mapping; unknown classes are ignored.
 */
const CLASS_TO_CATEGORY: Record<string, Category> = {
  Q7725634: 'book', // literary work
  Q8261: 'book', // novel
  Q571: 'book', // book
  Q47461344: 'book', // written work
  Q1667921: 'book', // novel series
  Q277759: 'book', // book series
  Q11424: 'movie', // film
  Q24869: 'movie', // feature film
  Q202866: 'movie', // animated film
  Q506240: 'movie', // television film
  Q5398426: 'tv', // television series
  Q1259759: 'tv', // miniseries
  Q526877: 'tv', // web series
  Q1107: 'anime', // anime
  Q63952888: 'anime', // anime television series
  Q482994: 'album', // album
  Q208569: 'album', // studio album
  Q1004: 'comic', // comics
  Q14406742: 'comic', // comic book series
  Q725377: 'comic', // graphic novel
  Q21198342: 'comic', // manga series
  Q8274: 'comic', // manga
};

const API = 'https://www.wikidata.org/w/api.php';

interface SearchResponse {
  query?: { search?: { title: string }[] };
}
interface Claim {
  mainsnak?: { datavalue?: { value?: { id?: string; time?: string } | string } };
}
interface Entity {
  id: string;
  labels?: Record<string, { value: string }>;
  claims?: Record<string, Claim[]>;
}
interface EntitiesResponse {
  entities?: Record<string, Entity>;
}

export interface WikidataResolution {
  /** Canonical English titles that differ from the query, most relevant first. */
  englishTitles: string[];
  results: SearchResult[];
}

function claimIds(e: Entity, prop: string): string[] {
  return (e.claims?.[prop] ?? [])
    .map((c) => {
      const v = c.mainsnak?.datavalue?.value;
      return typeof v === 'object' ? v?.id : undefined;
    })
    .filter((x): x is string => !!x);
}

function claimYear(e: Entity): number | undefined {
  for (const prop of ['P577', 'P580', 'P571']) {
    const v = e.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
    if (typeof v === 'object' && v?.time) return yearOf(v.time.replace(/^\+/, ''));
  }
  return undefined;
}

/** The label (in any language) closest to what the user typed, e.g. "Édentől keletre". */
function matchedLabel(e: Entity, query: string): string | undefined {
  let best: { value: string; score: number } | undefined;
  for (const { value } of Object.values(e.labels ?? {})) {
    const score = titleSimilarity(query, value);
    if (score > 0.8 && (!best || score > best.score)) best = { value, score };
  }
  const en = e.labels?.en?.value;
  return best && (!en || normalizeTitle(best.value) !== normalizeTitle(en)) ? best.value : undefined;
}

export function categoryFromClasses(classIds: string[]): Category | undefined {
  for (const id of classIds) if (CLASS_TO_CATEGORY[id]) return CLASS_TO_CATEGORY[id];
  return undefined;
}

export async function resolveWithWikidata(
  query: string,
  userLang: string,
  signal?: AbortSignal,
): Promise<WikidataResolution> {
  const search = await fetchJson<SearchResponse>(
    `${API}?action=query&list=search&srsearch=${q(query)}&srnamespace=0&srlimit=10&format=json&origin=*`,
    { signal },
  );
  const ids = (search.query?.search ?? []).map((s) => s.title).filter((t) => /^Q\d+$/.test(t));
  if (!ids.length) return { englishTitles: [], results: [] };

  // All languages: the query may be in any of them, regardless of the device locale.
  const data = await fetchJson<EntitiesResponse>(
    `${API}?action=wbgetentities&ids=${ids.join('|')}&props=labels|claims&format=json&origin=*`,
    { signal },
  );

  const englishTitles: string[] = [];
  const results: SearchResult[] = [];
  for (const id of ids) {
    const e = data.entities?.[id];
    if (!e) continue;
    const category = categoryFromClasses(claimIds(e, 'P31'));
    if (!category) continue; // not a media work
    const en = e.labels?.en?.value;
    const local = matchedLabel(e, query) ?? (userLang !== 'en' ? e.labels?.[userLang]?.value : undefined);
    const title = en ?? local;
    if (!title) continue;
    if (en && !englishTitles.includes(en)) englishTitles.push(en);
    results.push({
      key: `wikidata:${id}`,
      provider: 'wikidata',
      externalId: id,
      category,
      title,
      altTitle: local && local !== title ? local : undefined,
      year: claimYear(e),
      popularity: 0.3,
    });
  }
  return { englishTitles, results };
}
