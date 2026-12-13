import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildViewings, buildSeasonSpans, spansInPeriod, spansOnDay, periodBounds, shiftAnchor, inPeriod, summarize, groupByDay, buckets, monthGrid } from "../lib/viewing-stats.js";

const worker = await readFile(new URL("../worker/index.js", import.meta.url), "utf8");
const page = await readFile(new URL("../app/page.js", import.meta.url), "utf8");
const card = await readFile(new URL("../app/title-card.js", import.meta.url), "utf8");

const movies = new Map([
  [1, { id: 1, title: "Начало", category: "movies" }],
  [2, { id: 2, title: "Шерлок", category: "series" }],
  [3, { id: 3, title: "Вверх", category: "cartoons" }],
]);
const payload = {
  films: [
    { movieId: 1, watchedAt: "2026-12-03T12:00:00.000Z", rating: 4.5 },
    { movieId: 1, watchedAt: "2025-06-10T12:00:00.000Z", rating: null },
    { movieId: 3, watchedAt: "2026-12-03T12:00:00.000Z", rating: 5 },
    { movieId: 99, watchedAt: "2026-12-04T12:00:00.000Z", rating: 3 },
  ],
  seasons: [
    { movieId: 2, seasonNumber: 2, startedAt: "2026-10-25", finishedAt: "2026-11-20", rating: 4, cycleOutcome: "completed", cycleEndedAt: "2026-11-20" },
    { movieId: 2, seasonNumber: 3, startedAt: "2026-12-01", finishedAt: null, rating: null, cycleOutcome: "watching", cycleEndedAt: null },
    { movieId: 2, seasonNumber: 1, startedAt: "2025-01-05", finishedAt: null, rating: null, cycleOutcome: "stopped", cycleEndedAt: "2025-01-20" },
  ],
  series: [{ movieId: 2, startedAt: "2026-10-25", endedAt: "2026-11-20" }],
  sessions: [
    { id: 1, movieId: 2, date: "2026-11-01", season: 2, episodeFrom: 1, episodeTo: 3 },
    { id: 2, movieId: 2, date: "2026-11-02", season: 2, episodeFrom: 4, episodeTo: 4 },
  ],
};
const viewings = buildViewings(payload, movies);

test("viewings combine dated film watches and finished seasons, newest first", () => {
  assert.equal(viewings.length, 7, "a viewing of a deleted title is skipped");
  assert.deepEqual(viewings.filter((item) => item.kind !== "session").map((item) => item.date), ["2026-12-03", "2026-12-03", "2026-11-20", "2026-11-20", "2025-06-10"]);
  assert.equal(viewings.find((item) => item.kind === "season").season, 2);
});

test("periods cover a month, a year, a custom range and all time", () => {
  assert.deepEqual(periodBounds("month", { anchor: "2024-02" }), { from: "2024-02-01", to: "2024-02-29" });
  assert.deepEqual(periodBounds("year", { anchor: "2026" }), { from: "2026-01-01", to: "2026-12-31" });
  assert.deepEqual(periodBounds("range", { from: "2026-12-31", to: "2026-01-01" }), { from: "2026-01-01", to: "2026-12-31" });
  assert.equal(inPeriod(viewings, periodBounds("all")).length, 7);
  assert.equal(shiftAnchor("month", "2026-01", -1), "2025-12");
  assert.equal(shiftAnchor("month", "2026-12", 1), "2027-01");
  assert.equal(shiftAnchor("year", "2026", -1), "2025");
});

test("summary counts films, seasons, titles and the average rating", () => {
  const december = inPeriod(viewings, periodBounds("month", { anchor: "2026-12" }));
  const summary = summarize(december);
  assert.equal(summary.total, 2);
  assert.equal(summary.films, 2);
  assert.equal(summary.seasons, 0);
  assert.equal(summary.averageRating, 4.8);
  assert.deepEqual(summary.byCategory, { movies: 1, cartoons: 1 });
  assert.equal(summarize(viewings).titles, 3);
  const november = summarize(inPeriod(viewings, periodBounds("month", { anchor: "2026-11" })));
  assert.deepEqual([november.total, november.series, november.seasons, november.sessions, november.episodes], [1, 1, 1, 2, 4],
    "a finished series is one viewing; seasons and episodes are extra information");
  assert.equal(summarize([]).averageRating, null);
  assert.equal(groupByDay(december).get("2026-12-03").length, 2);
});

test("chart buckets: 12 months for a year, years for all time", () => {
  const year = buckets(inPeriod(viewings, periodBounds("year", { anchor: "2026" })), "year", periodBounds("year", { anchor: "2026" }));
  assert.equal(year.unit, "month");
  assert.equal(year.items.length, 12);
  assert.equal(year.items[11].count, 2);
  assert.equal(year.items[10].count, 1);
  const all = buckets(viewings, "all", periodBounds("all"));
  assert.deepEqual(all.items, [{ key: "2025", count: 1 }, { key: "2026", count: 3 }], "two films + one finished series in 2026");
  const range = buckets(viewings, "range", periodBounds("range", { from: "2026-10-15", to: "2026-12-31" }));
  assert.deepEqual(range.items.map((item) => item.key), ["2026-10", "2026-11", "2026-12"]);
});

test("series seasons become date spans instead of marks on every day", () => {
  const spans = buildSeasonSpans(payload, movies, "2026-12-13");
  assert.equal(spans.length, 3);
  const finished = spans.find((span) => span.season === 2);
  assert.deepEqual([finished.from, finished.to, finished.finished], ["2026-10-25", "2026-11-20", true]);
  const current = spans.find((span) => span.season === 3);
  assert.deepEqual([current.to, current.ongoing], ["2026-12-13", true], "an open season runs until today");
  const stopped = spans.find((span) => span.season === 1);
  assert.deepEqual([stopped.to, stopped.ongoing, stopped.finished], ["2025-01-20", false, false], "a stopped cycle ends the span");
  assert.equal(spansOnDay(spans, "2026-11-01").length, 1);
  assert.equal(spansInPeriod(spans, periodBounds("month", { anchor: "2026-10" })).length, 1, "a season started in October shows in October");
  assert.equal(viewings.filter((item) => item.kind === "season").length, 1, "only finished seasons count as viewings");
});

test("a recorded viewing date can be corrected without losing its rating", () => {
  assert.match(worker, /\/watches\\\/\(\\d\+\)\\\/date\$/);
  assert.match(worker, /UPDATE watch_history SET watched_at=\? WHERE id=\? AND movie_id=\?/);
  assert.match(worker, /There is already a viewing on this date\./);
  assert.match(card, /setError\(problem.status === 409/);
});

test("date fields use the overflow-safe shell everywhere", async () => {
  const stats = await readFile(new URL("../app/viewing-stats.js", import.meta.url), "utf8");
  assert.match(page, /DateField=\{ViewingDateField\}/);
  assert.doesNotMatch(stats, /<input type="date"/);
});

test("month grid starts on Monday", () => {
  const grid = monthGrid("2026-12");
  assert.equal(grid.indexOf("2026-12-01"), 1, "1 December 2026 is a Tuesday");
  assert.equal(grid.length % 7, 0);
  assert.equal(grid.filter(Boolean).length, 31);
});

test("stats endpoint is private, read-only and needs no migration", () => {
  const auth = worker.indexOf('if (!(await isAuthorized(request, env)))');
  const route = worker.indexOf('"/api/stats/viewings"');
  assert.ok(auth > 0 && route > auth, "the route sits behind the access check");
  assert.match(worker, /FROM season_viewings sv LEFT JOIN series_cycles sc ON sc.id=sv.cycle_id/);
  assert.match(worker, /WHERE outcome='completed' AND ended_at IS NOT NULL/);
  assert.match(page, /<ViewingStats movies=\{movies\}/);
});

test("episode sessions: own table created on demand, editable, in backups", async () => {
  const migration = await readFile(new URL("../migrations/0009_episode_sessions.sql", import.meta.url), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS episode_sessions/);
  assert.match(worker, /async function ensureSessionsTable/);
  assert.match(worker, /UPDATE episode_sessions SET watched_on=\?, season_number=\?, episode_from=\?, episode_to=\?/);
  assert.match(worker, /DELETE FROM episode_sessions WHERE id=\? AND movie_id=\?/);
  assert.match(worker, /episodeSessions: sessionEntries\.results/);
  assert.match(worker, /"DELETE FROM episode_sessions", "DELETE FROM dismissed_catalog_alerts"/);
  assert.match(card, /run\(`\/sessions\/\$\{editing.id\}`, "PATCH"/);
});

test("stats list is oldest first and calendar cells name the episodes", async () => {
  const { byDateAsc } = await import("../lib/viewing-stats.js");
  const items = [{ date: "2026-12-13", kind: "film" }, { date: "2026-12-01", kind: "film" }];
  assert.deepEqual(items.sort(byDateAsc).map((item) => item.date), ["2026-12-01", "2026-12-13"]);
  const ui = await readFile(new URL("../app/viewing-stats.js", import.meta.url), "utf8");
  assert.match(ui, /\.sort\(byDateAsc\)\), \.\.\.openSpans/);
  assert.match(ui, /function collapseSessions/);
  assert.match(ui, /className="statsDayEpisodes"/);
});
