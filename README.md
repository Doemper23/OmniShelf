# OmniShelf

One shelf for everything you want to watch, read and hear: movies, TV series, books, comics, albums and anime.
OmniShelf isn't a social review site. It's the single watchlist that sits on top of all of them.

Built with **Expo (React Native) + TypeScript + Expo Router**, so the same codebase ships to iOS, Android and web.

## Features (MVP)

- **Shelf (home):** type a title in the centre field. OmniShelf queries every catalogue at once and shows every match across categories (e.g. *East of Eden* → the novel, the 1955 film, the series). You put the one you want on the shelf.
- **Typo correction and other languages:** *"est of edn"* and the Hungarian title *"Édentől keletre"* both resolve to *East of Eden*. Typos are corrected with Wikipedia's spelling suggestion. Titles in other languages are matched through Wikidata labels in every language.
- **Finished / rating / notes:** mark anything as watched, read or listened, rate it 1–5★ and keep a note.
- **Profile:** per-category counts, plus "On the shelf" vs "Finished" lists.
- **Stats:** totals, finished by category, last 12 months, the item that has waited longest.
- **Top 10:** an ordered list for each category.
- **Import:** Letterboxd (the full export ZIP or individual CSVs), Goodreads library CSV, and OmniShelf backups. Duplicates are merged even across languages, and the status is only ever upgraded (finished beats want-to). Your own ratings and notes are kept, and re-importing the same file changes nothing.
- **Export:** a full JSON backup (re-importable, Top 10s included) and a spreadsheet CSV with one column per title language. Native platforms use the share sheet; web downloads the file.
- **Title language variants:** each item stores its title in up to 12 languages (Wikidata labels). You choose the display language in Settings. Duplicate detection and shelf search work in any language, so *Jenseits von Eden* finds *Édentől keletre*. Imported items get their covers and translated titles filled in gradually in the background (`src/lib/enrich.ts`).

## Data sources

| Category | Source | Key needed |
|---|---|---|
| Books (+ graphic novels) | Open Library | no |
| Movies & TV | TMDB if `EXPO_PUBLIC_TMDB_API_KEY` is set, else TVmaze (TV) + iTunes Search (movies) | optional |
| Anime, manga (→ comics) | AniList GraphQL | no |
| Albums | MusicBrainz + Cover Art Archive | no (1 req/s) |
| Cross-language titles | Wikidata | no |
| Spelling | Wikipedia search suggestion | no |

Search logic: `src/lib/search/` (orchestrator `index.ts`, ranking/dedupe `rank.ts`, one file per provider).
Every provider is optional: failures are counted and shown to the user but never break a search.

Before a commercial launch, review each API's terms. TMDB requires attribution and a commercial agreement for commercial use. MusicBrainz asks for a contact in the User-Agent (`src/lib/search/http.ts`).

## Run

```bash
npm install
npx expo start        # scan the QR code with Expo Go, or press w for web
npm test              # unit tests (vitest)
npm run typecheck
```

Native store builds: `npx eas-cli@latest build -p ios|android` (EAS, no local Xcode/Android Studio required).

## Architecture

```
src/app/            Expo Router screens: (tabs)/index|top|stats|profile, item/[id] modal
src/components/     Shelf visuals (Plank, Cover/spine fallback, ShelfRow), search results
src/lib/search/     Multi-provider search, ranking, dedupe, typo/translation resolution
src/lib/io/         CSV parser, importers (Letterboxd/Goodreads/OmniShelf), exporters, file pick/share
src/lib/languages.ts, dedupe.ts, enrich.ts   Title variants, language-independent duplicates, background enrichment
src/lib/stats.ts    Pure stats computation
src/lib/monetization.ts  Feature gate seam (everything unlocked for now)
src/store/shelf.ts  Zustand store persisted to AsyncStorage (local-first)
```

## Roadmap / monetization seams

- `canUse(feature)` in `src/lib/monetization.ts` is already the single gate for Pro features (cloud sync, advanced stats, themes, import/export). Planned: RevenueCat subscriptions, which need a development build instead of Expo Go.
- Cloud sync: the store is local-first and versioned (`omnishelf-v1`). A backend (e.g. Supabase) can sync `items` and `topLists` as-is.
- Further importers worth adding: MyAnimeList XML, Trakt, Spotify saved albums.
