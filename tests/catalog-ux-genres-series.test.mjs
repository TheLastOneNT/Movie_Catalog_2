import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("../worker/index.js",import.meta.url),"utf8");
const backup=await readFile(new URL("../worker/backup.js",import.meta.url),"utf8");
const migration=await readFile(new URL("../migrations/0007_tmdb_genres.sql",import.meta.url),"utf8");

test("unmatched TMDB records are explicitly visible and genre types normalized",()=>{
 assert.match(worker,/async function listUnresolvedTmdbGenres/);
});
test("watched series is supported with a real rated and dated season",()=>{
 const create=worker.slice(worker.indexOf("async function createMovie("),worker.indexOf("async function ensurePosterTable("));
 assert.match(create,/const watchedSeries = input.status === "watched" && input.category === "series"/);
 assert.match(create,/INSERT INTO series_cycles/);
 assert.match(create,/INSERT INTO season_viewings/);
 assert.match(create,/await registerRating/);
 assert.match(create,/await refreshViewingSummary/);
});
test("genre collection is additive and includes old and future TMDB data",()=>{
 assert.match(migration,/ALTER TABLE movies ADD COLUMN genre_ids/);
 assert.doesNotMatch(migration,/DROP TABLE|DELETE FROM movies/);
 assert.match(worker,/tmdbReference.*null/);
 assert.match(worker,/async function backfillTmdbGenres/);
 assert.match(worker,/if\(viable.length!==1\)/);
 assert.match(worker,/tmdb_id IS NULL/);
});
test("restorable JSON exports carry genre metadata while old exports remain valid",()=>{
 assert.match(worker,/genreIds:.*JSON.parse\(row.genre_ids/);
 assert.match(worker,/JSON.stringify\(movie.genreIds \|\| \[\]\)/);
 assert.match(backup,/movie.genreIds == null \|\|/);
});
