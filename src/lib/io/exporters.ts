import { TITLE_LANGUAGE_CODES } from '@/lib/languages';
import type { ShelfState } from '@/store/shelf';
import { ShelfItem } from '@/types';
import { toCsv } from './csv';

export const BACKUP_APP_ID = 'omnishelf';
export const BACKUP_VERSION = 3;

/** Full-fidelity backup, re-importable without loss (including Top 10 lists). */
export function buildJsonBackup(state: Pick<ShelfState, 'items' | 'collections'>, now = new Date()): string {
  return JSON.stringify(
    {
      app: BACKUP_APP_ID,
      version: BACKUP_VERSION,
      exportedAt: now.toISOString(),
      items: Object.values(state.items),
      collections: Object.values(state.collections),
    },
    null,
    2,
  );
}

const iso = (t?: number) => (t ? new Date(t).toISOString().slice(0, 10) : '');

/** Spreadsheet-friendly export, one row per item, one column per title language. */
export function buildCsv(items: ShelfItem[]): string {
  const langCols = TITLE_LANGUAGE_CODES.filter((l) => items.some((i) => i.titles?.[l])).map((l) => `title_${l}`);
  const headers = [
    'category', 'status', 'title', ...langCols, 'year', 'creator', 'rating', 'progress', 'progress_total', 'tags', 'owned', 'format',
    'added_at', 'started_at', 'finished_at', 'note', 'source', 'cover_url',
  ];
  const rows = [...items]
    .sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title))
    .map((i) => ({
      category: i.category,
      status: i.status,
      title: i.title,
      ...Object.fromEntries(langCols.map((c) => [c, i.titles?.[c.slice(6)] ?? ''])),
      year: i.year ?? '',
      creator: i.creator ?? '',
      rating: i.rating ?? '',
      progress: i.progress?.current ?? '',
      progress_total: i.progress?.total ?? '',
      tags: (i.tags ?? []).join(';'),
      owned: i.owned ? 'yes' : '',
      format: i.owned ? i.format ?? '' : '',
      added_at: iso(i.addedAt),
      started_at: iso(i.startedAt),
      finished_at: iso(i.finishedAt),
      note: i.note ?? '',
      source: i.sourceKey,
      cover_url: i.coverUrl ?? '',
    }));
  return toCsv(headers, rows);
}

export function exportFileName(ext: 'json' | 'csv', now = new Date()) {
  return `omnishelf-${now.toISOString().slice(0, 10)}.${ext}`;
}
