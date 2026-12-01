import { Category, SearchResult } from '@/types';
import { TITLE_LANGUAGE_CODES, TitleMap } from '../../languages';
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
  Q7889: 'game', // video game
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
  mainsnak?: { datavalue?: { value?: { id?: string; time?: string; text?: string; language?: string } | string } };
}
interface Entity {
  id: string;
  labels?: Record<string, { value: string }>;
  claims?: Record<string, Claim[]>;
}
interface EntitiesResponse {
  entities?: Record<string, Entity>;
}

/**
 * CirrusSearch filter limiting full-text search to the media classes above, so that a
 * title that is also a common word ("Alapítvány" = foundation) is not crowded out by
 * organisations, places or people.
 */
export const WORKS_FILTER = `haswbstatement:${Object.keys(CLASS_TO_CATEGORY).map((c) => `P31=${c}`).join('|')}`;

async function searchWorks(text: string, limit: number, signal?: AbortSignal): Promise<string[]> {
  const run = async (srsearch: string) => {
    const r = await fetchJson<SearchResponse>(
      `${API}?action=query&list=search&srsearch=${q(srsearch)}&srnamespace=0&srlimit=${limit}&format=json&origin=*`,
      { signal },
    );
    return (r.query?.search ?? []).map((s) => s.title).filter((t) => /^Q\d+$/.test(t));
  };
  const ids = await run(`${text} ${WORKS_FILTER}`);
  // Very new entries may not be indexed with statements yet: fall back to a plain search.
  return ids.length ? ids : run(text);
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
function matchedLabel(e: Entity, query: string): { lang: string; value: string } | undefined {
  let best: { lang: string; value: string; score: number } | undefined;
  for (const [lang, { value }] of Object.entries(e.labels ?? {})) {
    const score = titleSimilarity(query, value);
    if (score > 0.8 && (!best || score > best.score)) best = { lang, value, score };
  }
  const en = e.labels?.en?.value;
  return best && (!en || normalizeTitle(best.value) !== normalizeTitle(en)) ? best : undefined;
}

/** "Title" claim (P1476): the work's title in its original language. */
export function originalTitleOf(e: Entity): string | undefined {
  for (const c of e.claims?.P1476 ?? []) {
    const v = c.mainsnak?.datavalue?.value;
    if (typeof v === 'object' && v?.text) return v.text;
  }
  return undefined;
}

/** Labels in the languages we keep (plus any extra ones), as a compact lang -> title map. */
export function pickTitles(e: Entity, extraLangs: string[] = []): TitleMap {
  const out: TitleMap = {};
  for (const lang of new Set([...TITLE_LANGUAGE_CODES, ...extraLangs])) {
    const v = e.labels?.[lang]?.value;
    if (v) out[lang] = v;
  }
  return out;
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
  const ids = await searchWorks(query, 10, signal);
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
    const matched = matchedLabel(e, query);
    const local = matched?.value ?? (userLang !== 'en' ? e.labels?.[userLang]?.value : undefined);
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
      titles: pickTitles(e, [userLang, ...(matched ? [matched.lang] : [])]),
      originalTitle: originalTitleOf(e),
      titleLang: matched?.lang,
      year: claimYear(e),
      popularity: 0.3,
    });
  }
  return { englishTitles, results };
}

/**
 * Looks up title variants for an item already on the shelf (added from a provider
 * without Wikidata data, or imported). Picks the entity with the same category,
 * a closely matching label and (when both known) a year within ±1.
 */
export async function fetchTitleVariants(
  item: { title: string; category: Category; year?: number },
  signal?: AbortSignal,
): Promise<{ titles: TitleMap; originalTitle?: string } | undefined> {
  const ids = await searchWorks(item.title, 6, signal);
  if (!ids.length) return undefined;
  const data = await fetchJson<EntitiesResponse>(
    `${API}?action=wbgetentities&ids=${ids.join('|')}&props=labels|claims&languages=${TITLE_LANGUAGE_CODES.join('|')}&format=json&origin=*`,
    { signal },
  );
  let best: { found: { titles: TitleMap; originalTitle?: string }; score: number } | undefined;
  for (const id of ids) {
    const e = data.entities?.[id];
    if (!e || categoryFromClasses(claimIds(e, 'P31')) !== item.category) continue;
    const year = claimYear(e);
    // A book's year is often a local edition's, so only the other categories are checked against it.
    if (item.category !== 'book' && item.year && year && Math.abs(item.year - year) > 1) continue;
    const score = Math.max(0, ...Object.values(e.labels ?? {}).map((l) => titleSimilarity(item.title, l.value)));
    if (score >= 0.85 && (!best || score > best.score)) best = { found: { titles: pickTitles(e), originalTitle: originalTitleOf(e) }, score };
  }
  return best?.found;
}
