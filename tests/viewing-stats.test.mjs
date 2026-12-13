import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildViewings, periodBounds, shiftAnchor, inPeriod, summarize, groupByDay, buckets, monthGrid } from "../lib/viewing-stats.js";

const worker = await readFile(new URL("../worker/index.js", import.meta.url), "utf8");
const page = await readFile(new URL("../app/page.js", import.meta.url), "utf8");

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
  seasons: [{ movieId: 2, seasonNumber: 2, finishedAt: "2026-11-20", rating: 4 }],
};
const viewings = buildViewings(payload, movies);

test("viewings combine dated film watches and finished seasons, newest first", () => {
  assert.equal(viewings.length, 4, "a viewing of a deleted title is skipped");
  assert.deepEqual(viewings.map((item) => item.date), ["2026-12-03", "2026-12-03", "2026-11-20", "2025-06-10"]);
  assert.equal(viewings.find((item) => item.kind === "season").season, 2);
});

test("periods cover a month, a year, a custom range and all time", () => {
  assert.deepEqual(periodBounds("month", { anchor: "2024-02" }), { from: "2024-02-01", to: "2024-02-29" });
  assert.deepEqual(periodBounds("year", { anchor: "2026" }), { from: "2026-01-01", to: "2026-12-31" });
  assert.deepEqual(periodBounds("range", { from: "2026-12-31", to: "2026-01-01" }), { from: "2026-01-01", to: "2026-12-31" });
  assert.equal(inPeriod(viewings, periodBounds("all")).length, 4);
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
  assert.deepEqual(all.items, [{ key: "2025", count: 1 }, { key: "2026", count: 3 }]);
  const range = buckets(viewings, "range", periodBounds("range", { from: "2026-10-15", to: "2026-12-31" }));
  assert.deepEqual(range.items.map((item) => item.key), ["2026-10", "2026-11", "2026-12"]);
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
  assert.match(worker, /FROM season_viewings WHERE finished_at IS NOT NULL/);
  assert.match(page, /<ViewingStats movies=\{movies\}/);
});
