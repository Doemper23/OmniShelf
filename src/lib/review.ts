import { ENRICH_VERSION } from './enrichVersion';
import { hasVariants } from './enrich';
import type { ShelfItem } from '@/types';

/**
 * An item the automatic lookup could not identify: it was tried with the current lookup logic and
 * still has neither a cover nor any other known title. These are listed for the user to confirm by hand.
 */
export function needsReview(item: ShelfItem): boolean {
  return !item.reviewDone && !item.coverUrl && !hasVariants(item) && (item.enrichVer ?? 0) >= ENRICH_VERSION;
}
