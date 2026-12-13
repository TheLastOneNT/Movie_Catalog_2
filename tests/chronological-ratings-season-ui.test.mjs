import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../worker/index.js",import.meta.url),"utf8");

test("films keep chronological latest viewing ratings",()=>{
  const start=worker.indexOf("const EFFECTIVE_RATING_SQL");
  const end=worker.indexOf("function mapMovie(",start);
  const sql=worker.slice(start,end);
  assert.match(sql,/ORDER BY substr\(wh\.watched_at,1,10\) DESC/);
  assert.match(sql,/SELECT wh.rating FROM watch_history wh/);
  assert.match(sql,/WHERE wh.movie_id=m.id/);
});
test("series average each season's most recent rated completed viewing",()=>{
  const sql=worker.slice(worker.indexOf("const EFFECTIVE_RATING_SQL"),worker.indexOf("function mapMovie("));
  assert.match(sql,/CASE WHEN m\.category='series' THEN/);
  assert.match(sql,/ROUND\(AVG\(latest\.rating\),1\)/);
  // Owner decision (Dec 2026): series = average of each season's latest rating, cycles ignored.
  assert.doesNotMatch(sql,/series_cycles/);
  assert.match(sql,/PARTITION BY sv.season_number/);
  assert.match(sql,/latest\.ranking=1/);
});

test("season viewings are listed by dates rather than season number",()=>{
  assert.match(worker,/ORDER BY COALESCE\(finished_at,started_at\) DESC,started_at DESC,id DESC/);
});
