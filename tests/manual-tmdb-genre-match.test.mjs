import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("../worker/index.js",import.meta.url),"utf8");

test("family login guards genre match endpoint and route",()=>{
  const auth=worker.indexOf("if (!(await isAuthorized(request, env)))");
  const route=worker.indexOf("const genreMatch=url.pathname.match");
  assert.ok(auth>=0&&route>auth);
  assert.ok(worker.includes("tmdb-genres$/"));
});
test("manual genre binding changes no posters, film titles, history or ratings",()=>{
  const endpoint=worker.slice(worker.indexOf("async function matchTmdbGenresOnly("),worker.indexOf("async function applyTmdbMatch("));
  assert.match(endpoint,/tmdbMediaType\(existing.category\)!==input.mediaType/);
  assert.match(endpoint,/UPDATE movies/);
  assert.match(endpoint,/SET tmdb_id=\?,tmdb_media_type=\?,genre_ids=\?/);
  assert.doesNotMatch(endpoint,/DELETE|UPDATE watch_history|UPDATE movie_progress|INSERT INTO movie_posters|SET poster_path/);
});
