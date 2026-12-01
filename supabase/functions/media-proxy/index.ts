// media-proxy: server-side access to catalogues that need secret keys (TMDB, IGDB).
// - keys never ship in the app bundle (TMDB_API_KEY, TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET)
// - responses are cached in public.api_cache and shared across all users, which keeps
//   us inside provider rate limits and makes repeated searches instant
// - results are mapped to OmniShelf's unified SearchResult / MediaDetails shapes
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

type Category = 'movie' | 'tv' | 'game' | 'anime';
interface SearchResult {
  key: string;
  provider: string;
  externalId: string;
  category: Category;
  title: string;
  altTitle?: string;
  year?: number;
  creator?: string;
  coverUrl?: string;
  popularity?: number;
  details?: Record<string, unknown>;
}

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

// ---------------------------------------------------------------- cache
async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const { data } = await db.from('api_cache').select('payload,expires_at').eq('key', key).maybeSingle();
  if (data && new Date(data.expires_at) > new Date()) return data.payload as T;
  const fresh = await load();
  await db.from('api_cache').upsert({ key, payload: fresh, expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString() });
  return fresh;
}

// ---------------------------------------------------------------- rate limit
// Best-effort, per isolate: 240 requests / minute / IP (cover enrichment sends bursts). Cache hits are cheap.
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

const yearOf = (d?: string | number | null) => {
  if (d == null || d === '') return undefined;
  const y = typeof d === 'number' ? new Date(d * 1000).getUTCFullYear() : parseInt(String(d).slice(0, 4), 10);
  return Number.isFinite(y) && y > 0 ? y : undefined;
};

// ---------------------------------------------------------------- TMDB
const TMDB = 'https://api.themoviedb.org/3';
const TMDB_ANIMATION = 16;
async function tmdb<T>(path: string): Promise<T> {
  const key = Deno.env.get('TMDB_API_KEY');
  if (!key) throw new Error('TMDB_API_KEY not set');
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${TMDB}${path}${sep}api_key=${key}`);
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json();
}

async function tmdbSearch(query: string): Promise<SearchResult[]> {
  const data = await tmdb<{ results?: Record<string, any>[] }>(`/search/multi?query=${encodeURIComponent(query)}&include_adult=false`);
  return (data.results ?? [])
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .slice(0, 10)
    .map((r) => {
      const title = r.title ?? r.name ?? '';
      const original = r.original_title ?? r.original_name;
      const isAnime = r.original_language === 'ja' && (r.genre_ids ?? []).includes(TMDB_ANIMATION);
      return {
        key: `tmdb:${r.media_type}:${r.id}`,
        provider: 'tmdb',
        externalId: `${r.media_type}:${r.id}`,
        category: isAnime ? 'anime' : r.media_type,
        title,
        altTitle: original && original !== title ? original : undefined,
        year: yearOf(r.release_date || r.first_air_date),
        coverUrl: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : undefined,
        popularity: Math.min(1, Math.log10((r.popularity ?? 0) + 1) / 3),
        details: { synopsis: r.overview || undefined },
      } as SearchResult;
    });
}

async function tmdbDetails(id: string) {
  const [type, num] = id.split(':');
  if (!['movie', 'tv'].includes(type) || !/^\d+$/.test(num)) throw new Error('bad id');
  const d = await tmdb<Record<string, any>>(`/${type}/${num}?append_to_response=credits`);
  const directors = (d.credits?.crew ?? []).filter((c: any) => c.job === 'Director').map((c: any) => c.name);
  return {
    synopsis: d.overview || undefined,
    genres: (d.genres ?? []).map((g: any) => g.name),
    runtimeMinutes: d.runtime ?? d.episode_run_time?.[0] ?? undefined,
    seasons: d.number_of_seasons ?? undefined,
    episodes: d.number_of_episodes ?? undefined,
    airingStatus: type === 'tv' ? d.status : undefined,
    writers: directors.length ? directors : undefined,
    url: `https://www.themoviedb.org/${type}/${num}`,
  };
}

// ---------------------------------------------------------------- IGDB
async function igdbToken(): Promise<string> {
  return cached('igdb:token', 3600 * 24 * 30, async () => {
    const id = Deno.env.get('TWITCH_CLIENT_ID');
    const secret = Deno.env.get('TWITCH_CLIENT_SECRET');
    if (!id || !secret) throw new Error('TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET not set');
    const res = await fetch(`https://id.twitch.tv/oauth2/token?client_id=${id}&client_secret=${secret}&grant_type=client_credentials`, { method: 'POST' });
    if (!res.ok) throw new Error(`Twitch token ${res.status}`);
    return (await res.json()).access_token as string;
  });
}

const IGDB_FIELDS =
  'name,first_release_date,cover.image_id,summary,url,total_rating_count,genres.name,platforms.abbreviation,platforms.name,involved_companies.developer,involved_companies.publisher,involved_companies.company.name';

async function igdb(body: string): Promise<Record<string, any>[]> {
  const res = await fetch('https://api.igdb.com/v4/games', {
    method: 'POST',
    headers: { 'Client-ID': Deno.env.get('TWITCH_CLIENT_ID')!, Authorization: `Bearer ${await igdbToken()}`, Accept: 'application/json' },
    body,
  });
  if (!res.ok) throw new Error(`IGDB ${res.status}`);
  return res.json();
}

function igdbDetails(g: Record<string, any>) {
  const companies = g.involved_companies ?? [];
  return {
    synopsis: g.summary || undefined,
    genres: (g.genres ?? []).map((x: any) => x.name),
    platforms: (g.platforms ?? []).map((x: any) => x.abbreviation ?? x.name),
    developer: companies.find((c: any) => c.developer)?.company?.name,
    publisher: companies.find((c: any) => c.publisher)?.company?.name,
    url: g.url,
  };
}

async function igdbSearch(query: string): Promise<SearchResult[]> {
  const safe = query.replace(/"/g, '');
  const games = await igdb(`search "${safe}"; fields ${IGDB_FIELDS}; where version_parent = null; limit 10;`);
  return games.map((g) => {
    const details = igdbDetails(g);
    return {
      key: `igdb:${g.id}`,
      provider: 'igdb',
      externalId: String(g.id),
      category: 'game',
      title: g.name,
      year: yearOf(g.first_release_date),
      creator: details.developer,
      coverUrl: g.cover?.image_id ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${g.cover.image_id}.jpg` : undefined,
      popularity: Math.min(1, Math.log10((g.total_rating_count ?? 0) + 1) / 3),
      details,
    } as SearchResult;
  });
}

async function igdbById(id: string) {
  if (!/^\d+$/.test(id)) throw new Error('bad id');
  const [g] = await igdb(`fields ${IGDB_FIELDS}; where id = ${id};`);
  return g ? igdbDetails(g) : undefined;
}

// ---------------------------------------------------------------- covers
// Best available cover for an item that no search result could supply one for.
// albums: iTunes -> Deezer, games: IGDB (if configured) -> Steam, film/series/anime: TMDB.
const normT = (x: string) =>
  x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(the|a|an) /, '');
/** Same title, or one is the other plus an edition/subtitle suffix. */
const similarTitle = (a: string, b: string) => {
  const x = normT(a);
  const y = normT(b);
  return !!x && !!y && (x === y || y.startsWith(x + ' ') || x.startsWith(y + ' '));
};
const samePerson = (a: string, b: string) => {
  const x = normT(a);
  const y = normT(b);
  return !!x && !!y && (x.includes(y) || y.includes(x));
};
async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
}

async function itunesAlbumCover(title: string, creator?: string) {
  const term = encodeURIComponent(`${title} ${creator ?? ''}`.trim());
  const d = await getJson(`https://itunes.apple.com/search?term=${term}&entity=album&limit=8`);
  const hit = (d.results ?? []).find((r: any) => similarTitle(title, r.collectionName ?? '') && (!creator || samePerson(r.artistName ?? '', creator)));
  return (hit?.artworkUrl100 as string | undefined)?.replace(/\/\d+x\d+bb\.(jpg|png)$/, '/600x600bb.$1');
}

async function deezerAlbumCover(title: string, creator?: string) {
  const term = encodeURIComponent(`${title} ${creator ?? ''}`.trim());
  const d = await getJson(`https://api.deezer.com/search/album?q=${term}&limit=8`);
  const hit = (d.data ?? []).find((r: any) => similarTitle(title, r.title ?? '') && (!creator || samePerson(r.artist?.name ?? '', creator)));
  return hit?.cover_big as string | undefined;
}

async function steamCover(title: string) {
  const d = await getJson(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&l=english&cc=us`);
  const hits = (d.items ?? []).filter((i: any) => i.type === 'app' && similarTitle(title, i.name ?? '')).slice(0, 3);
  for (const h of hits) {
    // Portrait capsule art only; not every app has it.
    const url = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${h.id}/library_600x900.jpg`;
    const head = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(4000) }).catch(() => null);
    if (head?.ok) return url;
  }
}

async function igdbCover(title: string, year?: number) {
  const hits = await igdbSearch(title);
  return hits.find((r) => similarTitle(title, r.title) && (!year || !r.year || Math.abs(r.year - year) <= 1) && r.coverUrl)?.coverUrl;
}

async function tmdbCover(category: string, title: string, year?: number) {
  const hits = await tmdbSearch(title);
  const ok = (r: SearchResult) =>
    (category === 'anime' ? true : r.category === category) &&
    (similarTitle(title, r.title) || (!!r.altTitle && similarTitle(title, r.altTitle))) &&
    (!year || !r.year || Math.abs(r.year - year) <= 1);
  return hits.find((r) => ok(r) && r.coverUrl)?.coverUrl;
}

async function findCover(category: string, title: string, year?: number, creator?: string): Promise<string | undefined> {
  const attempts: (() => Promise<string | undefined>)[] = [];
  if (category === 'album') attempts.push(() => itunesAlbumCover(title, creator), () => deezerAlbumCover(title, creator));
  if (category === 'game') {
    if (Deno.env.get('TWITCH_CLIENT_ID') && Deno.env.get('TWITCH_CLIENT_SECRET')) attempts.push(() => igdbCover(title, year));
    attempts.push(() => steamCover(title));
  }
  if (['movie', 'tv', 'anime'].includes(category) && Deno.env.get('TMDB_API_KEY')) attempts.push(() => tmdbCover(category, title, year));
  for (const attempt of attempts) {
    try {
      const url = await attempt();
      if (url) return url;
    } catch (e) {
      console.error('cover source failed', e instanceof Error ? e.message : e);
    }
  }
}

/** Found covers are kept 30 days, misses 2 days (a catalogue may add art later). */
async function cachedCover(key: string, load: () => Promise<string | undefined>): Promise<string | undefined> {
  const { data } = await db.from('api_cache').select('payload,expires_at').eq('key', key).maybeSingle();
  if (data && new Date(data.expires_at) > new Date()) return (data.payload as { url: string | null }).url ?? undefined;
  const url = await load();
  await db.from('api_cache').upsert({ key, payload: { url: url ?? null }, expires_at: new Date(Date.now() + (url ? 30 : 2) * 86400_000).toISOString() });
  return url;
}

// ---------------------------------------------------------------- handler
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (limited(ip)) return json({ error: 'rate limited' }, 429);

  let body: { op?: string; provider?: string; query?: string; id?: string; category?: string; title?: string; year?: number; creator?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }
  const { op, provider } = body;
  const query = (body.query ?? '').trim().slice(0, 120);
  const id = (body.id ?? '').slice(0, 40);

  try {
    if (op === 'cover') {
      const title = (body.title ?? '').trim().slice(0, 120);
      const category = (body.category ?? '').slice(0, 10);
      const creator = (body.creator ?? '').trim().slice(0, 80) || undefined;
      const year = typeof body.year === 'number' ? body.year : undefined;
      if (title.length < 2 || !['movie', 'tv', 'anime', 'game', 'album'].includes(category)) return json({ error: 'unsupported request' }, 400);
      const key = `cover:${category}:${normT(title)}:${year ?? ''}:${normT(creator ?? '')}`;
      return json({ coverUrl: (await cachedCover(key, () => findCover(category, title, year, creator))) ?? null });
    }
    if (op === 'search' && query.length >= 2) {
      const norm = query.toLowerCase();
      if (provider === 'tmdb') return json({ results: await cached(`tmdb:s:${norm}`, 86400, () => tmdbSearch(query)) });
      if (provider === 'igdb') return json({ results: await cached(`igdb:s:${norm}`, 86400, () => igdbSearch(query)) });
    }
    if (op === 'details' && id) {
      if (provider === 'tmdb') return json({ details: await cached(`tmdb:d:${id}`, 7 * 86400, () => tmdbDetails(id)) });
      if (provider === 'igdb') return json({ details: await cached(`igdb:d:${id}`, 7 * 86400, () => igdbById(id)) });
    }
    return json({ error: 'unsupported request' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : 'upstream error' }, 502);
  }
});
