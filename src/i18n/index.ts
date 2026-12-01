import en, { Dictionary } from './en';
import hu from './hu';
import type { Category, Status } from '@/types';

/** Register new UI languages here. Hungarian is the default; English is the fallback for missing keys. */
const dictionaries: Record<string, Dictionary> = { en, hu };

type Join<K, P> = K extends string ? (P extends string ? `${K}.${P}` : never) : never;
type Leaves<T> = T extends string ? never : { [K in keyof T]: T[K] extends string ? K : Join<K, Leaves<T[K]>> }[keyof T];
/** Every valid key, e.g. "home.searchPlaceholder". Plural keys are addressed without the suffix. */
export type TKey = Leaves<Dictionary> extends infer L ? (L extends `${infer B}_${'one' | 'other'}` ? B : L) : never;

let current: Dictionary = hu;
export let locale = 'hu';

export function setLocale(code: string) {
  const base = code.split('-')[0];
  current = dictionaries[base] ?? en;
  locale = dictionaries[base] ? base : 'en';
}

export const DEFAULT_LOCALE = 'hu';

function lookup(dict: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), dict);
}

export function t(key: TKey, params: Record<string, string | number> = {}): string {
  let value: unknown;
  if (typeof params.count === 'number') {
    const form = new Intl.PluralRules(locale).select(params.count) === 'one' ? 'one' : 'other';
    value = lookup(current, `${key}_${form}`) ?? lookup(en, `${key}_${form}`);
  }
  value ??= lookup(current, key) ?? lookup(en, key);
  if (typeof value !== 'string') return key;
  return value.replace(/\{\{(\w+)\}\}/g, (_, p: string) => String(params[p] ?? ''));
}

export const categoryLabel = (c: Category, plural = false) => t(`category.${c}.${plural ? 'other' : 'one'}` as TKey);
export const statusLabel = (s: Status, c?: Category) =>
  c && (s === 'completed' || s === 'in_progress') ? t(`verb.${s}.${c}` as TKey) : t(`status.${s}` as TKey);

const AIRING: Record<string, TKey> = {
  running: 'airing.running',
  ended: 'airing.ended',
  'to be determined': 'airing.tbd',
  'in development': 'airing.development',
  releasing: 'airing.releasing',
  finished: 'airing.finished',
  'not yet released': 'airing.notYet',
  cancelled: 'airing.cancelled',
  canceled: 'airing.cancelled',
  hiatus: 'airing.hiatus',
};
/** Catalogues report the airing status in English; show it in the app language. */
export const airingLabel = (status?: string) => (status ? (AIRING[status.trim().toLowerCase()] ? t(AIRING[status.trim().toLowerCase()]) : status) : undefined);

export function formatDate(ts: number) {
  return new Date(ts).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
}
