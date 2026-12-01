import { guessLanguage } from '@/lib/languages';
import type { IncomingItem } from '@/store/shelf';
import { Category, Status } from '@/types';
import { parseCsv } from './csv';
import { ImportError } from './importError';
import type { ParsedImport } from './importers';

/**
 * Importer for book lists whose exact format we do not control (Moly.hu, spreadsheets, other sites).
 * Accepts CSV/TSV (any delimiter, UTF-8 or legacy Hungarian encodings), JSON and XML, and recognises
 * the columns by their Hungarian or English names.
 */

// ---------------------------------------------------------------- text

/** UTF-8, falling back to the legacy Hungarian code pages (Windows-1250 / ISO-8859-2 / Latin-1). */
export function decodeText(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  if (!utf8.includes('�')) return utf8.replace(/^﻿/, '');
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  // In the Hungarian code pages 0xF5/0xFB (0xD5/0xDB) are ő/ű (Ő/Ű); Latin-1 shows õ/û.
  return s.replace(/õ/g, 'ő').replace(/û/g, 'ű').replace(/Õ/g, 'Ő').replace(/Û/g, 'Ű');
}

export function detectDelimiter(text: string): string {
  const head = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
  let quoted = false;
  const count: Record<string, number> = { ',': 0, ';': 0, '\t': 0, '|': 0 };
  for (const c of head) {
    if (c === '"') quoted = !quoted;
    else if (!quoted && c in count) count[c]++;
  }
  // The most frequent delimiter in the header line; comma wins ties and the empty case.
  return (Object.keys(count) as string[]).reduce((best, d) => (count[d] > count[best] ? d : best), ',');
}

// ---------------------------------------------------------------- tables

export interface Table {
  headers: string[];
  rows: Record<string, string>[];
}

const scalar = (v: unknown): string => {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map(scalar).filter(Boolean).join('; ');
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return scalar(o.name ?? o.title ?? o.label ?? o.value ?? Object.values(o).filter((x) => typeof x !== 'object'));
  }
  return String(v).trim();
};

function tableFromObjects(records: Record<string, unknown>[]): Table {
  const headers: string[] = [];
  const rows = records.map((r) => {
    const row: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) {
      if (!headers.includes(k)) headers.push(k);
      row[k] = scalar(v);
    }
    return row;
  });
  return { headers, rows };
}

function tableFromJson(text: string): Table {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new ImportError('The file is not valid JSON.');
  }
  const isRecords = (x: unknown): x is Record<string, unknown>[] => Array.isArray(x) && x.length > 0 && x.every((r) => r && typeof r === 'object' && !Array.isArray(r));
  if (isRecords(data)) return tableFromObjects(data);
  if (data && typeof data === 'object') {
    for (const v of Object.values(data as Record<string, unknown>)) {
      if (isRecords(v)) return tableFromObjects(v);
      if (v && typeof v === 'object') for (const w of Object.values(v as Record<string, unknown>)) if (isRecords(w)) return tableFromObjects(w);
    }
  }
  throw new ImportError('No list of books found in this JSON file.');
}

// --- XML (flat record lists only) ---
export interface XNode {
  name: string;
  attrs: Record<string, string>;
  children: XNode[];
  text: string;
}
const entity = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

export function parseXml(src: string): XNode {
  const root: XNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const [, cdata, close, name, attrs, selfClose, text] = m;
    const top = stack[stack.length - 1];
    if (cdata !== undefined) top.text += cdata;
    else if (text !== undefined) top.text += entity(text);
    else if (name) {
      if (close) {
        if (stack.length > 1) stack.pop();
      } else {
        const a: Record<string, string> = {};
        for (const x of (attrs ?? '').matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[x[1]] = entity(x[2] ?? x[3] ?? '');
        const node: XNode = { name, attrs: a, children: [], text: '' };
        top.children.push(node);
        if (!selfClose) stack.push(node);
      }
    }
  }
  return root;
}

export const textOf = (n: XNode): string => (n.children.length ? n.children.map(textOf).filter(Boolean).join('; ') : n.text.trim());

function tableFromXml(text: string): Table {
  const root = parseXml(text);
  // The record list is the element with the most same-named children that themselves have fields.
  let best: XNode[] = [];
  const visit = (n: XNode) => {
    const groups = new Map<string, XNode[]>();
    for (const c of n.children) groups.set(c.name, [...(groups.get(c.name) ?? []), c]);
    for (const g of groups.values()) if (g.length > best.length && g.every((c) => c.children.length > 0 || Object.keys(c.attrs).length > 1)) best = g;
    n.children.forEach(visit);
  };
  visit(root);
  if (best.length < 1) throw new ImportError('No list of books found in this XML file.');
  return tableFromObjects(
    best.map((rec) => {
      const o: Record<string, unknown> = { ...Object.fromEntries(Object.entries(rec.attrs).map(([k, v]) => [`@${k}`, v])) };
      for (const c of rec.children) o[c.name] = o[c.name] ? `${o[c.name]}; ${textOf(c)}` : textOf(c);
      return o;
    }),
  );
}

export function tableFromText(text: string): Table {
  const t = text.trimStart();
  if (t.startsWith('{') || t.startsWith('[')) return tableFromJson(text);
  if (t.startsWith('<')) return tableFromXml(text);
  const delimiter = detectDelimiter(text);
  const [head, ...body] = parseCsv(text, delimiter);
  if (!head) return { headers: [], rows: [] };
  const headers = head.map((h) => h.trim());
  return { headers, rows: body.map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()]))) };
}

// ---------------------------------------------------------------- column recognition

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

type Field = 'title' | 'author' | 'isbn' | 'year' | 'publisher' | 'pages' | 'shelf' | 'rating' | 'dateRead' | 'dateStarted' | 'dateAdded' | 'note' | 'tags' | 'kind';

/** Normalised header names (Hungarian and English) for each field, most specific first. */
const SYNONYMS: Record<Field, string[]> = {
  title: ['cim', 'konyvcim', 'konyv', 'title', 'booktitle', 'name', 'megnevezes', 'mucim'],
  author: ['szerzo', 'szerzok', 'iro', 'alkoto', 'author', 'authors', 'authorlf'],
  isbn: ['isbn13', 'isbn', 'isbn10'],
  year: ['kiadaseve', 'kiadasev', 'megjelenesieve', 'megjelenes', 'eredetikiadaseve', 'originalpublicationyear', 'yearpublished', 'publicationyear', 'year', 'ev'],
  publisher: ['kiado', 'publisher'],
  pages: ['oldalszam', 'oldalak', 'oldal', 'numberofpages', 'pages'],
  shelf: ['polc', 'polcok', 'polcom', 'allapot', 'statusz', 'olvasasiallapot', 'exclusiveshelf', 'shelf', 'shelves', 'status'],
  rating: ['ertekeles', 'sajatertekeles', 'pontszam', 'pont', 'csillag', 'csillagok', 'myrating', 'rating'],
  dateRead: ['olvasasvege', 'olvasasbefejezese', 'befejezve', 'befejezes', 'elolvasva', 'olvasasdatuma', 'olvasottdatum', 'daterad', 'finished', 'readat'],
  dateStarted: ['olvasaskezdete', 'kezdes', 'elkezdve', 'datestarted', 'started'],
  dateAdded: ['hozzaadva', 'hozzaadasdatuma', 'felvetel', 'felveteldatuma', 'dateadded', 'added'],
  note: ['megjegyzes', 'megjegyzesek', 'velemeny', 'jegyzet', 'review', 'notes', 'note'],
  tags: ['cimkek', 'cimke', 'cimkeim', 'kulcsszavak', 'tags', 'labels'],
  kind: ['tipus', 'forma', 'kategoria', 'type'],
};

export type ColumnMap = Partial<Record<Field, string>>;

export function mapColumns(headers: string[]): ColumnMap {
  const normalised = headers.map((h) => ({ h, n: norm(h) }));
  const map: ColumnMap = {};
  const used = new Set<string>();
  // Pass 1: exact names. Pass 2: names that merely contain a longer synonym ("konyvcime" ⊃ "konyv").
  for (const pass of [1, 2] as const) {
    for (const [field, syns] of Object.entries(SYNONYMS) as [Field, string[]][]) {
      if (map[field]) continue;
      for (const syn of syns) {
        if (pass === 2 && syn.length < 4) continue;
        const hit = normalised.find((x) => !used.has(x.h) && (pass === 1 ? x.n === syn : x.n.includes(syn)));
        if (hit) {
          map[field] = hit.h;
          used.add(hit.h);
          break;
        }
      }
    }
  }
  return map;
}

// ---------------------------------------------------------------- values

/** Statuses by (accent-free) word in Hungarian and English. Checked in this order. */
const STATUS_WORDS: [Status, RegExp][] = [
  ['dropped', /felbehagy|abbahagy|elhagy|dnf|dropped|abandon/],
  ['in_progress', /^olvasom|olvasas alatt|olvasas folyamatban|olvasok|folyamatban|jelenleg|currently|reading$/],
  ['completed', /^elolvasott|^olvasott|elolvastam|befejez|kesz|^read$|finished|completed/],
  ['queue', /varolist|tervezem|olvasand|kivansag|szeretnem|elolvasni|wishlist|to.?read|want/],
];
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Splits a shelf cell into the reading status it implies (if any) and the remaining shelf names (tags). */
export function parseShelf(cell: string): { status?: Status; tags: string[] } {
  const parts = cell.split(/[,;|/]+/).map((x) => x.trim()).filter(Boolean);
  let status: Status | undefined;
  const tags: string[] = [];
  const rank: Record<Status, number> = { queue: 0, dropped: 1, in_progress: 2, completed: 3 };
  for (const part of parts) {
    const hit = STATUS_WORDS.find(([, re]) => re.test(plain(part)));
    if (hit) status = !status || rank[hit[0]] > rank[status] ? hit[0] : status;
    else tags.push(part.toLowerCase());
  }
  return { status, tags };
}

/** "2023-04-15", "2023. 04. 15.", "2023/4/15", "15.04.2023" → timestamp. */
export function parseLooseDate(s?: string): number | undefined {
  if (!s) return undefined;
  const nums = s.match(/\d+/g)?.map(Number);
  if (!nums || nums.length < 3) return nums?.length === 1 && String(nums[0]).length === 4 ? Date.UTC(nums[0], 0, 1) : undefined;
  const [a, b, c] = nums;
  const [y, m, d] = String(a).length === 4 ? [a, b, c] : String(c).length === 4 ? [c, b, a] : [undefined, 0, 0];
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  return Date.UTC(y, m - 1, d);
}

/** 5-star scale; 10-point scales are halved; 0 means "not rated". */
export function parseRating(s?: string): number | undefined {
  if (!s) return undefined;
  const n = parseFloat(s.replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return undefined;
  const five = n > 5 ? n / 2 : n;
  return Math.max(1, Math.min(5, Math.round(five)));
}

const cleanIsbn = (s?: string) => (s ?? '').replace(/[^0-9X]/gi, '') || undefined;
const intOf = (s?: string) => {
  const n = parseInt((s ?? '').replace(/\D/g, ''), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const HUNGARIAN_HEADER = /cim|szerzo|polc|kiado|ertekeles|olvas|oldalszam|megjegyzes|velemeny/;

export function parseGenericTable(table: Table, fileName: string): ParsedImport {
  const map = mapColumns(table.headers);
  if (!map.title) {
    throw new ImportError(
      `Could not find a title column. Columns in this file: ${table.headers.slice(0, 14).join(', ') || '(none)'}. Rename the title column to “Title” or “Cím” and try again.`,
    );
  }
  const col = (row: Record<string, string>, f: Field) => (map[f] ? row[map[f]!]?.trim() ?? '' : '');
  const hungarian = /moly/i.test(fileName) || table.headers.some((h) => HUNGARIAN_HEADER.test(norm(h)));
  const now = Date.now();
  const seen = new Set<string>();
  const items: IncomingItem[] = [];
  let skipped = 0;

  for (const row of table.rows) {
    const title = col(row, 'title');
    if (!title) {
      skipped++;
      continue;
    }
    const creator = col(row, 'author') || undefined;
    const isbn = cleanIsbn(col(row, 'isbn'));
    const key = isbn ? `import:isbn:${isbn}` : `import:${plain(title)}:${plain(creator ?? '')}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const shelf = parseShelf(col(row, 'shelf'));
    const rating = parseRating(col(row, 'rating'));
    const finished = parseLooseDate(col(row, 'dateRead'));
    // No explicit shelf: a read date or a rating means it was read.
    const status: Status = shelf.status ?? (finished || rating ? 'completed' : 'queue');
    const added = parseLooseDate(col(row, 'dateAdded')) ?? now;
    const started = parseLooseDate(col(row, 'dateStarted'));
    const kind = plain(col(row, 'kind'));
    const category: Category = /kepregeny|comic|manga/.test(kind) ? 'comic' : 'book';
    const tags = [...shelf.tags, ...col(row, 'tags').split(/[,;|]+/).map((x) => x.trim().toLowerCase()).filter(Boolean)];

    items.push({
      sourceKey: key,
      category,
      title,
      // Record the title under its language when it can be told (e.g. Hungarian), so it is matched and shown correctly.
      titles: guessLanguage(title) ? { [guessLanguage(title)!]: title } : undefined,
      creator,
      year: intOf(col(row, 'year')),
      coverUrl: isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false` : undefined,
      details: { isbn, publisher: col(row, 'publisher') || undefined, pages: intOf(col(row, 'pages')) },
      status,
      rating,
      note: col(row, 'note') || undefined,
      tags: tags.length ? Array.from(new Set(tags)) : undefined,
      addedAt: added,
      startedAt: status === 'in_progress' || status === 'completed' ? started ?? added : undefined,
      finishedAt: status === 'completed' ? finished ?? added : undefined,
      importedFrom: hungarian ? 'moly' : 'import',
    });
  }

  const warnings: string[] = [];
  if (skipped) warnings.push(`${skipped} row(s) without a title were skipped.`);
  const used = Object.entries(map).map(([f, h]) => `${h} → ${f}`);
  return {
    source: hungarian ? 'moly' : 'generic',
    items,
    warnings,
    sample: items.slice(0, 3).map((i) => [i.title, i.creator].filter(Boolean).join(' — ')),
    columns: used.join(', '),
  };
}

export function parseGenericFile(text: string, fileName: string): ParsedImport {
  const table = tableFromText(text);
  if (!table.rows.length) throw new ImportError('The file has no rows to import.');
  return parseGenericTable(table, fileName);
}
