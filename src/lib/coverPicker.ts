import * as DocumentPicker from 'expo-document-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { candidateTitles } from './enrich';
import { searchEverything } from './search';
import { listBookCovers } from './search/providers/books';
import type { ShelfItem } from '@/types';

export interface CoverOption {
  url: string;
  title: string;
  creator?: string;
  year?: number;
}

/** Covers worth offering for this item: every edition found for books, the best catalogue matches for the rest. */
export async function coverOptions(item: ShelfItem, signal?: AbortSignal): Promise<CoverOption[]> {
  const titles = candidateTitles(item);
  const results =
    item.category === 'book' || item.category === 'comic'
      ? await listBookCovers({ creator: item.creator, isbn: item.details?.isbn }, titles, signal)
      : (await searchEverything(titles[0] ?? item.title, { signal })).results.filter((r) => r.category === item.category);
  return results
    .filter((r) => !!r.coverUrl)
    .slice(0, 12)
    .map((r) => ({ url: r.coverUrl!, title: r.title, creator: r.creator, year: r.year }));
}

/** A shared cover is stored inside the item (and synced), so it must stay small. */
const MAX_DATA_URL = 220_000;
export class CoverTooLarge extends Error {}

/** Lets the user pick an image, shrinks it to cover size and returns it as a data URL (null if cancelled). */
export async function pickCoverImage(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const out = await manipulateAsync(res.assets[0].uri, [{ resize: { width: 420 } }], { compress: 0.78, format: SaveFormat.JPEG, base64: true });
  if (!out.base64) throw new Error('image');
  const url = `data:image/jpeg;base64,${out.base64}`;
  if (url.length > MAX_DATA_URL) throw new CoverTooLarge();
  return url;
}

/** Only web links are accepted as a cover address. */
export const isCoverUrl = (s: string) => /^https:\/\/\S+$/i.test(s.trim());
