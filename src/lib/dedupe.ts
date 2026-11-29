import { Category } from '@/types';
import { titleKeys, TitleMap } from './languages';

interface Comparable {
  sourceKey?: string;
  category: Category;
  title: string;
  altTitle?: string;
  titles?: TitleMap;
  year?: number;
}

/**
 * Finds an existing item that is the same work as `candidate`, regardless of
 * the language its title is in: same source, or same category + any shared
 * title variant + (when both are known) a year within ±1.
 */
export function findDuplicate<T extends Comparable>(existing: Iterable<T>, candidate: Comparable): T | undefined {
  const keys = titleKeys(candidate);
  for (const item of existing) {
    if (candidate.sourceKey && item.sourceKey === candidate.sourceKey) return item;
    if (item.category !== candidate.category) continue;
    if (item.year && candidate.year && Math.abs(item.year - candidate.year) > 1) continue;
    for (const k of titleKeys(item)) if (keys.has(k)) return item;
  }
  return undefined;
}
