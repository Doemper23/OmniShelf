/**
 * Demo mode (EXPO_PUBLIC_DEMO=1): an offline build for previews where no network is
 * available (e.g. a sandboxed web preview). It swaps the live catalogues for a small
 * built-in catalogue and seeds a sample library on first launch. Covers are generated
 * SVG artwork, clearly not real posters.
 */
import type { IncomingCollection, IncomingItem } from '@/store/shelf';
import { Category, MediaDetails, PhysicalFormat, SearchResult, Status } from '@/types';
import type { SearchDeps } from './search';
import { titleSimilarity } from './text';

export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

/** Bump when the sample library changes, so existing previews merge in the new seed. */
const DEMO_SEED_VERSION = '3';
const SEED_KEY = 'omnishelf-demo-seed';

export function demoSeedNeeded(libraryEmpty: boolean): boolean {
  try {
    const seen = globalThis.localStorage?.getItem(SEED_KEY);
    globalThis.localStorage?.setItem(SEED_KEY, DEMO_SEED_VERSION);
    return libraryEmpty || seen !== DEMO_SEED_VERSION;
  } catch {
    return libraryEmpty;
  }
}

type Entry = [slug: string, category: Category, title: string, year: number, creator: string, extra?: { titles?: Record<string, string>; details?: MediaDetails }];

const CATALOGUE: Entry[] = [
  ['dune-2021', 'movie', 'Dune', 2021, 'Denis Villeneuve', { titles: { en: 'Dune', hu: 'Dűne' }, details: { genres: ['Science fiction'], runtimeMinutes: 155 } }],
  ['dune-part-two', 'movie', 'Dune: Part Two', 2024, 'Denis Villeneuve', { titles: { en: 'Dune: Part Two', hu: 'Dűne: Második rész' }, details: { genres: ['Science fiction'], runtimeMinutes: 166 } }],
  ['east-of-eden-1955', 'movie', 'East of Eden', 1955, 'Elia Kazan', { titles: { en: 'East of Eden', hu: 'Édentől keletre' }, details: { genres: ['Drama'] } }],
  ['perfect-days', 'movie', 'Perfect Days', 2023, 'Wim Wenders', { details: { genres: ['Drama'] } }],
  ['past-lives', 'movie', 'Past Lives', 2023, 'Celine Song', { details: { genres: ['Drama', 'Romance'] } }],
  ['blade-runner-2049', 'movie', 'Blade Runner 2049', 2017, 'Denis Villeneuve', { details: { genres: ['Science fiction'] } }],
  ['severance', 'tv', 'Severance', 2022, 'Apple TV+', { details: { genres: ['Thriller', 'Science fiction'] } }],
  ['east-of-eden-1981', 'tv', 'East of Eden', 1981, 'ABC', { titles: { en: 'East of Eden', hu: 'Édentől keletre' }, details: { genres: ['Drama'], airingStatus: 'Ended' } }],
  ['shogun', 'tv', 'Shōgun', 2024, 'FX', { details: { genres: ['Drama', 'History'] } }],
  ['the-bear', 'tv', 'The Bear', 2022, 'FX', { details: { genres: ['Comedy', 'Drama'] } }],
  ['dark', 'tv', 'Dark', 2017, 'Netflix', { details: { genres: ['Mystery', 'Science fiction'], airingStatus: 'Ended' } }],
  ['east-of-eden-book', 'book', 'East of Eden', 1952, 'John Steinbeck', { titles: { en: 'East of Eden', hu: 'Édentől keletre', de: 'Jenseits von Eden' }, details: { genres: ['Classics', 'Family saga'] } }],
  ['dune-book', 'book', 'Dune', 1965, 'Frank Herbert', { titles: { en: 'Dune', hu: 'A Dűne', de: 'Der Wüstenplanet' }, details: { genres: ['Science fiction'] } }],
  ['pachinko', 'book', 'Pachinko', 2017, 'Min Jin Lee', { details: { genres: ['Historical fiction'] } }],
  ['fellowship', 'book', 'The Fellowship of the Ring', 1954, 'J. R. R. Tolkien', { titles: { en: 'The Fellowship of the Ring', hu: 'A Gyűrű Szövetsége' }, details: { genres: ['Fantasy'] } }],
  ['klara', 'book', 'Klara and the Sun', 2021, 'Kazuo Ishiguro', { titles: { en: 'Klara and the Sun', hu: 'Klara és a Nap' }, details: { genres: ['Literary fiction'] } }],
  ['hail-mary', 'book', 'Project Hail Mary', 2021, 'Andy Weir', { details: { genres: ['Science fiction'] } }],
  ['maus', 'comic', 'Maus', 1986, 'Art Spiegelman', { details: { genres: ['Memoir', 'History'] } }],
  ['watchmen', 'comic', 'Watchmen', 1986, 'Alan Moore', { details: { genres: ['Superhero'] } }],
  ['saga', 'comic', 'Saga', 2012, 'Brian K. Vaughan', { details: { genres: ['Space opera'] } }],
  ['persepolis', 'comic', 'Persepolis', 2000, 'Marjane Satrapi', { details: { genres: ['Memoir'] } }],
  ['vagabond', 'comic', 'Vagabond', 1998, 'Takehiko Inoue', { details: { genres: ['Historical', 'Manga'] } }],
  ['outer-wilds', 'game', 'Outer Wilds', 2019, 'Mobius Digital', { details: { genres: ['Adventure', 'Puzzle'], platforms: ['PC', 'PS4', 'XONE', 'Switch'] } }],
  ['hades', 'game', 'Hades', 2020, 'Supergiant Games', { details: { genres: ['Roguelike', 'Action'], platforms: ['PC', 'Switch', 'PS5'] } }],
  ['elden-ring', 'game', 'Elden Ring', 2022, 'FromSoftware', { details: { genres: ['Action RPG'], platforms: ['PC', 'PS5', 'XSX'] } }],
  ['disco-elysium', 'game', 'Disco Elysium', 2019, 'ZA/UM', { details: { genres: ['RPG'], platforms: ['PC', 'PS5', 'Switch'] } }],
  ['dune-awakening', 'game', 'Dune: Awakening', 2025, 'Funcom', { details: { genres: ['Survival', 'MMO'], platforms: ['PC'] } }],
  ['kind-of-blue', 'album', 'Kind of Blue', 1959, 'Miles Davis', { details: { genres: ['Jazz'] } }],
  ['blonde', 'album', 'Blonde', 2016, 'Frank Ocean', { details: { genres: ['R&B'] } }],
  ['abbey-road', 'album', 'Abbey Road', 1969, 'The Beatles', { details: { genres: ['Rock'] } }],
  ['dune-ost', 'album', 'Dune (Original Motion Picture Soundtrack)', 2021, 'Hans Zimmer', { details: { genres: ['Soundtrack'] } }],
  ['in-rainbows', 'album', 'In Rainbows', 2007, 'Radiohead', { details: { genres: ['Alternative'] } }],
  ['frieren', 'anime', "Frieren: Beyond Journey's End", 2023, 'Madhouse', { details: { genres: ['Fantasy', 'Adventure'], episodes: 28 } }],
  ['cowboy-bebop', 'anime', 'Cowboy Bebop', 1998, 'Sunrise', { details: { genres: ['Sci-fi', 'Action'], episodes: 26 } }],
  ['spirited-away', 'anime', 'Spirited Away', 2001, 'Studio Ghibli', { titles: { en: 'Spirited Away', hu: 'Chihiro Szellemországban' }, details: { genres: ['Fantasy'], runtimeMinutes: 125 } }],
  ['eden-of-the-east', 'anime', 'Eden of the East', 2009, 'Production I.G', { details: { genres: ['Mystery', 'Thriller'], episodes: 11 } }],
  ['attack-on-titan', 'anime', 'Attack on Titan', 2013, 'Wit Studio', { details: { genres: ['Action', 'Dark fantasy'] } }],
];

const HUES: Record<Category, number> = { movie: 0, tv: 212, book: 150, comic: 42, game: 265, album: 320, anime: 186 };

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** Generated cover art: a soft mesh gradient with the title set in a clean sans. Clearly artwork, not a real poster. */
function cover(slug: string, category: Category, title: string): string {
  const h0 = (HUES[category] + (hash(slug) % 50) - 25 + 360) % 360;
  const h1 = (h0 + 40 + (hash(slug + 'b') % 60)) % 360;
  const h2 = (h0 + 180 + (hash(slug + 'c') % 40)) % 360;
  const square = category === 'album';
  const w = 300;
  const hgt = square ? 300 : 450;
  const words = title.split(' ');
  const lines: string[] = [];
  for (const w2 of words) {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + w2).length <= 14) lines[lines.length - 1] = last + ' ' + w2;
    else lines.push(w2);
  }
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&#39;');
  const shown = lines.slice(0, 3);
  const text = shown
    .map((l, i) => `<text x="22" y="${hgt - 26 - (shown.length - 1 - i) * 31}" font-family="Inter,Helvetica,Arial,sans-serif" font-size="28" font-weight="700" letter-spacing="-0.8" fill="white">${esc(l)}</text>`)
    .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hgt}" viewBox="0 0 ${w} ${hgt}"><defs>` +
    `<radialGradient id="a" cx="0.2" cy="0.15" r="0.9"><stop offset="0" stop-color="hsl(${h1},85%,72%)"/><stop offset="1" stop-color="hsl(${h1},85%,72%)" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="b" cx="0.9" cy="0.55" r="0.8"><stop offset="0" stop-color="hsl(${h2},80%,66%)" stop-opacity=".85"/><stop offset="1" stop-color="hsl(${h2},80%,66%)" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="d" x1="0" y1="0.55" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>` +
    `</defs><rect width="${w}" height="${hgt}" fill="hsl(${h0},70%,42%)"/><rect width="${w}" height="${hgt}" fill="url(#a)"/><rect width="${w}" height="${hgt}" fill="url(#b)"/><rect width="${w}" height="${hgt}" fill="url(#d)"/>` +
    `<text x="22" y="34" font-family="Inter,Helvetica,Arial,sans-serif" font-size="11" font-weight="600" letter-spacing="1.6" fill="white" fill-opacity=".8">${category.toUpperCase()}</text>${text}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const demoCatalogue: SearchResult[] = CATALOGUE.map(([slug, category, title, year, creator, extra]) => ({
  key: `demo:${slug}`,
  provider: 'demo',
  externalId: slug,
  category,
  title,
  year,
  creator,
  titles: extra?.titles,
  details: extra?.details,
  coverUrl: cover(slug, category, title),
  popularity: 0.5,
}));

function matches(r: SearchResult, q: string) {
  return Math.max(...[r.title, ...Object.values(r.titles ?? {})].map((t) => titleSimilarity(q, t)));
}

/** Search dependencies that never touch the network. */
export const demoDeps: SearchDeps = {
  resolve: async (q) => {
    const hits = demoCatalogue.filter((r) => matches(r, q) >= 0.8);
    return { englishTitles: Array.from(new Set(hits.map((r) => r.titles?.en ?? r.title))), results: [] };
  },
  suggest: async () => undefined,
  providers: [async (q) => demoCatalogue.filter((r) => matches(r, q) >= 0.5)],
  singleShotProviders: [],
};

const DAY = 86_400_000;
type Seed = [slug: string, status: Status, opts?: { daysAgo?: number; rating?: number; tags?: string[]; progress?: number; total?: number; own?: PhysicalFormat }];
const SEED: Seed[] = [
  ['dune-part-two', 'completed', { daysAgo: 12, rating: 5, tags: ['sci-fi'], own: 'uhd' }],
  ['east-of-eden-book', 'in_progress', { daysAgo: 6, progress: 212, total: 601, tags: ['classics'], own: 'hardcover' }],
  ['severance', 'in_progress', { daysAgo: 3, progress: 4, total: 19 }],
  ['frieren', 'in_progress', { daysAgo: 2, progress: 9, total: 28, own: 'bluray' }],
  ['outer-wilds', 'queue', { tags: ['sci-fi'], own: 'disc' }],
  ['kind-of-blue', 'queue', { own: 'vinyl' }],
  ['pachinko', 'queue', { own: 'paperback' }],
  ['perfect-days', 'queue', { tags: ['japan'], own: 'bluray' }],
  ['maus', 'completed', { daysAgo: 70, rating: 5, own: 'tpb' }],
  ['hades', 'completed', { daysAgo: 130, rating: 4, own: 'cartridge' }],
  ['blonde', 'completed', { daysAgo: 40, rating: 5, own: 'vinyl' }],
  ['cowboy-bebop', 'dropped', { rating: 3, own: 'dvd' }],
  ['saga', 'queue', { tags: ['sci-fi'], own: 'tpb' }],
  ['shogun', 'queue', { tags: ['japan'] }],
  ['dune-book', 'completed', { daysAgo: 300, rating: 5, tags: ['sci-fi'], own: 'paperback' }],
  ['fellowship', 'completed', { daysAgo: 400, rating: 5, own: 'hardcover' }],
  ['klara', 'completed', { daysAgo: 200, rating: 4, own: 'paperback' }],
  ['hail-mary', 'queue', { tags: ['sci-fi'], own: 'hardcover' }],
  ['abbey-road', 'completed', { daysAgo: 500, rating: 5, own: 'vinyl' }],
  ['in-rainbows', 'completed', { daysAgo: 160, rating: 5, own: 'cd' }],
  ['watchmen', 'completed', { daysAgo: 260, rating: 4, own: 'tpb' }],
  ['persepolis', 'queue', { own: 'tpb' }],
  ['elden-ring', 'dropped', { rating: 4, own: 'disc' }],
  ['disco-elysium', 'completed', { daysAgo: 90, rating: 5, own: 'disc' }],
  ['blade-runner-2049', 'completed', { daysAgo: 220, rating: 5, tags: ['sci-fi'], own: 'uhd' }],
  ['spirited-away', 'completed', { daysAgo: 600, rating: 5, own: 'bluray' }],
];

export function demoSeed(now = Date.now()): { items: IncomingItem[]; collections: IncomingCollection[] } {
  const items: IncomingItem[] = SEED.map(([slug, status, o = {}], i) => {
    const r = demoCatalogue.find((x) => x.externalId === slug)!;
    const at = now - (o.daysAgo ?? 20 + i) * DAY;
    const unit = status === 'in_progress' ? (r.category === 'book' ? 'page' : 'episode') : undefined;
    return {
      id: slug,
      sourceKey: r.key,
      category: r.category,
      title: r.title,
      titles: r.titles,
      year: r.year,
      creator: r.creator,
      coverUrl: r.coverUrl,
      details: r.details,
      detailsFetchedAt: now,
      enrichedAt: now,
      status,
      addedAt: at - 20 * DAY,
      startedAt: status === 'in_progress' || status === 'completed' ? at - 5 * DAY : undefined,
      finishedAt: status === 'completed' ? at : undefined,
      rating: o.rating,
      tags: o.tags,
      owned: o.own ? true : undefined,
      format: o.own,
      progress: unit ? { unit, current: o.progress ?? 0, total: o.total } : undefined,
    };
  });
  const collections: IncomingCollection[] = [
    { kind: 'list', name: 'Sci-fi weekend', description: 'Space, time and loops', itemIds: ['dune-part-two', 'outer-wilds', 'severance', 'saga'] },
    { kind: 'list', name: 'Trip to Japan', description: 'Before the flight', itemIds: ['perfect-days', 'shogun', 'frieren'] },
    { kind: 'top10', name: 'Top 10', category: 'movie', itemIds: ['dune-part-two'] },
  ];
  return { items, collections };
}
