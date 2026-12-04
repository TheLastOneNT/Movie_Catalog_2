# Movie Catalog

A bilingual, private household movie library: one shared rating per title (half stars), viewing dates and history, series seasons, a watchlist, notes and a "what should we watch?" picker.

## Architecture

- **Source control:** GitHub
- **Frontend:** Next.js static export
- **API:** Cloudflare Worker
- **Database:** Cloudflare D1 (SQLite)
- **Hosting:** Cloudflare Workers Static Assets
- **Access:** the whole catalog is private. One shared household key (`ACCESS_KEY`) opens an HTTP-only session cookie; ten wrong keys from one IP within 15 minutes lock that IP out for the rest of the window
- **Cost target:** Cloudflare Free plan
- **Installability:** progressive web app metadata for adding the catalog to an iPhone or Android home screen without an app store

The published application does not depend on ChatGPT. GitHub remains the canonical source, and Cloudflare can automatically rebuild and deploy the site after each accepted change.

## Local development

Requirements: Node.js 22 or newer.

```bash
npm ci
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run preview
```

The example access key is intentionally not committed. Replace it in `.dev.vars` before local use.

## Checks

```bash
npm run check
npx wrangler deploy --dry-run --outdir .wrangler-dry-run
```

## First production deployment

1. Create a free Cloudflare account.
2. Authenticate Wrangler with `npx wrangler login`.
3. Create the database with `npx wrangler d1 create movie-catalog-db`.
4. Copy the returned database ID into `wrangler.jsonc`.
5. Apply the schema with `npm run db:migrate:remote`.
6. Create a long household access key with `npx wrangler secret put ACCESS_KEY`.
7. Deploy with `npm run deploy`.
8. In Cloudflare Workers Builds, connect this GitHub repository to enable automatic deployments from `main`.

The free `workers.dev` address works immediately. A custom domain can be connected later without changing the application code.

## Data model

- `movies`: Russian and English metadata, category, poster, release year, and collection order.
- `movie_progress`: shared household status, 1–5 rating, favorite flag, last viewing date, watch count, and notes.
- `watch_history`: a durable record of individual viewing dates.
- `movie_posters`: phone-uploaded poster images, resized in the browser before being stored in D1.

New titles can be added from the catalog header after entering the household key. Poster files are converted to WebP and reduced before upload, and the Worker enforces a 1.5 MB limit per image.

Schema changes are versioned in `migrations/`. Never edit an already-applied migration; add a new migration instead.

## Backups

The footer includes a JSON export; restore lives in the collection info dialog (ⓘ) under Maintenance. Cloudflare D1 also supports point-in-time recovery within the retention period provided by the active plan.

## Security

- Never commit `.dev.vars`, access keys, API tokens, or database credentials.
- The shared key is transmitted only over HTTPS in production and becomes an HTTP-only session cookie.
- Rotate any credential that has previously appeared in a public repository.

## Family edition v3 — deployment checklist

Family profiles have independent ratings, favorites and notes. Watching events can be attributed to either or both. **Legacy watch records are preserved, not guessed.**

**DO NOT MERGE WITHOUT THE DB MIGRATION.** First export JSON and create a separate full Cloudflare D1 recovery point (including uploaded poster BLOBs). Apply additive `migrations/0003_family_profiles.sql` with `npm run db:migrate:remote` before deploying the new Worker. The catalog now requires the existing household `ACCESS_KEY` to read or write.

On iPhone: open the deployed site in Safari, tap Share → Add to Home Screen. A service worker caches public app assets for offline reopening, but not private API data. Browser local storage may keep an offline copy of the catalog on an authenticated device; clear website data if removing access.

**v3 JSON backups** include personal ratings, viewing attendance, and uploaded D1 poster BLOBs. A validated import preview and explicitly confirmed transactional full replacement are available in the footer. Legacy static posters still depend on the checked-in /public/posters assets. Keep a separate D1 recovery point before a restore. Earlier v1/v2 JSON exports are intentionally not accepted as full backups.

## Optional TMDB auto-fill

To enable optional movie/series search when adding a title, obtain an **API Read Access Token** from The Movie Database and configure it as a Cloudflare Worker secret: `npx wrangler secret put TMDB_READ_TOKEN`. Do not commit the token. All TMDB requests go through the Worker, and nothing is shared in the public frontend. TMDB is free for qualifying noncommercial uses with attribution; review its terms. Poster files are copied into D1 when possible, otherwise a TMDB image URL remains as fallback. Manual addition works without any TMDB token. https://developer.themoviedb.org/docs/faq

## v6 — deployment checklist

1. Export a JSON backup (footer) as usual.
2. Apply the additive migration **before** merging: `npm run db:migrate:remote` (creates `movie_poster_thumbs` and `login_failures`; no existing table or row changes). The Worker degrades safely if it runs before the migration: no thumbnails and no login lock-out, nothing breaks.
3. Merge to `main` (Cloudflare Workers Builds deploys automatically).
4. Open ⓘ → Maintenance → "Create previews" once, so uploaded D1 posters get light grid copies. Static posters already ship with `public/posters/thumb/*.webp`.

What changed for the household: half-star ratings (★4,5); the score of the latest *rated* viewing stays visible after an unrated rewatch; the picker can choose from new titles, long-unseen titles, favourites (★4+) or the watchlist; each open card has its own address (`?movie=ID`) and closes with the Back gesture.
