// Viewing statistics: pure helpers shared by the stats screen and tests.
// Counted viewings ("one unit" each): a film watch (watch_history), and a series
// once per period in which any of it was watched (see summarize/buckets).
// Extra information, never counted as a separate viewing: finished seasons
// (season_viewings) and viewing sessions with episode ranges (episode_sessions).
export const COUNTED_KINDS = new Set(["film", "series"]);
export const isCounted = (item) => COUNTED_KINDS.has(item.kind);

export const STATS_MODES = ["month", "year", "all", "range"];

const pad = (value) => String(value).padStart(2, "0");
export const dayKey = (value) => (typeof value === "string" ? value.slice(0, 10) : "");
const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);

export function buildViewings(payload, moviesById) {
  const films = (payload?.films || []).map((row) => ({
    kind: "film", movieId: row.movieId, date: dayKey(row.watchedAt), rating: row.rating ?? null, season: null,
  }));
  const seasons = (payload?.seasons || []).filter((row) => row.finishedAt).map((row) => ({
    kind: "season", movieId: row.movieId, date: dayKey(row.finishedAt), rating: row.rating ?? null, season: row.seasonNumber,
    startedAt: dayKey(row.startedAt) || null,
  }));
  const series = (payload?.series || []).map((row) => ({
    kind: "series", movieId: row.movieId, date: dayKey(row.endedAt), rating: null, season: null, startedAt: dayKey(row.startedAt) || null,
  }));
  const sessions = (payload?.sessions || []).map((row) => ({
    kind: "session", id: row.id, movieId: row.movieId, date: dayKey(row.date), rating: null, season: row.season,
    episodeFrom: row.episodeFrom, episodeTo: row.episodeTo, episodes: Math.max(1, (row.episodeTo || row.episodeFrom) - row.episodeFrom + 1),
  }));
  return [...films, ...series, ...seasons, ...sessions]
    .filter((item) => isDay(item.date) && moviesById.has(item.movieId))
    .map((item) => ({ ...item, movie: moviesById.get(item.movieId) }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.movie.title.localeCompare(b.movie.title, "ru"));
}

const lastDayOfMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

// anchor is "YYYY-MM" for month mode and "YYYY" for year mode.
export function periodBounds(mode, { anchor, from, to } = {}) {
  if (mode === "month") {
    const [year, month] = anchor.split("-").map(Number);
    return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDayOfMonth(year, month))}` };
  }
  if (mode === "year") return { from: `${anchor}-01-01`, to: `${anchor}-12-31` };
  if (mode === "range") {
    const start = isDay(from) ? from : "0000-01-01";
    const end = isDay(to) ? to : "9999-12-31";
    return start <= end ? { from: start, to: end } : { from: end, to: start };
  }
  return { from: "0000-01-01", to: "9999-12-31" };
}

export function shiftAnchor(mode, anchor, step) {
  if (mode === "year") return String(Number(anchor) + step);
  const [year, month] = anchor.split("-").map(Number);
  const index = year * 12 + (month - 1) + step;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

const KIND_ORDER = { series: 0, film: 1, season: 2, session: 3 };
// Lists read like a diary: oldest at the top, newest at the bottom (owner rule).
export const byDateAsc = (a, b) => a.date.localeCompare(b.date) || (a.kind === "session" && b.kind === "session" ? (a.id || 0) - (b.id || 0) : 0) || (KIND_ORDER[b.kind] ?? 9) - (KIND_ORDER[a.kind] ?? 9);
export const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9);

export function inPeriod(viewings, bounds) {
  return viewings.filter((item) => item.date >= bounds.from && item.date <= bounds.to);
}

// A series counts once per period as soon as anything of it was watched in that
// period (episodes, a finished season or the finale): started-and-dropped counts too.
const seriesKey = (item) => (item.kind !== "film" && item.movie?.category === "series" ? item.movieId : null);
export function watchedSeries(viewings) {
  return new Set(viewings.map(seriesKey).filter((id) => id != null));
}

export function summarize(viewings) {
  const counted = viewings.filter(isCounted);
  const filmItems = viewings.filter((item) => item.kind === "film");
  const seriesWatched = watchedSeries(viewings).size;
  const rated = viewings.filter((item) => typeof item.rating === "number" && (item.kind === "film" || item.kind === "season"));
  const sessions = viewings.filter((item) => item.kind === "session");
  const byCategory = {};
  for (const item of counted) byCategory[item.movie.category] = (byCategory[item.movie.category] || 0) + 1;
  return {
    total: filmItems.length + seriesWatched,
    seriesWatched,
    movies: filmItems.filter((item) => item.movie.category === "movies").length,
    cartoons: filmItems.filter((item) => item.movie.category === "cartoons").length,
    documentaries: filmItems.filter((item) => item.movie.category === "documentaries").length,
    films: counted.filter((item) => item.kind === "film").length,
    series: counted.filter((item) => item.kind === "series").length,
    seasons: viewings.filter((item) => item.kind === "season").length,
    sessions: sessions.length,
    episodes: sessions.reduce((sum, item) => sum + item.episodes, 0),
    titles: new Set(viewings.map((item) => item.movieId)).size,
    averageRating: rated.length ? Math.round((rated.reduce((sum, item) => sum + item.rating, 0) / rated.length) * 10) / 10 : null,
    byCategory,
  };
}

export function groupByDay(viewings) {
  const map = new Map();
  for (const item of viewings) {
    if (!map.has(item.date)) map.set(item.date, []);
    map.get(item.date).push(item);
  }
  return map;
}

// Bars for the chart: months of a year, months of a short range, or years.
export function buckets(allViewings, mode, bounds) {
  const viewings = allViewings.filter((item) => item.kind === "film" || seriesKey(item) != null);
  const counts = new Map();
  const unit = chartUnit(mode, viewings, bounds);
  const keyOf = (date) => (unit === "year" ? date.slice(0, 4) : date.slice(0, 7));
  for (const item of viewings) if (item.kind === "film") counts.set(keyOf(item.date), (counts.get(keyOf(item.date)) || 0) + 1);
  // A series adds one to every bar (month or year) in which any of it was watched.
  const seen = new Set();
  for (const item of allViewings) {
    const id = seriesKey(item);
    if (id == null || !isDay(item.date)) continue;
    const key = `${keyOf(item.date)}|${id}`;
    if (seen.has(key)) continue;
    seen.add(key); counts.set(keyOf(item.date), (counts.get(keyOf(item.date)) || 0) + 1);
  }
  const keys = [];
  if (unit === "month") {
    const first = mode === "year" ? `${bounds.from.slice(0, 4)}-01` : (viewings.length ? viewings.at(-1).date.slice(0, 7) : bounds.from.slice(0, 7));
    const last = mode === "year" ? `${bounds.from.slice(0, 4)}-12` : (viewings.length ? viewings[0].date.slice(0, 7) : bounds.to.slice(0, 7));
    const start = mode === "range" && isRealDay(bounds.from) ? bounds.from.slice(0, 7) : first;
    const end = mode === "range" && isRealDay(bounds.to) ? bounds.to.slice(0, 7) : last;
    for (let key = start; key <= end && keys.length < 36; key = shiftAnchor("month", key, 1)) keys.push(key);
  } else if (viewings.length) {
    const firstYear = Number(viewings.at(-1).date.slice(0, 4));
    const lastYear = Number(viewings[0].date.slice(0, 4));
    for (let year = firstYear; year <= lastYear; year += 1) keys.push(String(year));
  }
  return { unit, items: keys.map((key) => ({ key, count: counts.get(key) || 0 })) };
}

const isRealDay = (value) => isDay(value) && value > "0000-01-01" && value < "9999-12-31";

function chartUnit(mode, viewings, bounds) {
  if (mode === "year") return "month";
  if (mode === "all") return "year";
  if (mode === "range") {
    const from = isRealDay(bounds.from) ? bounds.from : viewings.at(-1)?.date;
    const to = isRealDay(bounds.to) ? bounds.to : viewings[0]?.date;
    if (!from || !to) return "month";
    const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
    return months > 24 ? "year" : "month";
  }
  return "month";
}

// Monday-first calendar cells for one month; null pads the first week.
export function monthGrid(anchor) {
  const [year, month] = anchor.split("-").map(Number);
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const cells = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= lastDayOfMonth(year, month); day += 1) cells.push(`${year}-${pad(month)}-${pad(day)}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}

// A series season is watched over days or weeks: keep it as one span
// (started → finished) instead of a mark on every day in between.
// An unfinished season runs until today, or until its stopped cycle ended.
export function buildSeasonSpans(payload, moviesById, today) {
  return (payload?.seasons || []).map((row) => {
    const from = dayKey(row.startedAt);
    let to = dayKey(row.finishedAt);
    const ongoing = !to;
    if (!to) to = row.cycleOutcome && row.cycleOutcome !== "watching" && row.cycleEndedAt ? dayKey(row.cycleEndedAt) : today;
    return { movieId: row.movieId, season: row.seasonNumber, from, to: to < from ? from : to, ongoing: ongoing && (!row.cycleOutcome || row.cycleOutcome === "watching"), finished: !ongoing, rating: row.rating ?? null };
  })
    .filter((span) => isDay(span.from) && moviesById.has(span.movieId))
    .map((span) => ({ ...span, movie: moviesById.get(span.movieId) }))
    .sort((a, b) => b.to.localeCompare(a.to) || b.from.localeCompare(a.from));
}

export function spansInPeriod(spans, bounds) {
  return spans.filter((span) => span.from <= bounds.to && span.to >= bounds.from);
}

export function spansOnDay(spans, day) {
  return spans.filter((span) => span.from <= day && span.to >= day);
}
