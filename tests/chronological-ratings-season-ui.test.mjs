import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../worker/index.js",import.meta.url),"utf8");
const page = await readFile(new URL("../app/page.js",import.meta.url),"utf8");
const css = await readFile(new URL("../app/globals.css",import.meta.url),"utf8");
const card = await readFile(new URL("../app/title-card.js", import.meta.url), "utf8");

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
test("watch history: one row per viewing, tap to edit date and rating in place",()=>{
  assert.match(card,/className="tcRow"/);
  assert.match(card,/\/watches\/\$\{editing.id\}\/date/);
  assert.match(card,/\/watches\/\$\{editing.id\}\/rating/);
  assert.match(css,/\.tcRow \{ display: grid;/);
});
test("one grouped series calendar selects a date range with fast year/month choice",()=>{
  const range=page.slice(page.indexOf("function SeasonRangeCalendar("),page.indexOf("function WatchEventRow(")>0?page.indexOf("function WatchEventRow("):page.indexOf("export default function Home("));
  assert.match(range,/className="seasonRangeTrigger"/);
  assert.match(range,/className="seasonCalendarGrid"/);
  assert.match(range,/className="seasonCalendarJump"/);
  assert.match(css,/\.seasonCalendarGrid \{ display:grid; grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(range,/seasonNativeDateRange/);
  assert.doesNotMatch(page,/CompactDateField/);
});

test("series log uses tap pickers for season and episodes",()=>{
  assert.match(card,/function SeasonPicker/);
  assert.match(card,/function EpisodePicker/);
  assert.match(card,/<SeasonPicker en=\{en\} value=\{form.season\}/);
  assert.doesNotMatch(card,/function Stepper/);
});
test("season end and series end are separate choices; series end is editable",()=>{
  assert.match(card,/\["season", en \? "Season finale" : "Конец сезона"\]/);
  assert.match(card,/\["series", en \? "Series finale" : "Конец сериала"\]/);
  assert.match(card,/seriesFinished: form.outcome === "series"/);
  assert.match(card,/\/journal\/finished\/\$\{editing.id\}`, "DELETE"/);
});
test("history reads oldest to newest",()=>{
  assert.match(card,/String\(a.date \|\| ""\).localeCompare\(String\(b.date \|\| ""\)\)/);
  assert.match(card,/timeline.slice\(-6\)/);
});
