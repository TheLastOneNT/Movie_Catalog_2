import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isValidRating, formatRating, RATING_STEPS } from "../lib/ratings.js";
import { pickerPool } from "../lib/picker.js";
import { posterSrc } from "../lib/posters.js";
import { normalizeProgressPatch } from "../worker/progress.js";
import { validateBackup } from "../worker/backup.js";

const worker = await readFile(new URL("../worker/index.js", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/0008_thumbs_and_login_guard.sql", import.meta.url), "utf8");
const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");

test("half-star ratings are accepted, anything else is rejected", () => {
  assert.deepEqual(RATING_STEPS, [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);
  for (const value of RATING_STEPS) assert.ok(isValidRating(value));
  for (const value of [0, 0.5, 3.3, 5.5, 6, "4", null, NaN, Infinity]) assert.equal(isValidRating(value), false);
  assert.equal(formatRating(4.5), "4,5");
  assert.equal(formatRating(4.5, "en-US"), "4.5");
  assert.equal(formatRating(4), "4");
  assert.equal(normalizeProgressPatch({ rating: 3.5 }).value.rating, 3.5);
  assert.throws(() => normalizeProgressPatch({ rating: 3.25 }));
});

test("an unrated rewatch keeps the earlier movie rating", () => {
  assert.match(worker, /wh\.movie_id=m\.id AND wh\.rating IS NOT NULL/);
  assert.match(worker, /if \(rating !== null\) await registerRating\(env,movieId,rating,"watch",row\.id\);/);
  // Series subquery is scoped to its own movie instead of scanning every season viewing.
  assert.match(worker, /WHERE sv\.movie_id=m\.id AND sv\.finished_at IS NOT NULL/);
});

test("backups accept half stars and series averages", () => {
  const snapshot = {
    schemaVersion: 5, seriesCycles: [], seasonViewings: [], ratingChanges: [], profiles: [{ id: 1, name: "A" }, { id: 2, name: "B" }],
    movies: [{ id: 1, category: "series", title: "X", collectionOrder: 1, members: {},
      progress: { status: "watched", rating: 3.7, isFavorite: false, lastWatchedAt: null, watchCount: 1, notes: "" } }],
    watchHistory: [{ id: 1, movieId: 1, watchedAt: "2026-01-01T12:00:00.000Z", rating: 4.5 }],
    watchAttendance: [], moviePosters: [],
  };
  assert.doesNotThrow(() => validateBackup(snapshot));
  snapshot.watchHistory[0].rating = 4.2;
  assert.throws(() => validateBackup(snapshot));
});

test("picker modes choose from the right shelf", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  const movie = (id, status, rating, last, flagged = false) => ({ id, flagged, progress: { status, rating, lastWatchedAt: last } });
  const movies = [
    movie(1, "unwatched", null, null, true),
    movie(2, "watched", 5, "2024-01-01T00:00:00Z"),
    movie(3, "watched", 3, "2026-11-01T00:00:00Z"),
    movie(4, "watched", 4, "2026-06-01T00:00:00Z", true),
  ];
  const ids = (mode) => pickerPool(movies, mode, { now, wantsToWatch: (m) => m.flagged }).map((m) => m.id);
  assert.deepEqual(ids("any"), [1, 2, 3, 4]);
  assert.deepEqual(ids("new"), [1]);
  assert.deepEqual(ids("favorites"), [2, 4]);
  assert.deepEqual(ids("forgotten"), [2]);
  assert.deepEqual(ids("watchlist"), [1, 4]);
  // A young library still offers its oldest viewings.
  const young = movies.filter((m) => m.id !== 2);
  assert.deepEqual(pickerPool(young, "forgotten", { now }).map((m) => m.id), [4]);
});

test("grid uses light previews, details keep the full poster", () => {
  assert.equal(posterSrc({ poster: "/posters/Dune.jpg" }, "thumb"), "/posters/thumb/Dune.webp");
  assert.equal(posterSrc({ poster: "/posters/Dune.jpg" }), "/posters/Dune.jpg");
  assert.equal(posterSrc({ poster: "https://image.tmdb.org/t/p/w342/a.jpg" }, "thumb"), "https://image.tmdb.org/t/p/w185/a.jpg");
  assert.equal(posterSrc({ poster: "/api/posters/7", posterVersion: "2026-01-01 10:00:00" }, "thumb"),
    "/api/posters/7?size=thumb&v=2026-01-01%2010%3A00%3A00");
  assert.equal(posterSrc({}), "/poster-placeholder.svg");
  assert.match(worker, /private, max-age=31536000, immutable/);
});

test("migration 0008 is additive and the worker survives without it", () => {
  assert.doesNotMatch(migration, /DROP TABLE|DELETE FROM|ALTER TABLE/i);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS movie_poster_thumbs/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS login_failures/);
  assert.match(worker, /async function loginBlocked[\s\S]*catch \{ return false; \}/);
  assert.match(worker, /async function ensureV6Tables/);
  assert.match(worker, /return json\(\{ error: "Too many attempts\. Try again in 15 minutes\." \}, 429/);
});

test("dead endpoints are gone and sign-out clears the offline cache", () => {
  for (const name of ["updateSharedRating", "resetProgress", "ensurePosterTable", "async function updateProgress"]) {
    assert.doesNotMatch(worker, new RegExp(name));
  }
  assert.match(sw, /CLEAR_PRIVATE/);
  assert.match(sw, /if \(url\.pathname\.startsWith\("\/api\/"\)\) return;/);
});
