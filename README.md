# OmniShelf

One place for everything you want to watch, read, play and hear: **movies, series, books, comics, games, music albums and anime**.
OmniShelf doesn't try to replace any one review site. It gives you a single library on top of all of them, with statuses, progress, ratings, notes, custom lists, Top 10s and stats.

**Stack:** Expo SDK 58 (React Native, TypeScript, Expo Router) for iOS, Android and web, plus Supabase (Postgres, Auth, Realtime, Edge Functions).

## Features

| Area | What it does |
|---|---|
| Universal search | One field searches all 7 categories. Results are grouped by category, with fixed tabs (All, Movies, Series, Books, Comics, Games, Music, Anime). It corrects typos via Wikipedia's suggestion and matches titles in other languages via Wikidata (*Édentől keletre* → *East of Eden*). Items already in your library are recognised in any language. |
| Statuses | Queue · In progress · Completed · Dropped, with category-aware labels (Watched/Read/Played/Listened). One-tap add to Queue from results; the chevron sets any other status. |
| Series episodes | Episode list from TVmaze, a checklist per season on the item page (tap = watched, long-press = everything up to here), "Up next" on Home shows the next unwatched aired episode of every series you follow. Progress and status follow the ticks: first episode starts the series, last one finishes it. |
| Progress | Episodes (anime), pages (books), issues (comics), % (games). Shows a "Continue" strip on Home with +1 buttons. Reaching the total completes the item automatically. |
| Ratings, notes, tags | 1–5 stars in any status, a private note, free-form tags (filterable in Library). |
| Lists | Custom lists that mix media types (e.g. "Summer in Japan"), plus a ranked Top 10 per category. |
| Details | A unified media model with synopsis, genres, runtime, seasons/episodes, pages/ISBN/publisher, chapters/volumes, platforms/developer, and album tracklists. |
| Import / export | Letterboxd (ZIP/CSV), Goodreads CSV, **Moly.hu** (the exported ZIP: readings → status/dates, reviews → rating on the 1–10 scale, copies → "owned", wishlist → Queue, shelves → tags; profile, messages, votes and badges are never read), and other book lists (CSV with any delimiter and Hungarian or English column names, JSON, XML) (to-read/currently-reading/read/DNF), OmniShelf JSON/CSV. Duplicates are merged across languages, and an item's status only ever moves forward. Full JSON backup and spreadsheet CSV export. |
| Title languages | Up to 12 stored title variants per item; you choose the display language. |
| Accounts & profiles | Email + password sign-up (name, password strength check, email confirmation), sign-in, forgot/reset password, private profile (name, @username, bio, initials avatar, member since, totals), profile editing, email and password change, sign-out, in-app account deletion. Apple/Google buttons appear only when listed in `EXPO_PUBLIC_AUTH_PROVIDERS`. The library also works without an account, and on sign-in the local library is synced up. Real-time sync across devices. "Stay signed in on this device" (on by default) keeps the session in persistent storage; turning it off keeps it for the current browser session only. A device's local library belongs to one account: signing in as someone else clears the previous account's local copy first, and signing out syncs, then clears it. Recognising a user by IP or device without a session is deliberately not supported (insecure). |
| Privacy | Opt-in anonymous analytics, privacy policy link, data export, in-app account deletion, clearing local data. |
| Design | Light-first, content-first minimal UI: white canvas, hairline separators instead of boxes and shadows, a strong type scale, monochrome primary actions, a floating translucent tab bar, bento-style stats and spring motion. Dark and System modes are opt-in (Profile → Appearance). Mixed cover shapes are shown whole in uniform frames over a blurred backdrop. |
| i18n | Every UI string lives in `src/i18n/en.ts` and goes through `t()`, with plurals and interpolation. Adding a language means adding one file. |

## Data sources

| Category | Source | Where it runs | Key |
|---|---|---|---|
| Movies, series | TMDB (via proxy); fallback TVmaze + iTunes | server / client | `TMDB_API_KEY` (server secret) |
| Books | Open Library | client | – |
| Comics | AniList (manga), Open Library (graphic novels), Wikidata | client | – |
| Games | IGDB (via proxy); fallback Wikidata (no covers) | server / client | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` |
| Music | MusicBrainz + Cover Art Archive | client | – |
| Anime | AniList | client | – |
| Cross-language titles | Wikidata | client | – |

### Covers

Every item gets a cover through a fixed chain, so nothing shows an empty box:

1. the catalogue's own cover from the search result;
2. the cover service (`media-proxy`, op `cover`, cached 30 days, misses 2 days): **albums** iTunes → Deezer, **games** IGDB (when keys are set) → Steam portrait art, **films / series / anime** TMDB;
3. a generated cover (deterministic gradient + title + category), which is also the fallback when an image fails to load.

Wikipedia infobox images were evaluated and rejected: they are non-free files and the API does not return them.

> The iTunes, Deezer, Steam and Google Books (last-resort book covers, good with local editions) sources are **unofficial / non-commercial-use** fallbacks. Replace them with licensed sources (IGDB partnership, TMDB commercial licence, a music metadata licence) before monetising.

### Covers you can fix yourself, and the review list

No automatic lookup is perfect (a Hungarian edition has no international record), so every item has **Change cover**:
pick any edition Open Library knows, upload an image from the device (shrunk to ~420 px and stored in the item, so it
syncs), or paste an https image address. A chosen cover is never replaced automatically; *Back to automatic* undoes it.
Items the lookup could not identify at all appear under **To review** (banner in the Library, link after an import):
pick the right match, search by hand or type an ISBN.

### Shared catalogue (`catalog` Edge Function)

Nobody has to refresh anything. Title variants (Wikidata), book covers (Open Library, then Google Books) and series
episode lists (TVmaze) are fetched **once on the server** and cached for every user (`api_cache`, `catalog_shows`).
Running series are refreshed every ~12 h by a `pg_cron` job (`catalog-refresh`, every 6 hours, only rows that are
due and still followed); finished shows rarely. Clients call `catalog` first and fall back to the public catalogues
directly when the backend is unavailable. The function sends a `User-Agent` identifying the app. Google Books answers
HTTP 429 without an API key: add a key as an Edge Function secret before relying on it.

Keyed catalogues go through the `media-proxy` Edge Function, which does three things:
- keeps the keys out of the app bundle;
- caches responses in `api_cache` for all users (24 h for searches, 7 days for details), which keeps us inside rate limits;
- returns results already mapped to the unified model.

Keyless catalogues are called from the device, so each device stays inside its own rate limits. Centralising MusicBrainz, for example, would hit its 1 request/second limit.

> **Licensing before a commercial launch.** TMDB's free licence excludes commercial use, so a monetised app needs a written agreement. IGDB asks commercial users for a partnership. AniList is free below $150/month revenue. Comic Vine and Google Books were deliberately left out, because Comic Vine is non-commercial only and Google Books forbids charging without permission. Spotify's Web API is effectively closed to new apps.

## Run locally

```bash
npm install
cp .env.example .env.local   # optional: Supabase URL + publishable key
npx expo start               # Expo Go for quick checks; press w for web
npm test                     # vitest unit tests
npm run typecheck
npx expo lint
```

Native modules (Apple Sign-In and others) need a development build: `npx eas-cli@latest build --profile development`.

## Web deployment (Cloudflare Pages)

Live at **https://omnishelf.pages.dev** (project `omnishelf`).

```bash
npm run build:cloudflare   # web export + single-file Pages worker (pages-worker/_worker.js)
```

The deployment is created with one API call (`POST /accounts/<id>/pages/projects/omnishelf/deployments`, with
`manifest={}` and the `_worker.js` file). The worker serves every file from memory and falls back to `index.html`
for client-side routes. This "advanced mode" avoids the separate asset-upload step. That step needs a
short-lived upload token, which proxies that inject API credentials break. On a normal machine,
`npx wrangler pages deploy dist --project-name omnishelf` works as well.

## Sign-in providers, privacy policy, domain

- **Google / Apple sign-in:** prepared; step-by-step setup in [`docs/auth-providers.md`](docs/auth-providers.md) (includes `scripts/apple-client-secret.mjs`). Buttons appear when `EXPO_PUBLIC_AUTH_PROVIDERS` lists them.
- **Privacy policy:** public page at `/privacy-policy` (text in `src/content/privacyPolicy.ts`). It stays "coming soon" until `EXPO_PUBLIC_OPERATOR_NAME` and `EXPO_PUBLIC_CONTACT_EMAIL` are set in the build. Have it reviewed by a lawyer before a commercial launch.
- **Custom domain:** buy it (e.g. Cloudflare Registrar), add it under Pages → omnishelf → Custom domains, then add the new address to Supabase → Authentication → URL Configuration.

## Backend setup (Supabase)

1. Create a project (EU region recommended for GDPR), then link it: `npx supabase link --project-ref <ref>`.
2. Apply the schema with `npx supabase db push`. This runs `supabase/migrations/*`: tables, RLS, realtime, LWW triggers, entitlements, analytics, cache.
3. Set the server secrets: `npx supabase secrets set TMDB_API_KEY=… TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=…`
4. Deploy the functions: `npx supabase functions deploy media-proxy --no-verify-jwt` and `npx supabase functions deploy delete-account`.
5. Configure Auth:
   - enable the Email, Apple and Google providers;
   - add the redirect URLs `omnishelf://auth-callback` and your web origin.
6. Auth → URL Configuration: set Site URL to `https://omnishelf.pages.dev` and add redirect URLs `https://omnishelf.pages.dev/**` and `omnishelf://**` (email confirmation, password reset and email-change links land there). For production email volume, configure custom SMTP.
7. Put `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` (or in EAS environment variables).

## Architecture

```
src/app/                 Expo Router screens: (tabs) home|library|lists|stats|profile, item/[id], list/[id],
                         auth, settings, import-export, privacy
src/components/          Design-system primitives (ui.tsx), Artwork, media cards/rows, search results
src/theme/               Dark/light palettes, type scale, useTheme
src/i18n/                Dictionaries + t()
src/store/               shelf (library, lists, sync metadata, v1→v3 migration), settings, auth
src/lib/search/          Multi-provider search, ranking, dedupe, typo/translation resolution, proxy client
src/lib/details.ts       Rich metadata per source
src/lib/sync.ts          Local-first push/pull + realtime
src/lib/io/              CSV parser, importers, exporters, file pick/share
src/lib/monetization.ts  Entitlements (free/Pro), RevenueCat-ready, all features open for now
src/lib/analytics.ts     Opt-in anonymous events
supabase/                Migrations, Edge Functions (media-proxy, delete-account), CLI config
tests/                   vitest unit tests (pure logic)
```

**Sync model.**
- Each entity is one row (`data` jsonb + indexed columns), keyed by `(user_id, id)`.
- Conflicts are resolved last-writer-wins on the client `updated_at`, enforced by a trigger.
- Deletions sync as tombstones.
- Devices pull by `server_updated_at`.

## Monetization readiness (not active)

`MONETIZATION_ENABLED = false`, so every feature is open.

**Free tier:** unlimited library, search, statuses, import/export, sync.

**Pro:** unlimited custom lists and tags, detailed stats, themes, advanced filters.

Screens only call `canUse()` / `limitFor()`. The `entitlements` table is in place and RLS lets each user read only their own row. Activation needs three steps: add RevenueCat, add a webhook function that writes `entitlements`, then flip the flag.

## Before store submission

- Publish a privacy policy and set `EXPO_PUBLIC_PRIVACY_POLICY_URL`.
- Add TMDB/IGDB attribution in the app.
- Get commercial agreements once monetised.
- Configure Apple/Google OAuth.
- Use your own Apple Developer and Google Play accounts for TestFlight / Internal testing (`eas build` + `eas submit`).
