// catalog: OmniShelf's shared, server-side metadata layer.
// Clients ask *us* for title variants, book covers and series episode lists; we ask the public
// catalogues once, remember the answer for everybody (public.api_cache / public.catalog_shows)
// and keep running series fresh on a schedule (op "refresh", called by pg_cron).
// Result: nobody has to refresh anything, and the catalogues see one polite server instead of every device.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const UA = 'OmniShelf/1.0 (+https://omnishelf.pages.dev)';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

// ---------------------------------------------------------------- http + cache + limits
async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Found answers live `foundDays`, empty ones `missDays` (a catalogue may learn the work later). */
async function remember<T extends { found: boolean }>(key: string, foundDays: number, missDays: number, load: () => Promise<T>): Promise<T> {
  const { data } = await db.from('api_cache').select('payload,expires_at').eq('key', key).maybeSingle();
  if (data && new Date(data.expires_at) > new Date()) return data.payload as T;
  const fresh = await load();
  await db.from('api_cache').upsert({ key, payload: fresh, expires_at: new Date(Date.now() + (fresh.found ? foundDays : missDays) * 86400_000).toISOString() });
  return fresh;
}

const hits = new Map<string, { n: number; reset: number }>();
function limited(ip: string): boolean {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    hits.set(ip, { n: 1, reset: now + 60_000 });
    return false;
  }
  h.n++;
  return h.n > 240;
}

// ---------------------------------------------------------------- text matching (mirrors src/lib/text.ts)
const norm = (input: string) =>
  input.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(the|a|an) /, '');

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

function similarity(query: string, title: string): number {
  const q = norm(query);
  const t = norm(title);
  if (!q || !t) return 0;
  if (q === t) return 1;
  const edit = 1 - levenshtein(q, t) / Math.max(q.length, t.length);
  const prefix = t.startsWith(q) ? 0.75 + 0.2 * (q.length / t.length) : 0;
  const head = q.length >= 4 ? (1 - levenshtein(q, t.slice(0, q.length)) / q.length) * 0.8 : 0;
  const qt = new Set(q.split(' '));
  const tt = new Set(t.split(' '));
  let shared = 0;
  qt.forEach((w) => tt.has(w) && shared++);
  return Math.max(edit, prefix, head, ((2 * shared) / (qt.size + tt.size)) * 0.9);
}

const tokens = (s: string) => norm(s).split(' ').filter((w) => w.length >= 3);
function sameAuthor(a: string, b: string): boolean {
  const tb = new Set(tokens(b));
  return tokens(a).some((w) => tb.has(w));
}

// ---------------------------------------------------------------- Wikidata: title variants
const CLASS_TO_CATEGORY: Record<string, string> = {
  Q7725634: 'book', Q8261: 'book', Q571: 'book', Q47461344: 'book', Q1667921: 'book', Q277759: 'book',
  Q11424: 'movie', Q24869: 'movie', Q202866: 'movie', Q506240: 'movie',
  Q5398426: 'tv', Q1259759: 'tv', Q526877: 'tv',
  Q1107: 'anime', Q63952888: 'anime',
  Q7889: 'game', Q482994: 'album', Q208569: 'album',
  Q1004: 'comic', Q14406742: 'comic', Q725377: 'comic', Q21198342: 'comic', Q8274: 'comic',
};
const LANGS = ['en', 'hu', 'de', 'fr', 'es', 'it', 'pt', 'pl', 'cs', 'nl', 'ja', 'ko'];
const WD = 'https://www.wikidata.org/w/api.php';
const WORKS_FILTER = `haswbstatement:${Object.keys(CLASS_TO_CATEGORY).map((c) => `P31=${c}`).join('|')}`;

async function wdSearch(text: string, limit: number): Promise<string[]> {
  const run = async (s: string) => {
    const r = await getJson(`${WD}?action=query&list=search&srsearch=${encodeURIComponent(s)}&srnamespace=0&srlimit=${limit}&format=json`);
    return ((r.query?.search ?? []) as { title: string }[]).map((x) => x.title).filter((t) => /^Q\d+$/.test(t));
  };
  const ids = await run(`${text} ${WORKS_FILTER}`);
  return ids.length ? ids : run(text);
}

function claimIds(e: any, prop: string): string[] {
  return (e.claims?.[prop] ?? []).map((c: any) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
}
function claimYear(e: any): number | undefined {
  for (const prop of ['P577', 'P580', 'P571']) {
    const t = e.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value?.time;
    if (t) {
      const y = parseInt(String(t).replace(/^\+/, '').slice(0, 4), 10);
      if (y > 0) return y;
    }
  }
}

interface Variants {
  titles: Record<string, string>;
  originalTitle?: string;
}
async function wikidataVariants(title: string, category: string, year?: number): Promise<Variants | undefined> {
  const ids = await wdSearch(title, 6);
  if (!ids.length) return undefined;
  const data = await getJson(`${WD}?action=wbgetentities&ids=${ids.join('|')}&props=labels|claims&languages=${LANGS.join('|')}&format=json`);
  let best: { v: Variants; s: number } | undefined;
  for (const id of ids) {
    const e = data.entities?.[id];
    if (!e) continue;
    const cat = claimIds(e, 'P31').map((c) => CLASS_TO_CATEGORY[c]).find(Boolean);
    if (cat !== category) continue;
    const y = claimYear(e);
    // A book's year is often a local edition's: only other media are checked against it.
    if (category !== 'book' && year && y && Math.abs(year - y) > 1) continue;
    const s = Math.max(0, ...Object.values<any>(e.labels ?? {}).map((l) => similarity(title, l.value)));
    if (s < 0.85 || (best && s <= best.s)) continue;
    const titles: Record<string, string> = {};
    for (const l of LANGS) if (e.labels?.[l]?.value) titles[l] = e.labels[l].value;
    const original = (e.claims?.P1476 ?? []).map((c: any) => c.mainsnak?.datavalue?.value?.text).find(Boolean);
    best = { v: { titles, originalTitle: original }, s };
  }
  return best?.v;
}

// ---------------------------------------------------------------- books: Open Library, Google Books
/** Debug trace of the lookups of the current request (only when the caller asks for it). */
let trace: string[] | null = null;

/** Subtitles and volume marks differ between editions: also try "A Gyűrűk Ura" and "A Gyűrű Szövetsége" for "A Gyűrűk Ura: A Gyűrű Szövetsége". */
function queryTitles(title: string): string[] {
  const parts = title.split(/\s*[:–—]\s+|\s+-\s+/).map((x) => x.trim()).filter((x) => x.length >= 3);
  const bare = title.replace(/\s+[IVX]+\.?$/, '').trim();
  return [...new Set([title, ...(parts.length > 1 ? parts : []), bare].filter((x) => x.length >= 2))].slice(0, 4);
}
interface BookHit {
  title: string;
  creator?: string;
  year?: number;
  coverUrl?: string;
}

async function olSearch(params: Record<string, string>): Promise<BookHit[]> {
  const qs = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const d = await getJson(`https://openlibrary.org/search.json?${qs}&fields=key,title,author_name,first_publish_year,cover_i&limit=8`);
  return (d.docs ?? []).map((x: any) => ({
    title: x.title,
    creator: x.author_name?.[0],
    year: x.first_publish_year,
    coverUrl: x.cover_i ? `https://covers.openlibrary.org/b/id/${x.cover_i}-M.jpg` : undefined,
  }));
}

async function gbooksSearch(title: string, creator?: string): Promise<BookHit[]> {
  const q = `intitle:${title}${creator ? ` inauthor:${creator}` : ''}`;
  const d = await getJson(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=6&printType=books&fields=items(volumeInfo(title,authors,publishedDate,imageLinks))`);
  return (d.items ?? []).flatMap((it: any) => {
    const v = it.volumeInfo;
    const img = v?.imageLinks?.thumbnail ?? v?.imageLinks?.smallThumbnail;
    if (!v?.title || !img) return [];
    return [{ title: v.title, creator: v.authors?.[0], year: parseInt(String(v.publishedDate ?? '').slice(0, 4), 10) || undefined, coverUrl: String(img).replace(/^http:/, 'https:').replace('&edge=curl', '') }];
  });
}

/** The hit that is this book: author + a fairly close title in any known language, or a near-identical title. */
function pickBook(docs: BookHit[], titles: string[], creator?: string): BookHit | undefined {
  let best: { r: BookHit; s: number } | undefined;
  for (const r of docs) {
    if (!r.coverUrl) continue;
    const s = Math.max(0, ...titles.map((t) => similarity(t, r.title)));
    const authorOk = !!creator && !!r.creator && sameAuthor(creator, r.creator);
    const ok = creator ? (authorOk && s >= 0.6) || s >= 0.95 : s >= 0.9;
    if (ok && (!best || s > best.s)) best = { r, s };
  }
  return best?.r;
}

async function bookCover(titles: string[], creator?: string, isbn?: string): Promise<(BookHit & { source: string }) | undefined> {
  const attempt = async (source: string, fn: () => Promise<BookHit | undefined>) => {
    try {
      const hit = await fn();
      trace?.push(`${source}: ${hit ? 'hit' : 'miss'}`);
      return hit ? { ...hit, source } : undefined;
    } catch (e) {
      trace?.push(`${source}: ${e instanceof Error ? e.message : 'error'}`);
      console.error('book source failed', source, e instanceof Error ? e.message : e);
    }
  };
  if (isbn) {
    const hit = await attempt('openlibrary-isbn', async () => (await olSearch({ q: `isbn:${isbn}` })).find((x) => x.coverUrl));
    if (hit) return hit;
  }
  for (const t of titles.slice(0, 4)) {
    const params: Record<string, string> = { title: t };
    if (creator) params.author = creator;
    const hit = await attempt('openlibrary', async () => pickBook(await olSearch(params), titles, creator));
    if (hit) return hit;
  }
  // Google Books knows local editions (Hungarian title + author finds the Hungarian cover).
  for (const t of titles.slice(0, 3)) {
    const hit = await attempt('googlebooks', async () => pickBook(await gbooksSearch(t, creator), titles, creator));
    if (hit) return hit;
  }
}

// ---------------------------------------------------------------- resolve (variants + book cover)
interface Resolved {
  found: boolean;
  titles?: Record<string, string>;
  originalTitle?: string;
  coverUrl?: string;
  creator?: string;
  year?: number;
  source?: string;
}

async function resolve(b: { category: string; title: string; titles: string[]; creator?: string; year?: number; isbn?: string; variants: boolean; cover: boolean }): Promise<Resolved> {
  const out: Resolved = { found: false };
  let known = [...b.titles];
  const queries = queryTitles(b.title);
  known.push(...queries);
  if (b.variants) {
    try {
      let v: Variants | undefined;
      for (const q of queries) {
        v = await wikidataVariants(q, b.category, b.year);
        trace?.push(`wikidata "${q}": ${v ? 'hit' : 'miss'}`);
        if (v) break;
      }
      if (v) {
        out.titles = v.titles;
        out.originalTitle = v.originalTitle;
        out.found = true;
        known = [v.titles.en, v.originalTitle, ...known, ...Object.values(v.titles)].filter((x): x is string => !!x);
      }
    } catch (e) {
      console.error('wikidata failed', e instanceof Error ? e.message : e);
    }
  }
  if (b.cover && (b.category === 'book' || b.category === 'comic')) {
    const seen = new Set<string>();
    const titles = known.filter((t) => {
      const n = norm(t);
      if (!n || seen.has(n)) return false;
      seen.add(n);
      return true;
    }).slice(0, 5);
    const hit = await bookCover(titles, b.creator, b.isbn);
    if (hit) Object.assign(out, { found: true, coverUrl: hit.coverUrl, creator: hit.creator, year: hit.year, source: hit.source });
  }
  return out;
}

// ---------------------------------------------------------------- series episodes (TVmaze) + schedule
const TVMAZE = 'https://api.tvmaze.com';
interface Ep {
  season: number;
  number: number;
  name?: string;
  air?: string;
}

/** How long a series' episode list stays fresh: running shows daily-ish, finished ones rarely. */
function refreshAfterMs(status?: string): number {
  const jitter = 0.9 + Math.random() * 0.2;
  const h = 3600_000;
  const base = status === 'Running' ? 12 * h : status === 'Ended' ? 60 * 24 * h : status === 'To Be Determined' || status === 'In Development' ? 3 * 24 * h : 2 * 24 * h;
  return Math.round(base * jitter);
}

async function loadShow(id: number) {
  const [show, eps] = await Promise.all([getJson(`${TVMAZE}/shows/${id}`), getJson(`${TVMAZE}/shows/${id}/episodes`)]);
  const episodes: Ep[] = (eps as any[])
    .filter((e) => e.number != null)
    .map((e) => ({ season: e.season, number: e.number, name: e.name || undefined, air: e.airdate || undefined }));
  const status = (show.status as string | undefined) ?? undefined;
  const row = {
    tvmaze_id: id,
    name: show.name as string,
    status: status ?? null,
    episodes,
    fetched_at: new Date().toISOString(),
    next_refresh_at: new Date(Date.now() + refreshAfterMs(status)).toISOString(),
  };
  await db.from('catalog_shows').upsert(row, { onConflict: 'tvmaze_id' });
  return row;
}

async function findShowId(titles: string[], year?: number): Promise<number | undefined> {
  for (const t of titles.slice(0, 3)) {
    const hits = (await getJson(`${TVMAZE}/search/shows?q=${encodeURIComponent(t)}`)) as { show: any }[];
    const match = hits
      .map(({ show }) => ({ show, s: Math.max(0, ...titles.map((x) => similarity(x, show.name ?? ''))) }))
      .filter(({ show, s }) => s >= 0.9 && (!year || !show.premiered || Math.abs(parseInt(show.premiered.slice(0, 4), 10) - year) <= 1))
      .sort((a, b) => b.s - a.s)[0];
    if (match) return match.show.id as number;
  }
}

async function episodes(b: { tvmazeId?: number; titles: string[]; year?: number }) {
  let id = b.tvmazeId;
  if (!id) {
    const key = `tvmaze:id:${norm(b.titles[0] ?? '')}:${b.year ?? ''}`;
    const r = await remember<{ found: boolean; id?: number }>(key, 60, 1, async () => {
      const found = await findShowId(b.titles, b.year);
      return { found: !!found, id: found };
    });
    id = r.id;
  }
  if (!id) return { found: false };
  const { data } = await db.from('catalog_shows').select('*').eq('tvmaze_id', id).maybeSingle();
  let row = data;
  if (!row || new Date(row.next_refresh_at) <= new Date()) row = await loadShow(id);
  // Remember that somebody still follows this show, so the schedule keeps it fresh.
  if (data && Date.now() - new Date(data.last_requested_at).getTime() > 86400_000) {
    await db.from('catalog_shows').update({ last_requested_at: new Date().toISOString() }).eq('tvmaze_id', id);
  }
  return { found: true, tvmazeId: id, status: row.status, episodes: row.episodes };
}

/** Scheduled run: refreshes the shows that are due and still followed. Called by pg_cron with the shared secret. */
async function refreshDue(limit = 30) {
  const since = new Date(Date.now() - 60 * 86400_000).toISOString();
  const { data } = await db
    .from('catalog_shows')
    .select('tvmaze_id')
    .lte('next_refresh_at', new Date().toISOString())
    .gte('last_requested_at', since)
    .order('next_refresh_at', { ascending: true })
    .limit(limit);
  let ok = 0;
  let failed = 0;
  for (const { tvmaze_id } of data ?? []) {
    try {
      await loadShow(tvmaze_id);
      ok++;
    } catch (e) {
      failed++;
      console.error('refresh failed', tvmaze_id, e instanceof Error ? e.message : e);
      // Try again in an hour rather than hammering a failing source.
      await db.from('catalog_shows').update({ next_refresh_at: new Date(Date.now() + 3600_000).toISOString() }).eq('tvmaze_id', tvmaze_id);
    }
    await sleep(600); // TVmaze allows 20 calls / 10 s; each show costs two
  }
  return { due: data?.length ?? 0, ok, failed };
}

// ---------------------------------------------------------------- handler
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strs = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter((x) => x.length >= 1).slice(0, n) : []);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }

  try {
    if (body.op === 'refresh') {
      // Public on purpose: it only refreshes rows that are already due (bounded per call) and runs at most every 5 minutes.
      const { data: last } = await db.from('api_cache').select('expires_at').eq('key', 'catalog:refresh:lock').maybeSingle();
      if (last && new Date(last.expires_at) > new Date()) return json({ skipped: true });
      await db.from('api_cache').upsert({ key: 'catalog:refresh:lock', payload: {}, expires_at: new Date(Date.now() + 5 * 60_000).toISOString() });
      return json(await refreshDue());
    }

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    if (limited(ip)) return json({ error: 'rate limited' }, 429);

    if (body.op === 'resolve') {
      const category = str(body.category, 10);
      const title = str(body.title, 160);
      if (title.length < 2 || !Object.values(CLASS_TO_CATEGORY).includes(category)) return json({ error: 'unsupported request' }, 400);
      const titles = strs(body.titles, 6, 160);
      const creator = str(body.creator, 100) || undefined;
      const year = typeof body.year === 'number' ? body.year : undefined;
      const isbn = str(body.isbn, 20).replace(/[^0-9Xx]/g, '') || undefined;
      const variants = body.variants !== false;
      const cover = body.cover === true;
      const debug = body.debug === true;
      const key = `resolve:v2:${category}:${norm(title)}:${year ?? ''}:${norm(creator ?? '')}:${isbn ?? ''}:${variants ? 'v' : ''}${cover ? 'c' : ''}`;
      const run = () => resolve({ category, title, titles: [title, ...titles], creator, year, isbn, variants, cover });
      if (debug) {
        // Uncached, with a trace of what each source answered.
        trace = [];
        const out = await run();
        const t = trace;
        trace = null;
        return json({ ...out, trace: t });
      }
      return json(await remember(key, 30, 2, run));
    }

    if (body.op === 'episodes') {
      const titles = strs(body.titles, 5, 160);
      const tvmazeId = typeof body.tvmazeId === 'number' ? body.tvmazeId : /^\d+$/.test(str(body.tvmazeId, 12)) ? parseInt(str(body.tvmazeId, 12), 10) : undefined;
      if (!tvmazeId && !titles.length) return json({ error: 'unsupported request' }, 400);
      return json(await episodes({ tvmazeId, titles, year: typeof body.year === 'number' ? body.year : undefined }));
    }
    return json({ error: 'unsupported request' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : 'upstream error' }, 502);
  }
});
