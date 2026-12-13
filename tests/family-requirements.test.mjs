import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const worker = await readFile(new URL("../worker/index.js", import.meta.url), "utf8");

test("ratings are only derived from dated viewings; the old direct-rating endpoint is gone", () => {
  assert.doesNotMatch(worker, /async function updateSharedRating/);
  assert.doesNotMatch(worker, /\/rating\$\/\);\n  if \(ratingMatch/);
  assert.match(worker, /ON CONFLICT\(movie_id\) DO UPDATE SET rating=excluded\.rating/);
});
test("TMDB searches for artwork in the original language", () => {
  assert.match(worker, /original_language/);
  assert.match(worker, /image.iso_639_1 === originalLanguage/);
});
