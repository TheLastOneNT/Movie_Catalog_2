import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { plural, episodeRanges, russianError, relativeDay, prettyDay, agoText, addDays } from "../lib/format.js";
import { nextEpisodeOf, continueWatching, recentlyWatched } from "../lib/watching.js";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const screens = await Promise.all(["app/page.js", "app/ui/kit.js", "app/screens/home.js", "app/screens/library.js", "app/screens/title.js", "app/screens/add.js", "app/screens/diary.js", "app/screens/more.js"].map(read));
const all = screens.join("\n");
const [page, kit, home, library, title, add, diary] = screens;

test("Russian plural forms and ranges", () => {
  assert.equal(plural(1, ["серия", "серии", "серий"]), "серия");
  assert.equal(plural(3, ["серия", "серии", "серий"]), "серии");
  assert.equal(plural(11, ["серия", "серии", "серий"]), "серий");
  assert.equal(plural(22, ["серия", "серии", "серий"]), "серии");
  assert.equal(episodeRanges([5, 1, 2, 3, 7, 8]), "1–3, 5, 7–8");
});

test("dates read naturally", () => {
  const today = "2026-12-13";
  assert.equal(relativeDay(today, today), "Сегодня");
  assert.equal(relativeDay("2026-12-12", today), "Вчера");
  assert.equal(prettyDay("2026-03-05", { today }), "5 мар");
  assert.equal(prettyDay("2024-03-05", { today }), "5 мар 2024");
  assert.equal(prettyDay(null), "Без даты");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(agoText("2026-12-10", today), "3 дня назад");
});

test("server errors are always shown in Russian", () => {
  assert.equal(russianError(new Error("Future viewing dates are not allowed.")), "Дата просмотра не может быть в будущем.");
  assert.equal(russianError(new Error("The last episode must not precede the first.")), "Последняя серия не может быть раньше первой.");
  assert.match(russianError(new Error("Something odd")), /[а-я]/);
  assert.equal(russianError(new Error("Уже есть")), "Уже есть");
});

test("next episode continues where we stopped", () => {
  assert.deepEqual(nextEpisodeOf([], []), { season: 1, episode: 1 });
  const sessions = [{ id: 1, date: "2026-12-01", season: 2, episodeFrom: 1, episodeTo: 3 }, { id: 2, date: "2026-12-02", season: 2, episodeFrom: 4, episodeTo: 4 }];
  assert.deepEqual(nextEpisodeOf(sessions, [{ seasonNumber: 2, finishedAt: null }]), { season: 2, episode: 5 });
  assert.deepEqual(nextEpisodeOf(sessions, [{ seasonNumber: 2, finishedAt: "2026-12-02" }]), { season: 3, episode: 1 });
  assert.deepEqual(nextEpisodeOf([], [{ seasonNumber: 3, finishedAt: "2026-01-01" }]), { season: 4, episode: 1 });
});

test("continue watching lists open series, freshest first", () => {
  const movies = new Map([[1, { id: 1, category: "series", title: "A" }], [2, { id: 2, category: "series", title: "B" }], [3, { id: 3, category: "movies", title: "C" }]]);
  const payload = {
    seasons: [
      { movieId: 1, seasonNumber: 1, startedAt: "2026-11-01", finishedAt: null, cycleOutcome: "watching" },
      { movieId: 2, seasonNumber: 1, startedAt: "2026-10-01", finishedAt: "2026-10-05", cycleOutcome: "completed" },
    ],
    sessions: [{ id: 9, movieId: 1, date: "2026-12-10", season: 1, episodeFrom: 3, episodeTo: 4 }],
    films: [{ movieId: 3, watchedAt: "2026-12-11T12:00:00.000Z" }],
  };
  const list = continueWatching(payload, movies);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].next, { season: 1, episode: 5 });
  assert.deepEqual(recentlyWatched(payload, movies).map((item) => item.movie.id), [3, 1, 2]);
});

test("one calendar for every date: no native date inputs anywhere", () => {
  assert.doesNotMatch(all, /type="date"/);
  assert.match(kit, /export function DateField/);
  assert.match(kit, /export function Calendar/);
});

test("the interface is Russian only", () => {
  assert.doesNotMatch(all, /language === "en"|\ben \? "/);
  assert.doesNotMatch(all, /window\.(confirm|prompt|alert)\(/);
});

test("every viewing can be edited and deleted with undo", () => {
  assert.match(title, /\/watches\/\$\{sheet\.event\.id\}\/date`, "PATCH"/);
  assert.match(title, /\/watches\/\$\{sheet\.event\.id\}\/rating`, "PATCH"/);
  assert.match(title, /`\/sessions\/\$\{sheet\.entry\.id\}`, "PATCH"/);
  assert.match(title, /`\/journal\/seasons\/\$\{sheet\.entry\.id\}`, "PATCH"/);
  assert.match(title, /`\/journal\/finished\/\$\{sheet\.entry\.id\}`, "PATCH"/);
  assert.match(title, /function useSoftDelete/);
  assert.match(kit, /Вернуть/);
  assert.match(page, /const deleteMovie = useCallback/);
});

test("histories read oldest first, newest at the bottom", () => {
  assert.match(title, /localeCompare\(String\(b\.watchedAt \|\| ""\)\) \|\| a\.id - b\.id/);
  assert.match(title, /rows\.sort\(\(a, b\) => a\.date\.localeCompare\(b\.date\)/);
  assert.match(diary, /\.sort\(byDateAsc\)/);
});

test("season finale and series finale are separate outcomes", () => {
  assert.match(title, /\["season", "Финал сезона"\], \["series", "Финал сериала"\]/);
  assert.match(title, /seasonFinished: value\.outcome !== "episodes"/);
  assert.match(title, /seriesFinished: value\.outcome === "series"/);
});

test("editing a title has a real save handler", () => {
  assert.match(add, /export function EditSheet/);
  assert.match(add, /api\(`\/api\/movies\/\$\{movie\.id\}`, "PUT"/);
});

test("adding searches TMDB and refuses duplicates", () => {
  assert.match(add, /\/api\/tmdb\/search\?q=/);
  assert.match(add, /findDuplicateTitle\(movies, form\)/);
  assert.match(add, /Заполнить вручную/);
});

test("library keeps search, type, status, genre and sort", () => {
  assert.match(library, /matchesMovieQuery/);
  assert.match(library, /matchesGenreFilter/);
  for (const sort of ["added", "recent", "rating", "year", "oldest", "title"]) assert.match(library, new RegExp(`\\["${sort}"`));
});

test("phone layout guards: no horizontal page scroll, safe areas", async () => {
  const css = await read("app/globals.css");
  assert.match(css, /html, body \{ margin: 0; padding: 0; max-width: 100%; overflow-x: hidden; \}/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /touch-action: pan-y/);
  const files = await readdir(new URL("../app", import.meta.url));
  assert.ok(!files.includes("title-card.js"), "old card removed");
});
