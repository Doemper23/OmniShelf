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

interface Titled {
  title: string;
  altTitle?: string;
  titles?: TitleMap;
  titleLang?: string;
}

/** Title in the preferred language, falling back to the canonical (English/catalogue) title. */
export function displayTitle(item: Titled, lang: string): string {
  return (item.titleLang ? item.titles?.[item.titleLang] : undefined) ?? item.titles?.[lang] ?? item.title;
}

/** A secondary title worth showing under the main one (e.g. the English one when displaying Hungarian). */
export function secondaryTitle(item: Titled, lang: string): string | undefined {
  const main = displayTitle(item, lang);
  const candidates = [item.title, item.altTitle, item.titles?.en];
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
