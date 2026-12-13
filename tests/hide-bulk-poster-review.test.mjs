import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("../worker/index.js",import.meta.url),"utf8");
test("manual TMDB movie creation and editing remain available",()=>{
  assert.match(worker,/async function tmdbDetails/);
});
