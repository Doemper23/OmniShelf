import type { Category } from '@/types';
import { normalizeTitle } from './text';

/**
 * Languages whose title variants we keep per item (Wikidata labels). Kept small so
 * persisted items stay light; any other language still works for *searching*
 * because Wikidata full-text search covers all labels.
 */
export const TITLE_LANGUAGES: { code: string; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'hu', name: 'Magyar' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' },
  { code: 'it', name: 'Italiano' },
  { code: 'pt', name: 'Português' },
  { code: 'pl', name: 'Polski' },
  { code: 'cs', name: 'Čeština' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
];
export const TITLE_LANGUAGE_CODES = TITLE_LANGUAGES.map((l) => l.code);

export type TitleMap = Record<string, string>;

/** How a category's titles are shown: in the app language, as the work's original title, or in English. */
export type TitleMode = 'app' | 'original' | 'en';
export const TITLE_MODES: TitleMode[] = ['app', 'original', 'en'];

export interface TitlePrefs {
  /** App (UI) language code. */
  ui: string;
  modes: Record<Category, TitleMode>;
}

/** Sensible starting point: films, series, games and music by their original title; books, comics and anime in the app language. */
export const DEFAULT_TITLE_MODES: Record<Category, TitleMode> = {
  movie: 'original',
  tv: 'original',
  book: 'app',
  comic: 'app',
  game: 'original',
  album: 'original',
  anime: 'app',
};

interface Titled {
  category: Category;
  title: string;
  altTitle?: string;
  originalTitle?: string;
  titles?: TitleMap;
  titleLang?: string;
}

/**
 * The title to show. A language chosen by hand for this one item wins; otherwise the
 * category's setting decides. Anything unknown falls back to the catalogue title,
 * so there is always something to show.
 */
export function displayTitle(item: Titled, prefs: TitlePrefs): string {
  if (item.titleLang && item.titles?.[item.titleLang]) return item.titles[item.titleLang];
  switch (prefs.modes[item.category]) {
    case 'original':
      return item.originalTitle ?? item.title;
    case 'en':
      return item.titles?.en ?? item.title;
    default:
      return item.titles?.[prefs.ui] ?? item.title;
  }
}

/** A secondary title worth showing under the main one (e.g. the original when displaying Hungarian). */
export function secondaryTitle(item: Titled, prefs: TitlePrefs): string | undefined {
  const main = displayTitle(item, prefs);
  const candidates = [item.originalTitle, item.title, item.altTitle, item.titles?.en];
  return candidates.find((t) => t && normalizeTitle(t) !== normalizeTitle(main));
}

/** Every known spelling of the work, normalized, for language-independent matching. */
export function titleKeys(item: Titled): Set<string> {
  const all = [item.title, item.altTitle, ...Object.values(item.titles ?? {})];
  return new Set(all.filter((t): t is string => !!t).map(normalizeTitle).filter(Boolean));
}

export function mergeTitles(a?: TitleMap, b?: TitleMap): TitleMap | undefined {
  if (!a && !b) return undefined;
  return { ...(b ?? {}), ...(a ?? {}) };
}

const STOPWORDS: Record<string, string[]> = {
  hu: ['a', 'az', 'es', 'egy', 'nem', 'ez', 'hogy', 'meg', 'van', 'volt', 'mint', 'de', 'is', 'el', 'ki', 'be', 'fel', 'le', 'nagy', 'kis', 'tortenet', 'kiralyok', 'ur', 'vilag'],
  en: ['the', 'of', 'and', 'in', 'to', 'a', 'is', 'on', 'for', 'with', 'at', 'from', 'an', 'my', 'his', 'her'],
  de: ['der', 'die', 'das', 'und', 'ein', 'eine', 'von', 'zu', 'mit', 'im', 'nicht', 'ich'],
  fr: ['le', 'la', 'les', 'des', 'du', 'et', 'un', 'une', 'de', 'au', 'sur', 'dans'],
  es: ['el', 'los', 'las', 'del', 'y', 'un', 'una', 'de', 'en', 'por', 'con'],
};

/**
 * Best guess of the language a title is written in, from letters unique to a language and
 * common words. Returns nothing when unsure (a one-word title such as "Dune" is ambiguous).
 */
export function guessLanguage(text: string): string | undefined {
  if (/[őűŐŰ]/.test(text)) return 'hu';
  const words = normalizeTitleRaw(text);
  const score: Record<string, number> = {};
  for (const [lang, list] of Object.entries(STOPWORDS)) score[lang] = words.filter((w) => list.includes(w)).length;
  // Hungarian accents shared with other languages (á é í ó ö ü) are a weak hint, only counted for hu.
  if (/[áéíóöúü]/i.test(text) && !/[ãâêôçàèùñß]/i.test(text)) score.hu += 0.5;
  if (/[ß]|[äöü].*\b(der|die|das|und)\b/i.test(text)) score.de += 1;
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  return best && best[1] >= 1 && best[1] > (second?.[1] ?? 0) ? best[0] : undefined;
}

function normalizeTitleRaw(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}
