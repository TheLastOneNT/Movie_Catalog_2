import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../app/page.js", import.meta.url), "utf8");
const worker = await readFile(new URL("../worker/index.js", import.meta.url), "utf8");
const card = await readFile(new URL("../app/title-card.js", import.meta.url), "utf8");

test("one shared family rating is shown on cards and derived in details", () => {
  assert.match(card, /const rating = movie\.progress\?\.rating/);
  assert.match(page, /const rating = movie\.progress\.rating/);
  assert.doesNotMatch(page, /onChange=\{\(rating\) => updateSharedRating\(selected\.id,rating\)\}/);
  assert.doesNotMatch(page, /updateMember\(selected\.id, \{ rating \}/);
});
test("ratings are only derived from dated viewings; the old direct-rating endpoint is gone", () => {
  assert.doesNotMatch(worker, /async function updateSharedRating/);
  assert.doesNotMatch(worker, /\/rating\$\/\);\n  if \(ratingMatch/);
  assert.match(worker, /ON CONFLICT\(movie_id\) DO UPDATE SET rating=excluded\.rating/);
});
test("TMDB searches for artwork in the original language", () => {
  assert.match(worker, /original_language/);
  assert.match(worker, /image.iso_639_1 === originalLanguage/);
});
