import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { advanceNext, airedSeasons, episodesIn } from "../lib/tmdb-seasons.js";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const tmdb = { seasons: [{ season: 1, episodes: 10, airDate: "2020-01-01" }, { season: 2, episodes: 8, airDate: "2099-01-01" }] };

test("TMDB seasons: counts, aired seasons and the next episode after a finale", () => {
  assert.equal(episodesIn(tmdb, 1), 10);
  assert.equal(episodesIn(tmdb, 3), null);
  assert.deepEqual(airedSeasons(tmdb, "2026-12-14").map((entry) => entry.season), [1]);
  assert.deepEqual(advanceNext({ season: 1, episode: 11 }, tmdb), { season: 2, episode: 1 });
  assert.deepEqual(advanceNext({ season: 1, episode: 5 }, tmdb), { season: 1, episode: 5 });
  assert.deepEqual(advanceNext({ season: 1, episode: 11 }, null), { season: 1, episode: 11 });
});

test("worker serves TMDB seasons read-only and folds finale re-logs into the finished season", async () => {
  const worker = await read("worker/index.js");
  assert.match(worker, /\/tmdb-seasons\$/);
  const fn = worker.slice(worker.indexOf("async function listTmdbSeasons"), worker.indexOf("async function tmdbSuggestions"));
  assert.doesNotMatch(fn, /UPDATE|INSERT|DELETE/);
  const log = worker.slice(worker.indexOf("async function logEpisodes"), worker.indexOf("async function setSeriesFinished"));
  assert.doesNotMatch(log, /if \(!seasonFinished\) \{\s*const past/);
  assert.match(log, /finished_at>=\?/);
});

test("episodes inside a finished season show within its record", async () => {
  const title = await read("app/screens/title.js");
  const diary = await read("app/screens/diary.js");
  assert.match(title, /seasonOwner/);
  assert.match(title, /!seasonOwner\.has\(item\.id\)/);
  assert.match(diary, /folded/);
  assert.doesNotMatch(diary, /Лучшее за период/);
});

test("library: random order reshuffles on every visit, every sort can be reversed", async () => {
  const library = await read("app/screens/library.js");
  assert.match(library, /sort: "random"/);
  assert.match(library, /randomizeMovies\(sorted, seed/);
  assert.match(library, /seed: newSeed\(\)/);
  for (const sort of ["added", "recent", "rating", "year", "oldest", "title"]) assert.match(library, new RegExp(`${sort}: \\[`));
});
